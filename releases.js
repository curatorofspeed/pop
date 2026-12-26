/* =============================================================================
   releases.js — the homepage's Release calendar (/#releases): one box on the stand,
   the other releases on the shelf, and a list of what each one sold after it came out.
   index.html fetches this file, releases.css, releases-data.js and sets/market.js the
   first time the page is opened, and shows a plain list if one of them doesn't load.

   H, from index.html: rel (the calendar, oldest first); sales() and lots() (the
   homepage's own lists); data() ({sales, lots}, each 'wait', 'ok' or 'off'); and its
   helpers. Which sales and lots are a release's own is the set pages' rule (inSet in
   sets/market.js), so a count here and on the set page is the same count.
   ============================================================================= */
window.POPCI_ROOM = function (H) {
  'use strict';
  const { esc, money, boardHref, wrapEbay } = H, T = window.POPCI_T, DAY = 864e5, $ = q => document.querySelector(q);
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const at = d => Date.parse(d + 'T00:00:00Z');
  const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  const word = n => WORDS[n] || String(n), low = n => word(n).toLowerCase(), num = n => n.toLocaleString('en-US'), pl = (n, w, ws) => num(n) + ' ' + (n === 1 ? w : ws || w + 's');
  const dt = (d, o) => new Date(at(d)).toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, o));
  const md = d => dt(d, { month: 'short', day: 'numeric' }), mdy = d => dt(d, { month: 'short', day: 'numeric', year: 'numeric' }), long = d => dt(d, { weekday: 'long', month: 'long', day: 'numeric' });
  const date = d => /^\d{4}-\d\d-\d\d$/.test(d) ? mdy(d) : d;       /* a few old records carry only a year */
  const short = n => n >= 1e4 ? '$' + (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : money(n);
  const who = id => String((H.byId[id] || {}).name || id).replace(/ \(.*\)$/, '');
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const isLor = id => /-lorcana$/.test(id);
  /* a card without its set's name, its character's and its grade: the reader sees those already */
  function brief(title, id, r) {
    if (isLor(id)) return lorcana(title);
    const name = who(id), bare = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');   /* a listing says Padme, the Index Padmé */
    let t = T.shortTitle(title, (H.byId[id] || {}).name, r.name).replace(/^(?:(?:Topps|Upper Deck|SkyBox|Kakawow)\s+)+/, '');
    if (bare !== name) t = t.replace(new RegExp(rx(bare), 'i'), '');
    return t.replace(/ as (?=Auto)/i, ' ').replace(/ \/ (?=\()/, ' ').replace(/^\w*\/\w+\s*\u2014\s*/, '').replace(/\s{2,}/g, ' ').replace(/^[\u2014\u00b7\s]+/, '').replace(/[\s\u00b7]+$/, '');
  }
  /* the Index follows Lorcana cards by name and version ("Buzz Lightyear — Jungle Ranger"), so what's left to say is which printing */
  function lorcana(t) {
    const no = t.match(/\biconic\s+#?(\d+)/i);
    return /challenge|prize|\bDLC\b/i.test(t) ? 'Prize card' : no ? 'Iconic #' + no[1] : '';
  }

  /* ---------- the releases ---------- */
  const F = window.POPCI_RELEASES || {};
  const R = H.rel.map(r => Object.assign({ nick: r.short, line: '', light: '#8a968f', letters: [r.short] }, F[r.id], r)), by = Object.fromEntries(R.map(r => [r.id, r]));
  R.forEach(r => {
    r.ar = r.box ? r.box[0] / r.box[1] : .9;
    r.year = (r.name.match(/^(?:19|20)\d\d\b/) || [''])[0];
    r.twice = R.some(x => x !== r && x.nick === r.nick);        /* two sets called Chrome Star Wars: the year tells them apart */
    r.chase = (r.watch || []).filter(id => H.byId[id]).map(id => ({ id, who: who(id) }));
  });
  const LINES = ['Star Wars', 'Marvel', 'Disney', 'Lorcana'].filter(l => R.some(r => r.line === l));

  /* what each release has sold, what is live now, and so where it stands:
     soon, today, sold, fresh (nothing sold on file yet, but lots live), quiet; wait and off while the sales load or if they don't */
  let D = { sales: 'wait', lots: 'wait' }, SOLD = [];
  function read() {
    D = H.data();
    const now = new Date(), two = n => String(n).padStart(2, '0'), today = now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()), lots = D.lots === 'ok' ? H.lots() : [];
    SOLD = D.sales === 'ok' ? H.sales() : [];
    R.forEach(r => {
      const inIt = (t, d, id) => T.inSet(t, r.match, d, id), graded = s => s.grade && !/^raw$/i.test(s.grade) ? ' ' + s.grade : '';
      r.to = H.daysTo(r.date); r.out = -r.to;
      const rows = r.match ? SOLD.filter(s => inIt(s.card + graded(s), s.date, s.d.id) || s.raw && s.raw !== s.card && inIt(s.raw + graded(s), s.date, s.d.id)) : [];
      r.sold = rows.map(s => sale(s, r)); r.top = r.sold[0] || null; r.n = rows.length; r.vol = rows.reduce((a, s) => a + s.price, 0);
      r.dots = r.sold.filter(s => !isNaN(s.day));
      /* a listing that names a set before release day is an earlier edition's, so lots count from release day on */
      const live = r.match && r.to <= 0 ? lots.filter(l => inIt(l.title, today, l.driver_id)) : [], lead = {};
      live.forEach(l => { const b = lead[l.driver_id] = lead[l.driver_id] || { who: who(l.driver_id), b: 0 }; b.b += +l.bids || 0; });
      r.live = { n: live.length, bids: live.reduce((a, l) => a + (+l.bids || 0), 0), above: r.top ? live.filter(l => +l.current_bid > r.top.p).length : 0,
        hot: live.sort((a, b) => (+b.current_bid || 0) - (+a.current_bid || 0)).slice(0, 3).map(l => lot(l, r)), lead: Object.values(lead).sort((a, b) => b.b - a.b)[0] };
      r.past = r.before ? earlier(r) : null;
      r.st = r.to > 0 ? 'soon' : r.to === 0 ? 'today' : D.sales === 'wait' ? 'wait' : D.sales === 'off' ? 'off' : r.top ? 'sold' : r.live.n ? 'fresh' : D.lots === 'wait' ? 'wait' : 'quiet';
    });
  }
  const sale = (s, r) => { const d = String(s.date || '').slice(0, 10), g = isLor(s.d.id) && !/^raw$/i.test(s.grade || '') && s.grade; return { p: s.price, who: who(s.d.id), t: [brief(isLor(s.d.id) ? s.card + ' ' + s.raw : s.card, s.d.id, r), g].filter(Boolean).join(', '), dt: d, day: Math.round((at(d) - at(r.date)) / DAY), img: s.imgNote ? '' : s.img, href: H.saleHref(s), all: (s.card + ' ' + s.raw).toLowerCase() }; };
  const lot = (l, r) => ({ bid: +l.current_bid || 0, bids: +l.bids || 0, who: who(l.driver_id), t: brief(l.title, l.driver_id, r), no: (String(l.title).match(/#\d+(?!\d*\/)/) || [''])[0], ends: H.endMs(l), img: l.image_url || '', href: H.lotHref(l) });
  /* the highest sale of the same product from another year */
  function earlier(r) {
    const yr = t => (String(t).match(/^(20\d\d)\s/) || [])[1], ok = t => yr(t) && yr(t) !== r.year && T.inSet(t, r.before);
    const s = SOLD.find(x => ok(x.card) || ok(x.raw));
    return s && Object.assign(sale(s, r), { year: yr(s.card) || yr(s.raw) });
  }
  /* the highest sale of each Lorcana card on the Index, for a Lorcana set with nothing of its own to show yet */
  function family() {
    const seen = new Set();
    return SOLD.filter(s => isLor(s.d.id) && !seen.has(s.d.id) && seen.add(s.d.id)).slice(0, 3).map(s => sale(s, {}));
  }
  /* what the reader sees first: the next release, or the latest once the calendar runs out */
  const next = () => R.find(r => r.to >= 0) || R[R.length - 1];

  /* a release without box art gets a plain, unbranded box with its name on it */
  function plain(r) {
    const L = r.letters, y0 = 128 - (L.length - 1) * 17;
    return '<svg viewBox="0 0 180 200" aria-hidden="true" focusable="false"><path d="M22 24h136l16 22H6z" fill="#3a3f4b"/><path d="M22 24h136l16 22H6z" fill="' + r.light + '" fill-opacity=".34"/><path d="M6 46h168v150H6z" fill="color-mix(in srgb,' + r.light + ' 24%,#181b22)"/>' +
      '<path d="M6 46h168v150H6z" fill="none" stroke="#fff" stroke-opacity=".14"/><path d="M20 62h140M20 180h140" stroke="' + r.light + '" stroke-opacity=".75" stroke-width="1.5"/>' +
      L.map((t, i) => '<text x="90" y="' + (y0 + i * 34) + '" text-anchor="middle" fill="#faf2e1" style="font:800 ' + Math.min(34, Math.floor(276 / t.length)) + 'px var(--disp);text-transform:uppercase">' + esc(t) + '</text>').join('') + '</svg>';
  }
  const pic = r => r.box ? '<img src="/img/sets/' + esc(r.set || r.art) + '.webp" alt="" decoding="async" draggable="false">' : plain(r);
  const photo = s => '<span class="rl-ph">' + (s.img ? '<img src="' + esc(s.img) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' : '') + '</span>';
  const boxW = (r, w, h) => Math.round(Math.min(w, h * r.ar));
  const sk = t => '<span class="sk">' + t + '</span>';

  /* ---------- the words ---------- */
  const onDay = s => isNaN(s.day) ? '' : s.day < 0 ? ' came before release day' : s.day === 0 ? ' came on release day' : ' came on <b>day ' + num(s.day) + '</b>';
  function say(r) {
    const n = r.to, top = r.top, yr = +r.date.slice(0, 4) === new Date().getFullYear() ? '' : ' ' + r.date.slice(0, 4);
    const a = r.st === 'soon' ? word(n) + ' day' + (n === 1 ? '' : 's') + ' to' : r.st === 'today' ? 'Out today' : r.st === 'sold' ? 'The best of' + (r.twice ? ' ' + r.year : '') : r.out <= 30 ? 'Just out' : 'Out since ' + dt(r.date, { month: 'long' }) + yr;
    const when = r.st === 'soon' ? long(r.date) + yr.replace(' ', ', ') : r.st === 'today' ? long(r.date) : /\d\s*[–-]\s*\d/.test(r.range || '') ? r.range : r.st === 'sold' || r.out <= 30 ? 'Out since ' + mdy(r.date) : long(r.date) + ', ' + r.date.slice(0, 4);
    const p = [];
    if (r.st === 'sold') {
      p.push((r.n === 1 ? 'Its one sale on file' : 'Its highest sale on file') + onDay(top) + ': ' + esc(top.who) + ', <b>' + money(top.p) + '</b>.');
      if (r.odds && r.odds.when.every(w => top.all.includes(w))) p.push('Published odds of ' + esc(r.odds.what) + ': 1 in ' + num(Math.round(r.odds.n)) + ' ' + esc(r.odds.pack.toLowerCase()) + ' packs.');
      else if (r.hook) p.push(esc(r.hook));
    } else {
      if (r.hook) p.push(esc(r.hook));
      if (r.st === 'quiet') p.push('Nothing from it has sold on file yet.');
    }
    const facts = [[r.cards, 'cards'], [r.signers, 'signers'], [r.artists, 'sketch artists']].filter(x => x[0]);
    const shop = wrapEbay('https://www.ebay.com/sch/i.html?_nkw=' + encodeURIComponent(r.name.replace(' \u2014 ', ' ').replace(/!$/, '')) + '&_sacat=0&customid=releases-' + r.id);
    return '<div class="rl-a"><h2 class="rl-h"><span class="a">' + esc(a) + '</span> <span class="vt-foil">' + esc(r.nick) + '</span></h2>' +
      '<p class="rl-when"><b>' + esc(when) + '</b> <span>' + esc(r.maker) + '</span></p>' +
      (r.st === 'soon' ? '<button type="button" class="rl-cal" data-ics="' + r.id + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 12.5v5M9.5 15h5"/></svg>Add to calendar</button>' : '') + '</div><div class="rl-z">' +
      (p.length ? '<p class="rl-p">' + p.join(' ') + '</p>' : '') +
      (facts.length > 1 && r.st !== 'sold' ? '<dl class="rl-facts">' + facts.map(f => '<div><dt>' + f[1] + '</dt><dd>' + num(f[0]) + '</dd></div>').join('') + '</dl>' : '') +
      (r.chase.length ? '<p class="rl-watch"><span class="label">Watch</span>' + r.chase.slice(0, 4).map(w => '<a href="' + boardHref(w.id) + '" style="' + H.tcv(H.byId[w.id].color) + '">' + esc(w.who) + '</a>').join(' ') + (r.set && r.chars > 4 ? ' <a class="rl-more" href="/sets/' + esc(r.set) + '">+' + (r.chars - Math.min(4, r.chase.length)) + ' more</a>' : '') + '</p>' : '') +
      '<div class="rl-go">' + (r.set ? '<a class="btn" href="/sets/' + esc(r.set) + '" aria-label="' + esc('Full checklist: ' + r.name) + '">Full checklist &rarr;</a>' : '') +
        '<a class="btn ghost" href="' + esc(shop) + '" target="_blank" rel="noopener sponsored" aria-label="' + esc('Shop ' + r.name + ' on eBay (opens eBay, affiliate link)') + '">Shop on eBay &#8599;</a><span class="rl-aff">eBay links are affiliate links</span></div></div>';
  }

  /* ---------- the right side ---------- */
  const row = (s, price, small, line) => '<li><a href="' + esc(s.href) + '">' + photo(s) + '<span><span class="p">' + price + (small ? '<small>' + small + '</small>' : '') + '</span><span class="w">' + line + '</span></span></a></li>';
  const card = s => '<b>' + esc(s.t ? s.who.split(' \u2014 ')[0] : s.who) + '</b>' + (s.t ? ' · ' + esc(s.t) : '');
  const ends = l => l.ends === null ? '' : new Date(l.ends).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  function ladder(r) {
    /* packs to open for one, on a scale where each step up is ten times more; the rungs are kept far enough apart to read */
    const g = r.ladder.rungs, H0 = 262, mx = Math.log10(g[g.length - 1][1]) * 1.02, ys = g.map(x => 14 + Math.log10(x[1]) / mx * (H0 - 26)), f = n => num(n < 10 ? Math.round(n * 10) / 10 : Math.round(n));
    for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + 40);
    if (ys[ys.length - 1] > H0 - 10) for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], i === ys.length - 1 ? H0 - 10 : ys[i + 1] - 40);
    return '<p class="label">What you could pull</p><p class="rl-sub">' + esc(r.ladder.pack) + ' packs to open for one, on average, from ' + esc(r.maker.split(' · ')[0]) + '’ published odds.</p>' +
      '<ol class="rl-lad">' + g.map((x, i) => '<li style="--y:' + ys[i].toFixed(1) + ';--i:' + i + ';--g:' + Math.round(i / (g.length - 1) * 100) + '%"><span><b>' + f(x[1]) + ' <small>packs</small></b><span>' + esc(x[0]) + '</span></span></li>').reverse().join('') + '</ol>';
  }
  function side(r) {
    const past = r.past ? '<a class="rl-nug" href="' + esc(r.past.href) + '">' + photo(r.past) + '<span>Highest from an earlier edition: <b>' + money(r.past.p) + '</b>, ' + esc(r.past.who) + ' from ' + r.past.year + '.</span></a>' : '';
    if (r.st === 'wait') return '<p class="label">Highest on file</p><div class="rl-wait" aria-hidden="true">' + ('<i></i><span>' + sk('$00,000') + sk('A card and its number') + '</span>').repeat(3) + '</div>';
    if (r.st === 'sold') {
      const l = r.live.hot[0];
      return '<p class="label">Highest on file</p>' +
        '<ol class="rl-pod">' + r.sold.slice(0, 3).map(s => row(s, money(s.p), isNaN(s.day) ? '' : s.day < 0 ? pl(-s.day, 'day') + ' before' : s.day ? 'day ' + num(s.day) : 'release day', card(s))).join('') + '</ol>' +
        (D.lots === 'wait' ? '<p class="rl-nug txt">' + sk('00 lots live now, with 000 bids') + '</p>'
          : r.live.above ? '<a class="rl-hot" href="' + esc(l.href) + '"><span>' + (r.live.above === 1 ? 'A live bid is' : word(r.live.above) + ' live bids are') + ' already higher. ' + esc(l.who + (l.no ? ' ' + l.no : '')) + ' is at <b>' + money(l.bid) + '</b>' + (ends(l) ? ', closing ' + ends(l) : '') + '.</span></a>'
          : r.live.n ? '<p class="rl-nug txt"><span><b>' + pl(r.live.n, 'lot') + ' live now</b>, with ' + pl(r.live.bids, 'bid') + '.' + (l.bid ? ' The highest is ' + money(l.bid) + ' for ' + esc(l.who) + '.' : '') + '</span></p>'
          : '<p class="rl-nug txt"><span><b>' + pl(r.n, 'sale') + ' on file</b>, ' + money(r.vol) + ' in all.</span></p>');
    }
    if (r.st === 'fresh') return '<p class="label">On the block now</p><p class="rl-sub">' + pl(r.live.n, 'live lot') + ' and ' + pl(r.live.bids, 'bid') + ' so far.' + (r.live.n > 20 && r.live.lead ? ' ' + esc(r.live.lead.who) + ' leads with ' + num(r.live.lead.b) + '.' : '') + '</p>' +
      '<ol class="rl-pod">' + r.live.hot.map(l => row(l, l.bid ? money(l.bid) : 'No bids', pl(l.bids, 'bid') + (ends(l) ? ' · ends ' + ends(l) : ''), card(l))).join('') + '</ol>' + past;
    if (r.ladder) return ladder(r) + past;
    const off = r.st === 'off' ? '<p class="rl-sub">The sales didn’t load. Reload the page to try again.</p>' : '';
    if (r.rarity) { const mx = Math.max(...r.rarity.map(x => x[1])); return '<p class="label">What’s in it</p><p class="rl-sub">' + num(r.cards) + ' cards, by rarity.</p><ul class="rl-rar">' + r.rarity.slice().reverse().map((x, i, l) => '<li style="--w:' + (x[1] / mx * 100).toFixed(1) + ';--g:' + Math.round((1 - i / (l.length - 1)) * 100) + '%"><span>' + esc(x[0]) + '</span><i></i><b>' + x[1] + '</b></li>').join('') + '</ul>' + off; }
    const fam = r.line === 'Lorcana' ? family() : [];
    if (fam.length) return '<p class="label">' + (r.st === 'soon' ? 'The cards to beat' : 'The highest in Lorcana') + '</p><p class="rl-sub">There’s no checklist ' + (r.st === 'soon' ? 'yet. Until it’s out, these' : 'for this one here yet. These') + ' are the highest Lorcana sales on file, one per card.</p><ol class="rl-pod">' + fam.map(s => row(s, money(s.p), date(s.dt), card(s))).join('') + '</ol>';
    return '<p class="label">' + (r.st === 'soon' ? 'What you could pull' : 'On the calendar') + '</p><p class="rl-sub">' + (/print-on-demand/.test(r.maker) ? 'These cards were printed to order, so there’s no box and no checklist to show.' + (r.box ? ' This is the card itself, sealed in its Topps NOW case.' : '') : r.set ? 'The full checklist is on its own page.' : r.st === 'soon' ? 'The checklist isn’t out yet. Check back closer to release day.' : 'There’s no checklist for this one here yet.') + '</p>' + off;
  }

  /* ---------- the stand ---------- */
  function big(r) {
    if (r.st === 'soon') return [String(r.to), (r.to === 1 ? 'day' : 'days') + ' to go'];
    if (r.st === 'today') return ['Today', 'release day'];
    if (r.st === 'sold') return [short(r.top.p), r.n === 1 ? 'its one sale on file' : 'highest of ' + r.n + ' sales on file'];
    if (r.st === 'fresh') return [num(r.live.n), r.live.n === 1 ? 'lot live now' : 'lots live now'];
    if (r.st === 'wait') return ['', 'looking up its sales'];
    if (r.cards) return [num(r.cards), 'cards in the set'];
    return [num(r.out), r.out === 1 ? 'day out' : 'days out'];
  }
  const fit = (t, w, h) => { const k = t.replace(/[.,]/g, '').length + (t.length - t.replace(/[.,]/g, '').length) * .5; return Math.round(Math.min(330, h, w / ((k || 1) * .47))); };
  let onStand = '';
  function stand(r, flying) {
    const el = $('#rlStand'), w = el.clientWidth, h = el.clientHeight, b = big(r), slab = r.st === 'sold' && r.top.img, was = [r.id, w, h, b, slab && r.top.href].join();
    if (was === onStand && !flying) return;                     /* nothing on it has changed */
    const come = !onStand || !onStand.startsWith(r.id + ',') || flying; onStand = was;
    const see = r.st === 'sold' ? .88 : .68, fs = fit(b[0] || '0', w * .92, h * (r.st === 'sold' ? .5 : .62)), base = parseFloat(getComputedStyle(el).getPropertyValue('--floor')) || 86;
    const bw = boxW(r, Math.min(w * (slab ? .7 : .84), 340), h - base - 26 - fs * .7 * see), top = h - base - bw / r.ar - fs * .7 * see;
    el.innerHTML = '<span class="rl-num" aria-hidden="true" style="--fs:' + fs + 'px;--nt:' + Math.round(26 + Math.max(0, top - 26) * .75) + 'px">' + esc(b[0]) + '</span><span class="rl-pool"></span>' +
      '<span class="rl-box" id="rlBox" style="--bw:' + bw + 'px;--ar:' + r.ar.toFixed(4) + ';--shift:' + (slab ? '-26px' : '0px') + (flying ? ';visibility:hidden' : '') + '">' + pic(r) + '</span>' +
      (slab ? '<a class="rl-slab' + (come ? ' in' : '') + '" href="' + esc(r.top.href) + '" aria-label="' + esc('The highest sale on file: ' + r.top.who + ', ' + money(r.top.p)) + '"><img src="' + esc(r.top.img) + '" alt="" decoding="async" onerror="this.parentNode.remove()"></a>' : '') +
      '<p class="rl-cap">' + (r.st === 'sold' || r.st === 'today' || !b[0] ? b[1] : '<b>' + esc(b[0]) + '</b> ' + b[1]) + '</p>';
  }

  /* ---------- choosing a box: it flies from the shelf to the stand, and the last one goes home ---------- */
  let cur = null;
  const btn = id => $('.rl-b[data-id="' + id + '"]');
  /* new words in a block, only if they changed; a reader's focus stays on the same link */
  const HTML = new Map();
  function put(q, html) {
    const el = $(q); if (HTML.get(q) === html) return;
    const i = [...el.querySelectorAll('a,button')].indexOf(document.activeElement);
    el.innerHTML = html; HTML.set(q, html);
    if (i > -1) { const n = el.querySelectorAll('a,button')[i]; if (n) n.focus({ preventScroll: true }); }
  }
  function fly(r, a, b, ms) {
    const room = $('#rl').getBoundingClientRect(), f = document.createElement('span');
    f.className = 'rl-fly'; f.innerHTML = pic(r); f.style.cssText = 'left:' + (b.left - room.left) + 'px;top:' + (b.top - room.top) + 'px;width:' + b.width + 'px;height:' + b.height + 'px';
    $('#rl').append(f);
    const k = a.width / b.width;
    return f.animate([{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + k + ')' }, { transform: 'translate(' + (a.left - b.left) * .4 + 'px,' + ((a.top - b.top) * .4 - 34) + 'px) scale(' + (k + (1 - k) * .62) + ')', offset: .55 }, { transform: 'none' }],
      { duration: ms, easing: 'cubic-bezier(.3,.75,.25,1)' }).finished.catch(() => {}).then(() => f.remove());
  }
  const words = r => { put('#rlSay', say(r)); put('#rlSide', side(r)); };
  function pick(id, first) {
    const r = by[id]; if (!r || cur === r) return;
    const old = cur, move = !first && !calm.matches && document.visibilityState === 'visible' && document.querySelectorAll('.rl-fly').length < 3;   /* an arrow key held down just steps */
    const from = move && btn(id).querySelector('.rl-bx').getBoundingClientRect(), leave = move && old && $('#rlBox').getBoundingClientRect();
    cur = r;
    $('#rl').style.setProperty('--vt-c', r.light);
    document.querySelectorAll('.rl-b').forEach(b => { const on = b.dataset.id === id; b.setAttribute('aria-pressed', on); b.tabIndex = on ? 0 : -1; });
    $('#rlSide').classList.add('rl-in-up'); words(r); stand(r, move);
    if (move) {
      fly(r, from, $('#rlBox').getBoundingClientRect(), 560).then(() => { if (cur === r) $('#rlBox').style.visibility = ''; });
      if (old) { const home = btn(old.id).querySelector('.rl-bx'); home.style.visibility = 'hidden'; fly(old, leave, home.getBoundingClientRect(), 460).then(() => { home.style.visibility = ''; }); }
      $('#rlSay').animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    if (!first) { const b = big(r); $('#rlLive').textContent = r.name + ': ' + (r.st === 'sold' ? money(r.top.p) + ', ' + b[1] : r.st === 'today' ? 'out today' : b.join(' ').trim()); }
    show(id, first || calm.matches ? 'auto' : 'smooth');
  }
  function show(id, behavior) {
    const row = $('#rlRow'), it = btn(id).parentNode, w = row.clientWidth, x = it.offsetLeft - row.scrollLeft;
    if (x < 70 || x + it.offsetWidth > w - 70) row.scrollTo({ left: it.offsetLeft - w * .62, behavior });
  }

  /* ---------- the shelf ---------- */
  const tag = r => r.st === 'soon' ? pl(r.to, 'day') : r.st === 'today' ? 'today' : r.st === 'sold' ? short(r.top.p) + ' top' : r.st === 'fresh' ? num(r.live.n) + ' live' : r.st === 'quiet' ? 'no sales yet' : '';
  function shelf() {
    const today = R.findIndex(r => r.to > 0); let y = '';
    const mark = '<li class="rl-now" aria-hidden="true"><span>Today</span></li>';
    $('#rlRow').innerHTML = R.map((r, i) => {
      const yr = r.date.slice(0, 4), first = yr !== y; y = yr;
      return (i === today ? mark : '') + '<li class="rl-it' + (r.to > 0 ? ' soon' : '') + '" style="--c:' + r.light + ';--n:' + Math.max(0, i - 8) + '">' + (first ? '<span class="rl-yr" aria-hidden="true">' + yr + '</span>' : '') +
        '<button type="button" class="rl-b" data-id="' + r.id + '" aria-pressed="false" tabindex="-1"><span class="rl-wall"><span class="rl-bx" style="--w:' + boxW(r, 96, 88) + 'px;--ar:' + r.ar.toFixed(4) + '">' + pic(r) + '</span></span>' +
        '<span class="rl-tag"><b>' + md(r.date) + '</b><i></i></span></button></li>';
    }).join('') + (today < 0 ? mark : '');
    const row = $('#rlRow'), L = $('.rl-edge.l'), G = $('.rl-edge.r');
    const edges = () => { L.hidden = row.scrollLeft < 8; G.hidden = row.scrollLeft > row.scrollWidth - row.clientWidth - 8; row.classList.toggle('ml', !L.hidden); row.classList.toggle('mr', !G.hidden); };
    row.addEventListener('scroll', edges, { passive: true }); window.addEventListener('resize', edges); edges();
    [[L, -1], [G, 1]].forEach(([b, d]) => b.addEventListener('click', () => row.scrollBy({ left: d * row.clientWidth * .7, behavior: calm.matches ? 'auto' : 'smooth' })));
    row.addEventListener('click', e => { const b = e.target.closest('.rl-b'); if (b) pick(b.dataset.id); });
    row.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key], b = e.target.closest('.rl-b'); if (!b || e.metaKey || e.ctrlKey || e.altKey || !d && e.key !== 'Home' && e.key !== 'End') return;
      const l = [...row.querySelectorAll('.rl-b')], i = e.key === 'Home' ? 0 : e.key === 'End' ? l.length - 1 : Math.min(l.length - 1, Math.max(0, l.indexOf(b) + d));
      e.preventDefault(); l[i].focus({ preventScroll: true }); pick(l[i].dataset.id);
    });
    row.classList.add('in'); setTimeout(() => row.classList.remove('in'), 1400);
  }
  function tags() {
    R.forEach(r => { const b = btn(r.id), t = tag(r); b.setAttribute('aria-label', r.name + ', ' + mdy(r.date) + (t ? ', ' + t : '')); const i = b.querySelector('.rl-tag i'), h = r.st === 'wait' ? sk('$0,000 top') : r.st === 'off' ? '&nbsp;' : esc(t); if (i.innerHTML !== h) i.innerHTML = h; });
  }

  /* ---------- what each release did next ---------- */
  const SPAN = 500, LATE = 61;                                  /* the list runs to day 500; more than two months is past day 61 */
  let PRE = 0, line = 'All', drawn = '';
  const plainName = r => r.name.replace(/^Disney Lorcana \u2014 /, '').replace(/^20\d\d /, '').replace(/^(Topps(?! NOW)|Kakawow) /, '').replace(/ Star Wars \u2014 The Mandalorian and Grogu$/, ' Mando & Grogu').replace(/^Marvel Metal Universe Spider-Man$/, 'Metal Universe Spider-Man').replace(/ Edition$/, '').replace(/^Phantom Disney 100 Years of Wonder$/, 'Phantom Disney 100');
  /* two in one year under the same name (the 2025 and 2026 Masterwork): the set's own year goes in front */
  const listName = r => { const n = plainName(r); return r.year && R.some(x => x !== r && x.date.slice(0, 4) === r.date.slice(0, 4) && plainName(x) === n) ? r.year + ' ' + n : n; };
  function note() {
    if (D.sales === 'off') return 'The sales didn’t load, so this list shows release days only. Reload the page to try again.';
    if (D.sales === 'wait') return sk('Some of these sets are out and have sales on file. In most of them, the highest sale came more than two months after release day.');
    const sold = R.filter(r => r.st === 'sold' && !isNaN(r.top.day)), late = sold.filter(r => r.top.day > LATE).length, n = sold.length;
    return (n > 1 && late ? word(n) + ' of these sets are out and have sales on file. In <b>' + (late === n ? 'all ' + low(n) : low(late) + ' of the ' + low(n)) + '</b>, the highest sale came more than two months after release day. ' : '') + 'Each dot is one sale, placed by how many days the set had been out.';
  }
  function led() {
    const key = JSON.stringify([line, D, R.map(r => [r.to, r.out, r.st, r.n, r.top && r.top.href, r.live.n, r.live.bids])]);
    if (key === drawn) return; drawn = key;
    PRE = R.some(r => r.dots.some(s => s.day < 0)) ? .13 : .012;
    put('#rlNote', note());
    let y = '';
    put('#rlRows', '<div class="rl-hd" aria-hidden="true"><span></span><span></span><span class="ax">' + (PRE > .1 ? '<span class="b">before</span>' : '') + [0, 1, 2, 3, 4, 5].map(i => '<span class="t' + i + '" style="left:' + ((PRE + (1 - PRE) * i / 5) * 100).toFixed(2) + '%">' + (i === 5 ? '500 days' : i * 100) + '</span>').join('') + '</span><span class="num">Highest on file</span><span class="num">Live</span></div>' +
      R.slice().reverse().filter(r => line === 'All' || r.line === line).map(r => {
        const yr = r.date.slice(0, 4), head = yr !== y ? '<h3 class="rl-yh">' + yr + '</h3>' : ''; y = yr;
        const s = r.top, n = r.to, nm = esc(listName(r)), has = r.dots.length;
        const label = r.st === 'wait' ? 'Looking up its sales' : r.st === 'off' ? 'Sales not loaded' : s ? pl(r.n, 'sale') + ' on file, the highest ' + money(s.p) + (isNaN(s.day) ? '' : s.day < 0 ? ' before release day' : ' on day ' + num(s.day)) : n > 0 ? 'Not out yet' : 'No sales on file yet';
        return head + '<div class="rl-r' + (has ? '' : ' bare') + '" data-id="' + r.id + '"><button type="button" class="rl-th" data-up="' + r.id + '" aria-label="' + esc('Put ' + r.name + ' on the stand') + '"><span style="--w:' + boxW(r, 54, 54) + 'px;--ar:' + r.ar.toFixed(4) + '">' + pic(r) + '</span></button>' +
          '<span class="rl-nm">' + (r.set ? '<a href="/sets/' + esc(r.set) + '">' + nm + '</a>' : '<b>' + nm + '</b>') + '<span>' + esc(r.line === 'Lorcana' ? 'Disney Lorcana' : r.maker.split(' · ')[0]) + ' · ' + md(r.date) + '</span></span>' +
          '<span class="rl-life' + (has ? ' has' : '') + '" role="img" aria-label="' + esc(label) + '"></span>' +
          '<span class="rl-hi">' + (r.st === 'wait' ? sk('$00,000') : s ? '<a href="' + esc(s.href) + '"><b>' + (isNaN(s.day) ? '' : '<small>day ' + num(s.day).replace('-', '\u2212') + '</small>') + money(s.p) + '</b><span>' + esc(s.who.split(' \u2014 ')[0]) + '</span></a>' : '<span class="none">' + (n > 0 ? pl(n, 'day') + ' to go' : r.st === 'off' ? '' : r.live.n ? r.live.n + ' live' : 'none yet') + '</span>') + '</span>' +
          '<span class="rl-lv">' + (r.live.n ? '<b>' + num(r.live.n) + '</b>' + pl(r.live.bids, 'bid') : '') + '</span></div>';
      }).join(''));
    life();
  }
  /* one line per release: how long it has been out, and every sale on it */
  const PT = {};
  function life() {
    const pop = $('#rlPop'); pop.classList.remove('on'); pop.style.left = pop.style.top = '';
    document.querySelectorAll('.rl-life').forEach(el => {
      const r = by[el.closest('.rl-r').dataset.id], W = el.clientWidth, Hh = el.clientHeight, cy = Hh / 2 + 4; if (!W) return;
      const x = d => d < 0 ? W * PRE * (1 - Math.min(-d, 180) / 180) * .92 : W * PRE + W * (1 - PRE) * Math.min(d, SPAN) / SPAN, o = r.out;
      let s = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" aria-hidden="true">';
      for (let i = 0; i <= 5; i++) s += '<line class="grid" x1="' + x(i * 100).toFixed(1) + '" x2="' + x(i * 100).toFixed(1) + '" y1="0" y2="' + Hh + '"' + (i ? ' stroke-dasharray="2 4"' : '') + '/>';
      if (o >= 0) { s += '<line class="run" x1="' + x(0).toFixed(1) + '" x2="' + x(o).toFixed(1) + '" y1="' + cy + '" y2="' + cy + '"/>'; if (o < SPAN) s += '<line class="end" x1="' + x(o).toFixed(1) + '" x2="' + x(o).toFixed(1) + '" y1="' + (cy - 6) + '" y2="' + (cy + 6) + '"/>'; }
      const pts = [], hid = r.dots.filter(d => d.day > SPAN).length;
      r.dots.forEach((d, i) => { if (d.day > SPAN) return; const rad = 2.6 + 8.4 * Math.sqrt(Math.min(1, d.p / 5e4)); let y = cy, k = 0; const px = x(d.day);
        while (pts.some(p => Math.hypot(p.x - px, p.y - y) < (p.r + rad) * .82) && k < 14) { k++; y = cy + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 5; }
        pts.push({ x: px, y: Math.max(rad + 1, Math.min(Hh - rad - 1, y)), r: rad, d, i }); });
      s += pts.slice().reverse().map(p => '<circle class="d' + (p.d.p >= 1000 ? ' k' : '') + '" data-i="' + p.i + '" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + p.r.toFixed(1) + '"/>').join('');
      const t = pts.find(p => p.i === 0);
      if (t && t.d.p >= 1000) {                                 /* the top price goes beside, over or under its dot: wherever it covers the least */
        const tx = short(t.d.p), tw = tx.length * 6.8, up = Math.max(11, t.y - t.r * .2 - 6), end = o < SPAN ? x(o) : -9;
        const hits = ([a, b]) => pts.filter(p => p !== t && p.x + p.r > a - 1 && p.x - p.r < a + tw + 1 && p.y + p.r > b - 9 && p.y - p.r < b + 1).length + (end > a - 2 && end < a + tw + 2 ? .5 : 0);
        const spot = [[t.x + t.r + 6, up], [t.x - t.r - 6 - tw, up], [t.x - tw / 2, t.y - t.r - 5], [t.x - tw / 2, t.y + t.r + 12]].filter(([a, b]) => a >= 0 && a + tw <= W && b >= 10 && b <= Hh - 1).sort((a, b) => hits(a) - hits(b))[0];
        if (spot) s += '<text class="tp" x="' + spot[0].toFixed(1) + '" y="' + spot[1].toFixed(1) + '">' + tx + '</text>';
      }
      if (hid) s += '<text class="msg" x="' + (W - 2) + '" y="' + (Hh - 4) + '" text-anchor="end">' + hid + ' later &rarr;</text>';
      if (!r.dots.length && (r.st === 'fresh' || r.st === 'quiet')) s += '<text class="msg" x="' + (x(Math.min(o, SPAN)) > W * .6 ? x(0) + 10 : x(o) + 12).toFixed(1) + '" y="' + (cy - 9) + '">' + (r.live.n ? pl(r.live.n, 'lot') + ' live, nothing sold on file yet' : 'nothing sold on file yet') + '</text>';
      if (r.st === 'soon' || r.st === 'today') s += '<text class="msg go" x="' + (x(0) + 12).toFixed(1) + '" y="' + (cy + 4) + '">' + (r.to ? pl(r.to, 'day') + ' to go' : 'out today') + '</text>';
      el.innerHTML = s + '</svg>'; PT[r.id] = pts;
    });
  }
  function near(e) {
    const el = e.target.closest('.rl-life.has'); if (!el) return null;
    const r = by[el.closest('.rl-r').dataset.id], b = el.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; let best = null, bd = 22;
    (PT[r.id] || []).forEach(p => { const d = Math.hypot(p.x - mx, p.y - my) - p.r; if (d < bd) { bd = d; best = p; } });
    return best && { el, p: best };
  }
  function chips() { $('#rlChips').innerHTML = ['All'].concat(LINES).map(l => '<button type="button" class="chip" data-l="' + esc(l) + '" aria-pressed="' + (l === line) + '">' + esc(l) + '</button>').join(''); }
  function ledEvents() {
    const box = $('#rlTbl'), pop = $('#rlPop'); let on = null;
    const off = () => { pop.classList.remove('on'); if (on) on.classList.remove('on'); on = null; };
    box.addEventListener('pointermove', e => {
      const n = e.pointerType === 'touch' ? null : near(e); if (!n) return off();
      const c = n.el.querySelector('[data-i="' + n.p.i + '"]'); if (c === on) return; off(); on = c; c.classList.add('on');
      const d = n.p.d, B = box.getBoundingClientRect(), b = n.el.getBoundingClientRect(), W = 272;
      pop.innerHTML = photo(d) + '<span><b>' + money(d.p) + '</b><em>' + esc(d.who) + '</em><span>' + esc(d.t) + '</span><small>' + (d.day < 0 ? pl(-d.day, 'day') + ' before' : 'day ' + num(d.day)) + ' · ' + date(d.dt) + '</small></span>';
      const x = b.left - B.left + n.p.x, y = b.top - B.top + n.p.y;
      pop.style.left = Math.max(6, Math.min(B.width - W - 6, x - W / 2)) + 'px';
      const h = pop.offsetHeight; pop.style.top = (y - h - 18 > -30 ? y - h - 18 : y + 20) + 'px';
      pop.classList.add('on');
    });
    box.addEventListener('pointerleave', off);
    box.addEventListener('click', e => {
      const up = e.target.closest('[data-up]'); if (up) { $('#rl').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' }); btn(up.dataset.up).focus({ preventScroll: true }); return pick(up.dataset.up); }
      const n = near(e); if (n) { off(); location.hash = n.p.d.href; }
    });
    $('#rlChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; line = b.dataset.l; chips(); led(); $('#rlChips [data-l="' + line + '"]').focus({ preventScroll: true }); });
  }

  /* a one-day event for the reader's own calendar app */
  function ics(r) {
    const d = r.date.replace(/-/g, ''), e = new Date(at(r.date) + DAY).toISOString().slice(0, 10).replace(/-/g, ''), txt = s => s.replace(/[\\;,]/g, '\\$&');
    const t = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pop Card Index//Release calendar//EN', 'BEGIN:VEVENT', 'UID:' + r.id + '@popcardindex.com', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + e, 'SUMMARY:' + txt(r.name + ' comes out'), 'URL:https://www.popcardindex.com/' + (r.set ? 'sets/' + r.set : '#releases'), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/calendar' })); a.download = r.id + '.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
  }

  /* the room is as tall as its longest release, so it doesn't jump from one box to the next */
  function level() {
    const top = $('.rl-top'); top.style.minHeight = '';
    if (getComputedStyle(top).display === 'contents') return;   /* a phone stacks it all: nothing to line up */
    const c = top.cloneNode(true), least = parseFloat(getComputedStyle(top).minHeight) || 0; let h = 0;
    c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); c.classList.add('rl-size'); $('#rl').append(c);
    R.forEach(r => { c.querySelector('.rl-in').innerHTML = say(r); c.querySelector('.rl-side').innerHTML = side(r); h = Math.max(h, c.offsetHeight); });
    c.remove(); top.style.minHeight = Math.max(h, least) + 'px';
  }

  let wide = 0, timer = 0;
  const again = () => { if (!cur || !$('#rl').clientWidth) return; level(); stand(cur); life(); show(cur.id, 'auto'); };
  function start() {
    shelf(); tags(); level(); pick(next().id, true); chips(); ledEvents(); $('#rlLed').hidden = false; $('#rl').classList.add('on'); led();
    $('#rlSay').addEventListener('click', e => { const b = e.target.closest('[data-ics]'); if (b) ics(by[b.dataset.ics]); });
    /* the number and the box drift a little apart as the pointer moves, which gives the room its depth */
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) $('.rl-top').addEventListener('pointermove', e => { if (calm.matches) return; const el = $('#rlStand'), b = el.getBoundingClientRect(), k = Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / b.width)); el.style.setProperty('--nx', (k * 13).toFixed(1) + 'px'); el.style.setProperty('--bx', (k * -9).toFixed(1) + 'px'); });
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { onStand = ''; again(); });
    wide = $('#rl').clientWidth;
    new ResizeObserver(() => { const n = $('#rl').clientWidth; if (!n || Math.abs(n - wide) < 2) return; wide = n; clearTimeout(timer); timer = setTimeout(again, 80); }).observe($('#rl'));
  }
  /* called each time the page is opened, and when the sales or the live lots arrive or change */
  function update() {
    if (!$('#rl').clientWidth) return;
    read();
    if (!cur) return start();
    $('#rlSide').classList.remove('rl-in-up');
    tags(); level(); words(cur); stand(cur); led();
  }
  return { update };
};
