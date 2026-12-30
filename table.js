(() => {
  'use strict';
  const one = (q, e = document) => e.querySelector(q);
  const all = (q, e = document) => Array.from(e.querySelectorAll(q));
  const tabs = all('[data-tab]'), panels = all('[data-panel]');
  const records = all('[data-key]'), groups = all('[data-group]');
  const panelsById = new Map(panels.map(p => [p.id, p]));
  const byKey = new Map(records.map(row => [row.dataset.key, row]));
  const templates = new Map(all('template[data-replay]').map(t => [t.dataset.replay, t]));
  const slot = one('#preview'), player = one('#player');
  const query = one('#search-query'), summary = one('#found'), empty = one('#empty');
  const narrow = matchMedia('(max-width: 71rem)'), reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const folds = value => value.normalize('NFKD').toLowerCase().trim();
  const key = row => row.dataset.key;
  let panel, active, filter = 'All';
  const save = (hash, push = false) => {
    if (location.hash !== '#' + hash) history[push ? 'pushState' : 'replaceState'](null, '', '#' + hash);
  };
  function show(row, play = false) {
    if (row !== active) {
      player.classList.remove('opened');
      if (active) one('.play', active).removeAttribute('aria-current');
      active = row;
      const prev = one('video', slot);
      if (prev) prev.pause();
      player.hidden = !active;
      if (!active) { slot.replaceChildren(); return; }
      one('.play', active).setAttribute('aria-current', 'true');
      slot.replaceChildren(templates.get(key(active)).content.cloneNode(true));
      const video = one('video', slot);
      if (narrow.matches && !play) video.preload = 'none';
      video.addEventListener('error', () => {
        if (video !== one('video', slot)) return;
        video.hidden = true;
        one('.fallback', slot).hidden = false;
      });
      one('#return').href = '#' + key(active);
    }
    if (active && (play || (!reduce.matches && !narrow.matches))) {
      const video = one('video', slot);
      video.muted = true;
      video.play().catch(() => {});
    }
  }
  function preview() {
    if (!narrow.matches) return;
    player.classList.add('opened');
    one('video', slot).preload = 'metadata';
    player.scrollIntoView({block: 'start'});
    player.focus({preventScroll: true});
  }
  function apply(preferred) {
    const words = folds(query.value).split(/\s+/);
    all('[data-filter]', panel).forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === filter));
    let total = 0, first;
    for (const group of all('[data-group]', panel)) {
      let n = 0;
      const rows = all('[data-key]', group);
      const list = one('tbody', group);
      for (const row of rows) {
        const scores = all('.metric', row);
        const matches = scores.filter(s => filter === 'All' || filter === s.dataset.cat);
        row.hidden = !matches.length || !words.every(w => folds(row.dataset.search).includes(w));
        if (row.hidden) continue;
        all('[data-cat]', row).forEach(s => { s.hidden = filter !== 'All' && s.dataset.cat !== filter; });
        const top = matches[0];
        row.rank = [Number(top.dataset.gain), Number(top.dataset.base)];
        n += matches.length;
        total++;
      }
      // Use the same exact ratios as the static order when a single category is selected.
      const ordered = rows.filter(r => !r.hidden).sort((a,b) =>
        b.rank[0] * a.rank[1] - a.rank[0] * b.rank[1] || a.dataset.order - b.dataset.order);
      for (const r of ordered) list.append(r);
      group.hidden = !n;
      if (!first) first = ordered[0];
      one('.count', group).textContent = n;
    }
    summary.textContent = total + (total === 1 ? ' program' : ' programs');
    empty.hidden = !!total;
    const keep = preferred || active;
    show(keep && keep.closest('[data-panel]') === panel && !keep.hidden ? keep : first);
    if (byKey.has(location.hash.slice(1)) && (!active || location.hash.slice(1) !== key(active))) save(panel.id);
  }
  function select(next, chosen) {
    if (narrow.matches && active) {
      one('video', slot).pause();
      player.classList.remove('opened');
    }
    panel = next;
    one('.toolbar', panel).append(one('#query'));
    tabs.forEach(t => {
      const on = t.dataset.tab === panel.id;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
    });
    for (const p of panels) p.hidden = p !== panel;
    query.value = '';
    filter = 'All';
    apply(chosen || all('[data-key]', panel).sort((a,b) => a.dataset.order - b.dataset.order)[0]);
  }
  function route(initial) {
    const h = location.hash.slice(1);
    if (h === 'scoring' || h === 'methods') {
      if (!panel) select(panels[0]);
      document.getElementById(h).scrollIntoView();
      return;
    }
    const chosen = byKey.get(h);
    const next = chosen ? chosen.closest('[data-panel]') : panelsById.get(h) || panels[0];
    select(next, chosen);
    if (chosen) {
      if (narrow.matches) preview();
      else if (chosen.getBoundingClientRect().bottom > innerHeight || chosen.getBoundingClientRect().top < 0)
        chosen.scrollIntoView({block:'center'});
    } else if (!initial) window.scrollTo(0,0);
  }
  function tabEvent(t) {
    save(t.dataset.tab, true);
    select(panelsById.get(t.dataset.tab));
    t.focus({preventScroll:true});
  }
  one('.tabs').setAttribute('role', 'tablist');
  tabs.forEach((t,i) => {
    t.setAttribute('role','tab');
    t.setAttribute('aria-controls',t.dataset.tab);
    t.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); tabEvent(t);
    });
    t.addEventListener('keydown', e => {
      const j = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:tabs.length-1}[e.key];
      if (j === undefined) return;
      e.preventDefault(); tabEvent(tabs[(j + tabs.length) % tabs.length]);
    });
  });
  panels.forEach(p => p.setAttribute('role','tabpanel'));
  all('[data-filter]').forEach(b => b.addEventListener('click', () => {
    filter = b.dataset.filter; apply();
  }));
  records.forEach(row => {
    const link = one('.play', row);
    link.href = '#' + key(row);
    link.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); show(row, true); save(key(row), true); preview();
    });
  });
  query.addEventListener('input', () => apply());
  one('#clear').addEventListener('click', () => { select(panel); query.focus(); });
  one('#return').addEventListener('click', e => {
    e.preventDefault();
    if (active) {
      if (narrow.matches) {
        one('video', slot).pause();
        player.classList.remove('opened');
      }
      active.scrollIntoView({block:'center'});
      one('.play', active).focus({preventScroll:true});
    }
  });
  window.addEventListener('hashchange', () => route(false));
  document.documentElement.classList.add('enhanced');
  route(true);
})();