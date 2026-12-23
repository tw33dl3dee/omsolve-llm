(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const tbody = $('#machines tbody');
  const rows = Array.from(tbody.rows);
  const templates = new Map($$('template[data-replay]').map(t => [t.dataset.replay, t]));
  const selected = $('#selected');
  const player = $('#player');
  const query = $('#search-query');
  const back = $('.back');
  const filters = $$('.filter');
  const sorts = $$('.sort');
  if (templates.size !== rows.length || !window.HTMLTemplateElement) return;
  const original = new Map(rows.map((row,index) => [row, index]));
  let current = rows[0];
  let category = 'All';
  let sortBy = '';
  let direction = 1;
  const narrow = () => matchMedia('(max-width:72rem)').matches;
  const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const activeLink = row => row.querySelector('.play');
  const locate = slug => rows.find(row => row.dataset.key === slug);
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
  function filter() {
    const term = query.value.trim().toLowerCase();
    for (const row of rows) {
      const byWin = category === 'All' || row.dataset.win.split(' ').includes(category);
      row.hidden = !byWin || !searchText(row).includes(term);
    }
    const visible = Array.from(tbody.rows).filter(row => !row.hidden);
    $('#empty').hidden = !!visible.length;
    $('#count').textContent = visible.length + (visible.length === 1 ? ' solution' : ' solutions');
    if (visible.length && current.hidden) select(visible[0]);
    if (visible.length === 0) selected.querySelector('video').pause();
    for (const btn of filters) btn.setAttribute('aria-pressed', String(btn.dataset.filter === category));
  }
  for (const row of rows) {
    row.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (event.target.closest('a:not(.play), button')) return;
      if (window.getSelection()?.toString() && !event.target.closest('.play')) return;
      event.preventDefault();
      select(row, true);
    });
  }
  for (const btn of filters) btn.addEventListener('click', () => {
    category = btn.dataset.filter;
    filter();
  });
  $('#reset').addEventListener('click', () => {
    query.value = '';
    category = 'All';
    filter();
    query.focus();
  });
  query.addEventListener('input', filter);
  for (const btn of sorts) {
    btn.disabled = false;
    btn.addEventListener('click', () => {
      const key = btn.dataset.sort;
      direction = sortBy === key ? -direction : 1;
      sortBy = key;
      for (const b of sorts) b.parentElement.removeAttribute('aria-sort');
      btn.parentElement.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
      const ordered = rows.slice().sort((a,b) => {
        const x = a.dataset[key], y = b.dataset[key];
        const delta = key === 'puzzle' ? x.localeCompare(y, 'en') : Number(x) - Number(y);
        return (delta * direction) || (original.get(a) - original.get(b));
      });
      tbody.append(...ordered);
    });
  }
  const checkHash = () => {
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
  if (initial && initial !== current) select(initial, false, false);
  else showClip(false);
  window.addEventListener('hashchange', checkHash);
})();
