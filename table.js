(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const tables = $$('.results-table');
  const groups = tables.flatMap(table => Array.from(table.tBodies));
  const original = new Map(groups.map((group, index) => [group, index]));
  const cells = new Map(groups.map(group => [group, {
    heading: group.querySelector('th.machine'),
    downloads: group.querySelector('td.links'),
  }]));
  const templates = new Map($$('template[data-replay]').map(t => [t.dataset.replay, t]));
  const selected = $('#selected');
  const player = $('#player');
  const query = $('#search-query');
  const back = $('.back');
  const filters = $$('.filter');
  const sorting = $('#sorting');
  if (templates.size !== groups.length || !window.HTMLTemplateElement) return;
  let current = groups.find(group => group.classList.contains('selected'));
  let category = 'All';
  const narrow = () => matchMedia('(max-width:72rem)').matches;
  const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const activeLink = row => row.querySelector('.play');
  const locate = slug => groups.find(row => row.dataset.key === slug);
  const searchText = row => [row.dataset.puzzle, row.querySelector('.origin').textContent].join(' ').toLowerCase();
  back.addEventListener('click', event => {
    if (current.hidden) return;
    event.preventDefault();
    activeLink(current).focus({ preventScroll: true });
    current.scrollIntoView({ block: 'center', behavior: reduced() ? 'instant' : 'smooth' });
  });
  const showClip = (autostart) => {
    const clip = selected.querySelector('video');
    const fallback = selected.querySelector('.fallback');
    const onError = () => {
      if (!clip.getAttribute('src') || !clip.isConnected) return;
      clip.hidden = true;
      fallback.hidden = false;
    };
    clip.addEventListener('error', onError, { once: true });
    if (clip.error) onError();
    else if (autostart || !reduced()) {
      clip.muted = true;
      clip.play().catch(() => {});
    }
  };
  function select(row, fromClick = false, hash = true) {
    const old = selected.querySelector('video');
    if (current !== row) {
      old.pause();
      current.classList.remove('selected');
      activeLink(current).removeAttribute('aria-current');
      current = row;
      current.classList.add('selected');
      activeLink(current).setAttribute('aria-current', 'true');
      selected.replaceChildren(templates.get(row.dataset.key).content.cloneNode(true));
      old.removeAttribute('src');
      old.load();
      showClip(fromClick);
    } else if (fromClick) {
      old.currentTime = 0;
      old.play().catch(() => {});
    }
    if (hash && history.replaceState) {
      try { history.replaceState(null, '', '#' + row.dataset.key); } catch (err) { /* Static file viewer. */ }
    }
    if (fromClick) {
      back.textContent = "Back to selected row";
      $('#count').textContent = 'Selected ' + row.dataset.puzzle + ', ' + row.dataset.cost + ' gold.';
      if (narrow()) {
        player.scrollIntoView({ block: 'start', behavior: reduced() ? 'instant' : 'smooth' });
      }
    }
  }
  // The puzzle and downloads span the visible metric rows of one machine.
  // Move both cells when a filter hides the original first metric.
  function filterGroup(group, term) {
    const matches = searchText(group).includes(term) &&
      (category !== 'New' || group.hasAttribute('data-new'));
    const lines = Array.from(group.rows);
    for (const line of lines) {
      line.hidden = category !== 'All' && category !== 'New' && line.dataset.category !== category;
    }
    const shown = lines.filter(line => !line.hidden);
    group.hidden = !matches || shown.length === 0;
    if (group.hidden) return 0;
    const { heading, downloads } = cells.get(group);
    if (shown[0] !== heading.parentElement) {
      shown[0].prepend(heading);
      shown[0].append(downloads);
    }
    heading.rowSpan = downloads.rowSpan = shown.length;
    return shown.length;
  }
  function filter() {
    const term = query.value.trim().toLowerCase();
    const visible = [];
    for (const table of tables) {
      const section = table.closest('.group');
      let machines = 0;
      let wins = 0;
      for (const group of table.tBodies) {
        const count = filterGroup(group, term);
        if (!count) continue;
        wins += count;
        machines++;
        visible.push(group);
      }
      section.hidden = machines === 0;
      const totals = [wins + (wins === 1 ? ' win' : ' wins')];
      if (section.id === 'tiebreakers') totals.push(machines + (machines === 1 ? ' program' : ' programs'));
      section.querySelector('.total').textContent = totals.join(' · ');
    }
    $('#empty').hidden = !!visible.length;
    $('#count').textContent = visible.length + (visible.length === 1 ? ' solution' : ' solutions');
    if (visible.length && current.hidden) select(visible[0], false, category !== 'New');
    if (visible.length === 0) selected.querySelector('video').pause();
    for (const btn of filters) btn.setAttribute('aria-pressed', String(btn.dataset.filter === category));
  }
  for (const row of groups) {
    row.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (event.target.closest('a:not(.play), button')) return;
      if (window.getSelection()?.toString() && !event.target.closest('.play')) return;
      event.preventDefault();
      select(row, true);
    });
  }
  const filterBy = (value) => {
    category = value;
    filter();
    if (history.replaceState && (value === 'New' || location.hash === '#new')) {
      const hash = value === 'New' ? '#new' : '#' + current.dataset.key;
      try { history.replaceState(null, '', hash); } catch (err) { /* Local copy. */ }
    }
  };
  for (const btn of filters) btn.addEventListener('click', () => filterBy(btn.dataset.filter));
  const latest = $('#latest');
  if (latest) {
    latest.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      query.value = '';
      filterBy('New');
      $('.filter[data-filter="New"]').focus({preventScroll: true});
    });
    latest.href = '#new';
  }
  $('#reset').addEventListener('click', () => {
    query.value = '';
    filterBy('All');
    query.focus();
  });
  query.addEventListener('input', filter);
  sorting.addEventListener('change', () => {
    const [key, order] = sorting.value.split('-');
    for (const table of tables) {
      const bodies = Array.from(table.tBodies);
      bodies.sort((a, b) => {
        const position = original.get(a) - original.get(b);
        if (key === 'original') return position;
        const x = a.dataset[key], y = b.dataset[key];
        const delta = key === 'puzzle' ? x.localeCompare(y, 'en') : Number(x) - Number(y);
        return (order === 'desc' ? -delta : delta) || position;
      });
      table.append(...bodies);
    }
  });
  const checkHash = () => {
    if (location.hash === '#new') {
      query.value = '';
      filterBy('New');
      return;
    }
    const match = locate(location.hash.slice(1));
    if (!match) return;
    if (match.hidden) {
      category = 'All';
      query.value = '';
      filter();
    }
    select(match, false, false);
  };
  $('#tools').hidden = false;
  const initial = locate(location.hash.slice(1));
  if (location.hash === '#new') {
    const visible = current.hasAttribute('data-new');
    filterBy('New');
    if (visible) showClip(false);
  }
  else if (initial && initial !== current) select(initial, false, false);
  else showClip(false);
  window.addEventListener('hashchange', checkHash);
})();
