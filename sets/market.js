/* Pop Card Index — what each set's cards sell for, on /sets and the set checklist pages
   (ported from F1 Card Index). One file, two jobs:
     - Node (tools/build_sets.js via tools/set-market.js): the templates the build renders into
       the HTML, so numbers and top sales are on the page before any script runs.
     - Browser: refreshes those numbers live from pop_sales (Supabase), merged with the hand-entered
       record sales baked into the page (<script id="setx">) the way the homepage merges them; plus
       the /sets filters, sorting and release countdown.

   A sale belongs to a set when its title gives the set's year and names the product, and it sold no
   earlier than a month before the release: each set's "match" (tools/data/set-match.json, plus "by" and
   "from", the maker and the release date, which tools/build_sets.js adds) — {year (or a list of them):
   the title starts with it, or has it right before the maker's name ("Rosario Dawson ... 2025 Topps"),
   all: words it must have, any: at least one of these, none: words that mark a sister product (Sapphire
   Edition, Chrome Black, Mint…), from}.
   inSet() is that rule here. restFilter() asks Supabase (PostgREST) for the same words, and inSet()
   then checks each row, so the page counts exactly the rows the build counted. The homepage's release
   calendar (releases.js) counts sales and live lots with inSet() too. Sale cards link to the homepage's sale pages (/#sale/<character>-<id>). */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const day = d => String(d || '').slice(0, 10);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = d => { const m = day(d).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : (/^\d{4}$/.test(day(d)) ? day(d) : ''); };
  const money = n => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const moneyShort = n => n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? '$' + Math.round(n / 1e3) + 'K' : money(n);
  const num = n => Math.round(Number(n) || 0).toLocaleString('en-US');
  const SRC = { goldin: 'Goldin', ebay: 'eBay', fanatics: 'Fanatics', 'fanatics collect': 'Fanatics', heritage: 'Heritage', 'heritage auctions': 'Heritage', pwcc: 'PWCC', 'card ladder': 'Card Ladder' };
  const srcName = s => { const k = String(s || '').split('·')[0].trim(); return SRC[k.toLowerCase()] || k; };
  const tc = c => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#8a968f';
  const baseName = n => String(n || '').split(/\s+[\u2014\u2013]\s+/)[0].trim();
  const GRADE = /\b(PSA|BGS|SGC|CGC|TAG|HGA|CSG)\b[^0-9]{0,14}?(\d{1,2}(?:\.5)?)\b/i;
  /* the homepage's okImg: a few image links are cut short and serve an error picture */
  const okImg = u => /^https?:\/\/[^\/]+\/[^?#]{4,}/.test(String(u || '')) ? u : '';

  /* ---------- the set rule ---------- */
  const SLAB = /\b(PSA|BGS|BAS|BECKETT|SGC|CGC|CSG|HGA|MBA|TAG)\b/i;
  function inSet(title, m, date, who) {                    /* who = the sale's character */
    if (!m) return false;
    if (m.from && !(day(date) >= m.from)) return false;     /* "2026 Masterwork" sold in July 2026 is last year's set */
    if (m.graded && day(date) < m.graded && SLAB.test(title)) return false;   /* and so is one already graded weeks after release */
    const t = String(title || '').toLowerCase().replace(/[\u2018\u2019]/g, "'");
    if (m.year && ![].concat(m.year).some(y => t.startsWith(y + ' ') || m.by && t.includes(' ' + y + ' ' + m.by + ' '))) return false;
    if (m.any && !m.any.some(w => t.includes(w))) return false;
    return (m.all || []).every(w => t.includes(w)) && !(m.none || []).some(w => t.includes(w)) && (!m.twin || ofTwo(t, m, date, who));
  }
  /* "2026 Topps Chrome Marvel" is both the Comics set (July) and the Studios set (December), and many listings say no more than
     that; "2026 Star Wars Masterwork" is the set of that year and, to many, the 2025 one that came out that June. In this order:
     the set the listing names; the older set, if it sold before the newer one was due (or already graded, in the newer one's first
     weeks); the set where this character has that card number (nos: tools/build_sets.js); the set whose own words it uses. With
     nothing to go on it counts for neither. */
  function ofTwo(t, m, date, who) {
    const b = m.twin, has = l => (l || []).some(w => t.includes(w));
    if (has(m.named) !== has(b.named)) return has(m.named);
    if (m.from < b.from && (day(date) < b.from || b.graded && day(date) < b.graded && SLAB.test(t))) return true;
    const nos = cardNos(t), on = x => { const l = ' ' + ((x.nos || {})[who] || '') + ' '; return nos.some(n => l.includes(' ' + n + ' ')); };
    if (on(m) !== on(b)) return on(m);
    return has(m.words) && !has(b.words);
  }
  /* the card numbers in a listing: "#028", "#FF-37", "AA-KGR"; not a copy number ("#08/10") */
  const noKey = n => String(n).toLowerCase().replace(/(^|-)0+(?=\d)/g, '$1');
  const cardNos = t => (t.match(/#\s?[a-z0-9]+(?:-[a-z0-9]+)*(?![a-z0-9-]*\/)|\b[a-z]{1,5}\d{0,2}[a-z]?-[a-z0-9]{1,4}\b/g) || []).map(n => noKey(n.replace(/^#\s?/, '')));
  function restFilter(m) {
    const f = [], like = l => l.length > 1 ? 'or=(' + l.map(w => 'title.ilike.' + encodeURIComponent(w)).join(',') + ')' : 'title=ilike.' + encodeURIComponent(l[0]);
    if (m.from) f.push('sale_date=gte.' + encodeURIComponent(m.from));
    if (m.year) f.push(like([].concat(m.year).flatMap(y => m.by ? [y + ' *', '* ' + y + ' ' + m.by + ' *'] : [y + ' *'])));
    if (m.any) f.push(like(m.any.map(w => '*' + w + '*')));
    (m.all || []).forEach(w => f.push('title=ilike.' + encodeURIComponent('*' + w + '*')));
    (m.none || []).forEach(w => f.push('title=not.ilike.' + encodeURIComponent('*' + w + '*')));
    return f.join('&');
  }
  const SELECT = 'driver_id,title,price_usd,sale_date,image_url,url,source';
  const normT = t => String(t || '').replace(/\s+/g, ' ').trim();
  /* a pop_sales row in the shape the templates use; k = the homepage's sale-page key when there's no link */
  const fromRow = r => {
    const s = { d: r.driver_id, t: r.title || '', p: Math.round(Number(r.price_usd) || 0), dt: r.sale_date || '', img: okImg(r.image_url), u: r.url || '', src: r.source || '' };
    if (!s.u) s.k = normT(s.t) + '|' + s.p + '|' + s.dt;
    return s;
  };

  /* the homepage's "same sale" test (sameSale in index.html), kept the same here. A sale's own link tells it apart: two
     copies of a card can go for the same price on the same day. A record entered by hand often has no link, is dated a day
     early or carries only a year, so those are matched by price and day, unless the year, print run, card number or copy
     number says they are different cards. */
  const linkKey = u => String(u || '').split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase();
  const dateKey = d => { d = String(d || ''); return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : /^\d{4}$/.test(d) ? d + '-00-00' : '0000'; };
  const daysApart = (a, b) => /^\d{4}$/.test(a) || /^\d{4}$/.test(b) ? (String(a).slice(0, 4) === String(b).slice(0, 4) ? 0 : 366)
    : Math.abs(Date.parse(dateKey(a)) - Date.parse(dateKey(b))) / 864e5;   /* a bare year fits any day in it; NaN without a date */
  function marks(title) {                      /* what a title says about which card it is: cardSpec in index.html */
    const t = normT(title), head = t.split(/\s+-\s+(?=(?:PSA|BGS|SGC|CGC|TAG|HGA|CSG|Topps Encased|Pop\b))/i)[0].trim();
    const n = head.match(/\(#?(\d{1,4})\s*\/\s*(\d{1,4})\)/) || head.match(/(?:^|\s)#?(\d{1,4})\/(\d{1,4})(?=\s|$|\))/);
    return {
      year: (t.match(/^(?:19|20)\d{2}\b/) || [''])[0],
      num: ((head.match(/#([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)(?![\/\d])/) || ['', ''])[1]).toUpperCase(),
      run: n ? +n[2] : 0,
      copy: n ? +n[1] + '/' + +n[2] : ''
    };
  }
  function sameSale(a, b) {
    if (a.d !== b.d) return false;
    const x = linkKey(a.u), y = linkKey(b.u), equal = Math.round(a.p) === Math.round(b.p), days = daysApart(a.dt, b.dt);
    if (x && x === y) return equal || !(days > 7);     /* at another price on another day, the link was copied from the other sale */
    if (!equal || x && y && !(Math.min(x.length, y.length) > 40 && (x.startsWith(y) || y.startsWith(x)))) return false;   /* a link cut short is still that link */
    const A = marks(a.t), B = marks(b.t), no = (p, q) => p && q && p !== q;
    if (no(A.year, B.year) || no(A.run, B.run) || no(A.copy, B.copy) || A.num && B.num && !A.num.startsWith(B.num) && !B.num.startsWith(A.num)) return false;   /* older titles stop mid-word, so "#1" can be the start of "#11" */
    if (isNaN(days)) return normT(a.t).toLowerCase() === normT(b.t).toLowerCase();
    return days <= (A.copy && B.copy ? 7 : 2);
  }
  /* one entry per sale, the higher price kept (a record without a link or photo borrows its twin's),
     highest first */
  function mergeTop(lists, n) {
    const out = [];
    for (const list of lists) for (const s0 of list || []) {
      if (!s0 || !(Number(s0.p) > 0)) continue;
      const s = Object.assign({}, s0);
      const i = out.findIndex(e => sameSale(e, s));
      if (i < 0) { out.push(s); continue; }
      const e = out[i], keep = Number(s.p) > Number(e.p) ? s : e, other = keep === s ? e : s;
      if (!keep.u && other.u) keep.u = other.u;
      if (!keep.img && other.img) keep.img = other.img;
      out[i] = keep;
    }
    out.sort((a, b) => b.p - a.p || String(b.dt || '').localeCompare(String(a.dt || '')));
    return n ? out.slice(0, n) : out;
  }
  /* a set's numbers from its sales (merged, highest first) */
  function stats(rows, now) {
    const t90 = (now || Date.now()) - 90 * 864e5;
    let volume = 0, n90 = 0, v90 = 0, last = '';
    rows.forEach(s => {
      volume += s.p;
      const t = Date.parse(day(s.dt) + 'T00:00:00Z');
      if (!isNaN(t) && t >= t90) { n90++; v90 += s.p; }
      if (day(s.dt) > last) last = day(s.dt);
    });
    const latest = rows.slice().sort((a, b) => String(b.dt || '').localeCompare(String(a.dt || '')) || b.p - a.p).slice(0, 6);
    return { sales: rows.length, volume, sales_90d: n90, volume_90d: v90, last_sale: last || null, top: rows.slice(0, 8), latest };
  }
  function hash36(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
  const saleHref = s => '/#sale/' + s.d + '-' + hash36(s.u || s.k || (normT(s.t) + '|' + Math.round(s.p) + '|' + (s.dt || '')));

  const BRANDS = ['topps', 'upper', 'deck', 'skybox', 'fleer', 'kakawow', 'ravensburger'];   /* maker names a listing leads with */
  /* "2025 Topps Chrome Disney Superfractor Minnie Mouse 1/1 #28 PSA 10 GEM MINT" → "Superfractor 1/1 #28"
     (the set, the character and the grade are on the card already) */
  function shortTitle(t, name, setName) {
    let h = normT(t).split(/\s+[-–—]\s+(?=(?:PSA|BGS|SGC|CGC|TAG|HGA|CSG|Topps Encased|Pop\b))/i)[0];
    h = h.replace(/\s+(?:PSA|BGS|SGC|CGC|TAG|HGA|CSG)\b.*$/i, '').replace(/^(?:19|20)\d{2}(?:-\d{2})?\s+/, '');
    if (setName) {
      const sn = String(setName).toLowerCase().replace(/^(?:19|20)\d{2}\s+/, '');
      const words = new Set(sn.split(/[\s\u2014\u2013-]+/).concat(sn.split(/\s+/)).filter(Boolean).concat(BRANDS));   /* "spider-man" whole and in parts */
      const parts = h.split(' ');
      while (parts.length > 1 && words.has(parts[0].toLowerCase())) parts.shift();
      let end = parts.length; while (end > 1 && words.has(parts[end - 1].toLowerCase())) end--;   /* "... Auto Relic 3/5 2025 Topps Star Wars Masterwork" */
      if (end > 1 && /^(?:19|20)\d{2}$/.test(parts[end - 1]) && parts.length - end > 1) parts.length = end - 1;
      h = parts.join(' ');
    }
    if (name) for (const n of [name, baseName(name)]) if (n) h = h.replace(new RegExp('\\s*(?<![A-Za-z0-9]|(?:&|\\band|[A-Za-z]\\s?\\/)\\s*)' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9]|\\s*(?:&|and\\b|\\/\\s*[A-Za-z]))', 'gi'), '');   /* "Luke Skywalker & Emperor Palpatine" stays whole */
    h = h.replace(/\s{2,}/g, ' ').replace(/^[\s·,–—-]+|[\s·,–—-]+$/g, '').trim();
    if (/^#\S+$/.test(h)) h = 'Base ' + h;
    return h || normT(t);
  }
  const grade = t => { const m = String(t || '').match(GRADE); return m ? m[1].toUpperCase() + ' ' + m[2] : ''; };

  /* ---------- templates (build + browser) ---------- */
  const who = (chars, id) => chars[id] || { name: id ? id.charAt(0).toUpperCase() + id.slice(1) : '', color: '', abbr: '' };
  function saleCard(s, chars, set) {
    const d = who(chars, s.d);
    const meta = [srcName(s.src), grade(s.t), fmtDate(s.dt)].filter(Boolean).join(' · ');
    return `<a class="smk-c card" href="${esc(saleHref(s))}" style="--tc:${tc(d.color)}"><span class="media">${s.img
      ? `<img src="${esc(s.img)}" alt="" loading="lazy" decoding="async">` : `<span class="tile">${esc(d.abbr || '')}</span>`}</span>` +
      `<span class="b"><span class="p">${money(s.p)}</span><span class="w">${esc(baseName(d.name))}</span><span class="t">${esc(shortTitle(s.t, d.name, set && set.name))}</span>` +
      `<span class="m">${esc(meta)}</span></span></a>`;
  }
  function saleRow(s, chars, set) {
    const d = who(chars, s.d);
    return `<li><a href="${esc(saleHref(s))}" style="--tc:${tc(d.color)}"><span class="smk-p">${money(s.p)}</span>` +
      `<span class="who"><b>${esc(baseName(d.name))}</b><span>${esc(shortTitle(s.t, d.name, set && set.name))}</span></span>` +
      `<span class="smk-d">${esc([srcName(s.src), fmtDate(s.dt)].filter(Boolean).join(' · '))}</span></a></li>`;
  }
  /* set page: "The market" tab */
  function marketBody(m, set, chars) {
    if (!m || !m.sales) {
      return `<p class="smk-none">${set.upcoming
        ? `Out ${esc(set.released)} — the first sales from this set will show up here as they’re logged.`
        : 'No verified sales from this set on the Index yet — they’ll show up here as they’re logged.'}</p>`;
    }
    const top = m.top[0], td = top ? who(chars, top.d) : null;
    const k = (l, v, s) => `<div class="card kpi"><p class="label">${l}</p><p class="kpi-v">${v}</p><p class="kpi-s">${s}</p></div>`;
    return `<div class="kpis smk-k">` +
      k('Tracked sales', moneyShort(m.volume), num(m.sales) + ' verified sale' + (m.sales === 1 ? '' : 's')) +
      k('Last 90 days', num(m.sales_90d), m.sales_90d ? moneyShort(m.volume_90d) + ' changed hands' : 'no sales logged') +
      k('Top sale', top ? money(top.p) : '—', top ? `<b>${esc(baseName(td.name))}</b> · ${esc(fmtDate(top.dt))}` : '') +
      k('Latest sale', m.last_sale ? esc(fmtDate(m.last_sale).replace(/, \d{4}$/, '')) : '—', m.last_sale ? esc(fmtDate(m.last_sale).slice(-4)) + ' · updated as sales are logged' : '') +
      `</div>` +
      (m.top.length ? `<h3 class="smk-h">Top sales <span>${m.top.length === 1 ? 'the record' : 'the ' + m.top.length + ' biggest'}</span></h3><div class="smk-g">${m.top.map(s => saleCard(s, chars, set)).join('')}</div>` : '') +
      (m.latest.length ? `<h3 class="smk-h">Latest sales <span>most recent first</span></h3><ol class="smk-l card">${m.latest.map(s => saleRow(s, chars, set)).join('')}</ol>` : '');
  }
  /* /sets card: the market lines */
  function cardMarket(m, set, chars) {
    if (!m || !m.sales) return `<p class="sx-none">${set.upcoming ? 'Sales start at release' : 'No verified sales yet'}</p>`;
    const top = m.top[0], d = top ? who(chars, top.d) : null;
    return `<dl class="sx-kv"><div><dt>Tracked</dt><dd>${moneyShort(m.volume)}</dd></div><div><dt>Sales</dt><dd>${num(m.sales)}</dd></div>` +
      `<div><dt>Top sale</dt><dd>${top ? moneyShort(top.p) : '—'}</dd></div></dl>` +
      (top ? `<a class="sx-top" href="${esc(saleHref(top))}"><span>Record:</span> <b>${esc(baseName(d.name))}</b> · ${esc(shortTitle(top.t, d.name, set.name))}</a>` : '');
  }
  function cardArt(m) {
    const top = m && m.top.find(s => s.img);
    return top ? `<img src="${esc(top.img)}" alt="" loading="lazy" decoding="async">` : '';
  }
  /* /sets: most traded sets, ranked */
  function leaders(rows, sets) {
    return rows.slice(0, 5).map((r, i) => `<li><a href="/sets/${esc(r.slug)}"><span class="rank${i < 3 ? ' pod p' + (i + 1) : ''}">${i + 1}</span>` +
      `<span class="who"><b>${esc(sets[r.slug].short)}</b><span>${num(r.m.sales)} sales · top ${r.m.top[0] ? moneyShort(r.m.top[0].p) : '—'}</span></span>` +
      `<span class="price">${moneyShort(r.m.volume)}</span></a></li>`).join('');
  }
  /* set page: the photo gallery (the set's top sales with photos) and the header's market line */
  const bigImg = u => /i\.ebayimg\.com\/.*\/s-l\d+\./.test(u) ? u.replace(/s-l\d+\./, 's-l1600.') : u;
  const boxArt = (box, alt) => box ? `<span class="box" style="--size:${box.size || '82%'};--ox:${box.ox || '50%'};--oy:${box.oy || '50%'}` +
    `${box.shape ? ';--shape:' + box.shape : ''}"><img src="${esc(box.img)}" alt="${esc(alt || '')}" decoding="async"></span>` : '';
  function gallery(m, set, chars) {
    const pics = m ? m.top.filter(s => s.img).slice(0, set.box ? 3 : 4) : [];
    const note = set.upcoming ? 'Out ' + esc(set.released) + '. Photos of the biggest sales will show here once they’re logged.' : 'Photos of the biggest sales will show here once they’re logged.';
    const item = (s, i, chip) => {
      const d = who(chars, s.d), short = shortTitle(s.t, d.name, set.name), meta = [srcName(s.src), grade(s.t), fmtDate(s.dt)].filter(Boolean).join(' · ');
      return `<button type="button" class="${i || chip ? 'sp-gal-th' : 'sp-gal-main'}" data-i="${i}" data-img="${esc(bigImg(s.img))}" data-href="${esc(saleHref(s))}" ` +
        `data-p="${money(s.p)}" data-cap="${esc(baseName(d.name) + ' · ' + short)}" data-m="${esc(meta)}" aria-label="${esc('Enlarge photo: ' + baseName(d.name) + ', ' + short + ', sold for ' + money(s.p))}">` +
        `<img src="${esc(s.img)}" alt=""${i ? ' loading="lazy"' : ''} decoding="async">${chip ? `<span class="sp-gal-pr">${moneyShort(s.p)}</span>` : ''}</button>`;
    };
    if (set.box) {
      const stage = `<div class="sp-gal-stage">${boxArt(set.box, set.name + ' box')}<span class="sp-gal-credit">Box: ${esc(set.maker || 'Topps')}</span></div>`;
      if (!pics.length) return stage + `<p class="sp-gal-cap">${note}</p>`;
      const all = pics.every((s, i) => s === m.top[i]);   // the record is the top sale itself, photo or not
      return stage + `<p class="sp-gal-cap"><span class="sp-gal-n">Top sales${all ? '' : ' with photos'}</span><span class="sp-gal-rec">record <b>${money(m.top[0].p)}</b></span></p>` +
        `<div class="sp-gal-ths">${pics.map((s, i) => item(s, i, true)).join('')}</div>`;
    }
    if (!pics.length) {
      return `<div class="sp-gal-empty"><span class="sp-gal-yr" aria-hidden="true">${esc(set.year)}</span><span class="sp-gal-ln">${esc(set.line)}</span></div>` +
        `<p class="sp-gal-cap">${note}</p>`;
    }
    const top = pics[0], td = who(chars, top.d);
    return item(top, 0) +
      `<p class="sp-gal-cap"><b>${money(top.p)}</b>${pics.length > 1 ? '<span class="sp-gal-n">Top ' + pics.length + ' sales</span>' : ''}<span class="sp-gal-t">${esc(baseName(td.name))} · ${esc(shortTitle(top.t, td.name, set.name))}</span></p>` +
      (pics.length > 1 ? `<div class="sp-gal-ths">${pics.slice(1).map((s, i) => item(s, i + 1)).join('')}</div>` : '');
  }
  /* a character checklist page's photo rail: its biggest sales with photos, or its badge until one is logged */
  function charGallery(top, w) {
    const pics = (top || []).filter(s => s.img).slice(0, 4);
    if (pics.length) return gallery({ top: pics }, { box: null, name: '' }, { [pics[0].d]: w });
    return `<div class="sp-gal-empty"><span class="sp-gal-yr" aria-hidden="true">${esc(w.abbr || '')}</span><span class="sp-gal-ln">${esc(w.name || '')}</span></div>` +
      `<p class="sp-gal-cap">Photos of ${esc(w.name)}’s biggest sales will show here once they’re logged.</p>`;
  }
  /* its Top values list: each sale links to the sale's own page on the Index */
  function topValues(top, w) {
    return (top || []).slice(0, 10).map((s, i) => {
      const g = s.g && !/^raw$/i.test(s.g) ? s.g : grade(s.t), meta = [g, fmtDate(s.dt), srcName(s.src)].filter(Boolean).join(' · ');
      return `<a class="tv" href="${esc(saleHref(s))}"><span class="rk">${i + 1}</span>` +
        (s.img ? `<img class="th" src="${esc(s.img)}" alt="" loading="lazy" decoding="async">` : '<span class="th" aria-hidden="true"></span>') +
        `<span class="t"><b>${esc(s.t)}</b><span>${esc(meta)}</span></span><span class="pz">${money(s.p)}</span></a>`;
    }).join('');
  }
  function headStrip(m) {
    if (!m || !m.sales) return '';
    const top = m.top[0];
    return `<span class="label">Market</span> <b>${moneyShort(m.volume)}</b> across ${num(m.sales)} verified sale${m.sales === 1 ? '' : 's'}` +
      (top ? ` · record <b>${money(top.p)}</b>` : '') + ` <a href="#panel-market" data-go="market">See the market &rarr;</a>`;
  }
  const T = { esc, inSet, noKey, restFilter, SELECT, fromRow, sameSale, mergeTop, stats, saleHref, hash36, shortTitle, money, moneyShort, num, fmtDate, srcName, tc, okImg,
    saleCard, saleRow, marketBody, cardMarket, cardArt, leaders, gallery, headStrip, boxArt , charGallery, topValues};
  if (typeof module === 'object' && module.exports) { module.exports = T; return; }
  window.POPCI_T = T;                                  /* the character checklist pages draw their photos and top values with these */

  /* ================= browser ================= */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const baked = (() => { try { return JSON.parse(($('#setx') || {}).textContent || '{}'); } catch (e) { return {}; } })();
  const D = () => window.POPCI_DATA || {};
  const charMap = () => { const o = {}; (D().drivers || []).forEach(d => { o[d.id] = d; }); return o; };

  /* release countdowns: <div class="sx-cd" data-cd="2026-12-23"> */
  function countdowns() {
    const els = $$('[data-cd]');
    if (!els.length) return;
    const tick = () => {
      const now = Date.now();
      els.forEach(el => {
        const t = Date.parse(el.getAttribute('data-cd') + 'T00:00:00'), left = t - now;
        const dd = Math.floor(left / 864e5), hh = Math.floor(left % 864e5 / 36e5), mm = Math.floor(left % 36e5 / 6e4);
        if (el.classList.contains('sx-cd')) {
          el.innerHTML = left <= 0 ? '<div><b>Out</b><span>now</span></div>'
            : [[dd, dd === 1 ? 'day' : 'days'], [hh, 'hrs'], [mm, 'min']].map(([v, l]) => `<div><b>${String(v).padStart(2, '0')}</b><span>${l}</span></div>`).join('');
        } else el.textContent = left <= 0 ? 'out now' : dd >= 1 ? 'in ' + dd + (dd === 1 ? ' day' : ' days') : 'tomorrow';
      });
    };
    tick(); setInterval(tick, 30e3);
  }

  /* /sets: year + franchise filters and sort */
  function filters() {
    const grid = $('#sxGrid');
    if (!grid) return;
    const state = { year: 'all', line: 'all', sort: 'new' };
    const cards = $$('.sx', grid), count = $('#sxCount');
    const apply = () => {
      let shown = 0;
      cards.forEach(c => {
        const ok = (state.year === 'all' || c.dataset.year === state.year) && (state.line === 'all' || c.dataset.line === state.line);
        c.hidden = !ok; if (ok) shown++;
      });
      const key = { new: c => +c.dataset.order, vol: c => -(+c.dataset.vol || 0), top: c => -(+c.dataset.top || 0), hot: c => -(+c.dataset.n90 || 0) }[state.sort];
      cards.slice().sort((a, b) => key(a) - key(b) || (+a.dataset.order - +b.dataset.order)).forEach(c => grid.appendChild(c));
      if (count) count.textContent = shown + (shown === 1 ? ' set' : ' sets');
      $('#sxEmpty').hidden = shown > 0;
    };
    $$('[data-fy]').forEach(b => b.addEventListener('click', () => { state.year = b.dataset.fy; $$('[data-fy]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); apply(); }));
    $$('[data-fl]').forEach(b => b.addEventListener('click', () => { state.line = b.dataset.fl; $$('[data-fl]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); apply(); }));
    const sel = $('#sxSort');
    if (sel) sel.addEventListener('change', () => { state.sort = sel.value; apply(); });
    const reset = $('#sxReset');
    if (reset) reset.addEventListener('click', () => { $$('[data-fy="all"],[data-fl="all"]').forEach(b => b.click()); });
  }

  /* live numbers: the set's pop_sales rows + the baked hand-entered records */
  async function liveRows(match, chars) {
    const d = D();
    const r = await fetch(d.supabaseUrl + '/rest/v1/pop_sales?status=eq.approved&driver_id=not.is.null&price_usd=gt.0&' + restFilter(match) +
      '&select=' + SELECT + '&order=price_usd.desc&limit=2000', { headers: { apikey: d.supabaseAnonKey, Authorization: 'Bearer ' + d.supabaseAnonKey } });
    if (!r.ok) throw new Error('pop_sales ' + r.status);
    const rows = await r.json();
    return (Array.isArray(rows) ? rows : []).filter(x => chars[x.driver_id] && inSet(x.title, match, x.sale_date, x.driver_id)).map(fromRow);
  }
  async function refresh() {
    const d = D();
    if (!d.supabaseUrl || !window.fetch) return;
    const meta = baked.sets || {}, chars = charMap();
    const one = document.body.getAttribute('data-set');
    const slugs = one ? [one] : Object.keys(meta);
    let got;
    try {
      got = await Promise.all(slugs.map(sl => meta[sl] && meta[sl].match ? liveRows(meta[sl].match, chars) : Promise.resolve([])));
    } catch (e) { return; }
    const all = slugs.map((slug, i) => ({ slug, m: stats(mergeTop([(baked.x || {})[slug] || [], got[i]])) }));
    if (one) {
      const m = all[0].m, set = meta[one];
      if (!set) return;
      const box = $('#smkBody'); if (box) box.innerHTML = marketBody(m, set, chars);
      const gal = $('#spGal'); if (gal) gal.innerHTML = gallery(m, set, chars);
      const strip = $('#spMkt'); if (strip) { const h = headStrip(m); strip.innerHTML = h; strip.hidden = !h; }
      return;
    }
    all.forEach(({ slug, m }) => {
      const c = $('.sx[data-set="' + slug + '"]');
      if (!c) return;
      c.dataset.vol = Math.round(m.volume); c.dataset.top = m.top[0] ? Math.round(m.top[0].p) : 0; c.dataset.n90 = m.sales_90d;
      const mk = $('[data-m]', c); if (mk) mk.innerHTML = cardMarket(m, meta[slug], chars);
      if ($('[data-art] .box', c)) return;                   /* a box stays; the photo is for sets without one */
      const art = $('[data-art] img', c), html = cardArt(m);
      if (html && !art) $('[data-art]', c).insertAdjacentHTML('beforeend', html);
      else if (html && art && m.top.find(s => s.img).img !== art.getAttribute('src')) art.outerHTML = html;
    });
    const ranked = all.filter(r => r.m.sales).sort((a, b) => b.m.volume - a.m.volume);
    const lb = $('#sxLb'); if (lb) lb.innerHTML = leaders(ranked, meta);
    const tot = ranked.reduce((a, r) => ({ v: a.v + r.m.volume, n: a.n + r.m.sales }), { v: 0, n: 0 });
    const best = mergeTop(ranked.map(r => r.m.top.slice(0, 1)), 1)[0];
    const set = (k, h) => { const el = $('[data-k="' + k + '"]'); if (el) el.innerHTML = h; };
    set('vol', moneyShort(tot.v)); set('n', num(tot.n) + ' verified sales');
    if (ranked[0]) { set('topset', esc(meta[ranked[0].slug].short)); set('topsetv', moneyShort(ranked[0].m.volume) + ' · ' + num(ranked[0].m.sales) + ' sales'); }
    if (best) {
      const bs = ranked.find(r => r.m.top[0] && sameSale(r.m.top[0], best));
      set('best', money(best.p));
      set('bestv', `<a href="${esc(saleHref(best))}"><b>${esc(baseName(who(chars, best.d).name))}</b> · ${esc(bs ? meta[bs.slug].short : '')}</a>`);
    }
    const st = $('#sxLive'); if (st) { st.setAttribute('data-state', 'live'); st.lastChild.textContent = 'Live data'; }
  }

  const go = () => {
    if (!document.getElementById('sxGrid') && !document.body.hasAttribute('data-set')) return;   /* not /sets or a set page */
    countdowns(); filters(); refresh();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
