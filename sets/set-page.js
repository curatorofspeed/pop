/* Pop Card Index — set checklist pages (ported from F1 Card Index): section tabs, search, check-off
   tracking, the "On the Index" filter, copy link and the photo viewer. The page works without it
   (every section stacked, as built); with it, the sections the build tagged data-tab="…" become tabs
   (?tab=… in the link), the checklist rows get a checkbox saved on this device (localStorage
   pop_set_<slug>), and the gallery photos open larger. Pairs with tools/build_sets.js (markup) and
   sets/market.js (live numbers).

   A tick is keyed by the tab, the section the row sits in (<section class="grp-sec" data-grp>) and
   the row's own text — elements marked .nk (the "on the Index" chips) are not part of it, so a
   character joining the Index never loses anyone's ticks. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const body = $('.sp-body'), bar = $('.sp-tabs');
  if (body && bar) tabs();
  shareAndViewer();
  function tabs() {
  const slug = document.body.getAttribute('data-set') || '';
  const KEY = 'pop_set_' + slug;
  const CHECKS = ['parallels', 'base', 'autos', 'relics', 'inserts'];
  const NOUN = { parallels: 'parallels', base: 'base cards', autos: 'autographs', relics: 'relics', inserts: 'inserts' };
  /* a tab can name its rows itself (Lorcana's "Cards" tab: data-noun="cards") */
  const nounOf = id => { const t = $('[role="tab"][data-tab="' + id + '"]', bar); return (t && t.dataset.noun) || NOUN[id]; };
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const hash = str => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };

  /* ---------- panels: each tab's sections, in page order ---------- */
  const tabs = $$('[role="tab"]', bar);
  const panels = {};
  tabs.forEach(t => {
    const id = t.dataset.tab, nodes = $$(':scope > [data-tab="' + id + '"]', body);
    if (!nodes.length) { t.remove(); return; }
    const p = document.createElement('div');
    p.className = 'sp-panel'; p.id = 'panel-' + id; p.tabIndex = -1;
    p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', t.id);
    nodes[0].before(p);
    nodes.forEach(n => p.appendChild(n));
    panels[id] = p;
  });
  const order = $$('[role="tab"]', bar).map(t => t.dataset.tab);
  if (!order.length) return;   /* (returns from tabs()) */

  /* ---------- rows: what can be ticked off, with a stable key ---------- */
  let saved = new Set();
  try { saved = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) {}
  const store = () => { try { if (saved.size) localStorage.setItem(KEY, JSON.stringify([...saved])); else localStorage.removeItem(KEY); } catch (e) {} };
  const textOf = el => { const c = el.cloneNode(true); $$('a.shop, input, .ck, .nk', c).forEach(x => x.remove()); return c.textContent; };
  const groupOf = el => { const s = el.closest('.grp-sec'); return s ? s.getAttribute('data-grp') || '' : ''; };
  const rows = {};
  CHECKS.forEach(id => {
    const p = panels[id];
    if (!p) return;
    rows[id] = [];
    $$('tbody tr', p).forEach(r => {
      const label = norm(textOf(r));
      if (!label) return;
      const grp = groupOf(r);
      const k = id[0] + hash(id + '|' + norm(grp) + '|' + label);
      const nameCell = r.cells[1] && /^#/.test(r.cells[0].textContent.trim()) ? r.cells[1] : r.cells[0];
      const human = ((grp ? grp + ' ' : '') + textOf(nameCell).replace(/\s+/g, ' ').trim()).slice(0, 90);
      const box = document.createElement('input');
      box.type = 'checkbox'; box.className = 'ck-box';
      box.setAttribute('aria-label', 'I have ' + human);
      box.checked = saved.has(k);
      const td = document.createElement('td'); td.className = 'ck'; td.appendChild(box); r.insertBefore(td, r.firstChild);
      r.classList.toggle('got', box.checked);
      box.addEventListener('change', () => {
        if (box.checked) saved.add(k); else saved.delete(k);
        r.classList.toggle('got', box.checked);
        store(); counts(); if (state.only) filter();
      });
      rows[id].push({ r, k, box, ours: r.classList.contains('ours'), text: norm(grp + ' ' + textOf(r)) });
    });
    $$('thead tr', p).forEach(tr => { const th = document.createElement('th'); th.className = 'ck'; th.innerHTML = '<span class="vh">Got it</span>'; tr.insertBefore(th, tr.firstChild); });
  });

  /* ---------- toolbar: search, "checked only", "on the Index", progress ---------- */
  const tools = $('.sp-tools'), q = $('#spQ'), only = $('#spOnly'), ours = $('#spOurs'), count = $('#spCount'), got = $('#spGot'), empty = $('#spEmpty');
  const state = { tab: order[0], only: false, ours: false };
  function counts() {
    const list = rows[state.tab];
    if (list && count) count.textContent = list.filter(x => x.box.checked).length + ' of ' + list.length + ' checked';
    const all = Object.values(rows).reduce((a, l) => a + l.filter(x => x.box.checked).length, 0);
    if (got) { got.hidden = !all; got.textContent = all + ' checked'; }
  }
  function filter() {
    const list = rows[state.tab], p = panels[state.tab];
    if (!list || !p) return;
    const v = norm(q.value);
    let shown = 0;
    list.forEach(x => {
      const ok = (!v || x.text.indexOf(v) > -1) && (!state.only || x.box.checked) && (!state.ours || x.ours);
      x.r.classList.toggle('sp-hide', !ok); if (ok) shown++;
    });
    /* a section with nothing left to show goes too */
    const narrowed = !!(v || state.only || state.ours);
    $$('.grp-sec', p).forEach(sec => {
      const rs = $$('tbody tr', sec);
      if (!rs.length) return;
      sec.classList.toggle('sp-hide', narrowed && !rs.some(r => !r.classList.contains('sp-hide')));
    });
    $$('.jump', p).forEach(j => j.classList.toggle('sp-hide', narrowed));
    empty.hidden = shown > 0;
    if (!shown) empty.textContent = state.only && !v ? 'Nothing checked in ' + nounOf(state.tab) + ' yet — tick the cards you have.'
      : state.ours && !v ? 'No ' + nounOf(state.tab) + ' of characters on the Index in this set.'
      : 'No ' + nounOf(state.tab) + ' match “' + q.value.trim() + '”.';
  }
  if (q) q.addEventListener('input', filter);
  if (only) only.addEventListener('click', () => { state.only = !state.only; only.setAttribute('aria-pressed', String(state.only)); filter(); });
  if (ours) ours.addEventListener('click', () => { state.ours = !state.ours; ours.setAttribute('aria-pressed', String(state.ours)); filter(); });

  /* ---------- tabs ---------- */
  function show(id, focus) {
    if (!panels[id]) id = order[0];
    state.tab = id;
    $$('[role="tab"]', bar).forEach(t => { const on = t.dataset.tab === id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== id; });
    const checkable = !!rows[id] && rows[id].length && !!tools;
    if (tools) tools.hidden = !checkable;
    if (checkable) {
      q.placeholder = 'Search ' + nounOf(id) + '…'; q.value = '';
      if (ours) { const any = rows[id].some(x => x.ours); ours.hidden = !any; if (!any && state.ours) { state.ours = false; ours.setAttribute('aria-pressed', 'false'); } }
      filter(); counts();
    } else if (empty) empty.hidden = true;
    const u = new URL(location.href);
    if (id === order[0]) u.searchParams.delete('tab'); else u.searchParams.set('tab', id);
    history.replaceState(null, '', u.pathname + u.search + u.hash);
    if (focus) $('[role="tab"][data-tab="' + id + '"]', bar).focus();
  }
  bar.addEventListener('click', e => { const t = e.target.closest('[role="tab"]'); if (t) show(t.dataset.tab); });
  bar.addEventListener('keydown', e => {
    const i = order.indexOf(state.tab);
    const to = e.key === 'ArrowRight' ? order[(i + 1) % order.length] : e.key === 'ArrowLeft' ? order[(i - 1 + order.length) % order.length]
      : e.key === 'Home' ? order[0] : e.key === 'End' ? order[order.length - 1] : null;
    if (to) { e.preventDefault(); show(to, true); }
  });
  /* "See the market →" and other in-page jumps to a tab */
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-go]');
    if (!a || !panels[a.dataset.go]) return;
    e.preventDefault(); show(a.dataset.go);
    bar.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
  /* a link to one section (#s-…) opens its tab first */
  const tabOfHash = () => {
    const el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const p = el && el.closest('.sp-panel');
    return p ? p.id.replace(/^panel-/, '') : null;
  };
  window.addEventListener('hashchange', () => {
    const t = tabOfHash();
    if (t && t !== state.tab) { show(t); const el = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (el) el.scrollIntoView(); }
  });
  bar.hidden = false;
  const want = new URL(location.href).searchParams.get('tab'), fromHash = tabOfHash();
  show(fromHash || (want && panels[want] ? want : order[0]));
  if (fromHash) { const el = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (el) el.scrollIntoView(); }
  counts();

  }   /* end of tabs() */

  function shareAndViewer() {
  /* ---------- copy / share the link ---------- */
  const toast = msg => {
    let t = $('.sp-toast');
    if (!t) { t = document.createElement('div'); t.className = 'sp-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 2200);
  };
  const copyBtn = $('[data-copy]');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const url = location.href, title = document.title.replace(/\s*\|.*$/, '');
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast('Link copied'); }
    catch (e) { const i = document.createElement('input'); i.value = url; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); toast('Link copied'); } catch (_) { toast(url); } i.remove(); }
  });

  /* ---------- photo viewer ---------- */
  const lb = $('#spLb'), gal = $('#spGal');
  if (lb && gal && lb.showModal) {
    let i = 0;
    const items = () => $$('[data-img]', gal);
    const paint = () => {
      const list = items(), b = list[i];
      if (!b) return;
      $('img', lb).src = b.dataset.img; $('img', lb).alt = b.dataset.cap;
      $('.sp-lb-p', lb).textContent = b.dataset.p;
      $('.sp-lb-t', lb).textContent = b.dataset.cap;
      $('.sp-lb-m', lb).textContent = b.dataset.m;
      $('.sp-lb-go', lb).href = b.dataset.href;
      $('.sp-lb-n', lb).textContent = (i + 1) + ' of ' + list.length;
      $$('.sp-lb-nav', lb).forEach(n => { n.hidden = list.length < 2; });
    };
    const step = d => { const n = items().length; i = (i + d + n) % n; paint(); };
    gal.addEventListener('click', e => { const b = e.target.closest('[data-img]'); if (!b) return; i = +b.dataset.i || 0; paint(); lb.showModal(); });
    $('.sp-lb-x', lb).addEventListener('click', () => lb.close());
    $('.sp-lb-prev', lb).addEventListener('click', () => step(-1));
    $('.sp-lb-next', lb).addEventListener('click', () => step(1));
    lb.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); });
    lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });   /* backdrop */
  }
  }   /* end of shareAndViewer() */
})();
