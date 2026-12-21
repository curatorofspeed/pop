// =============================================================================
//  api/_issue.js  —  The Weekly Index (Pop Card Index): build one issue, render it as email or web page
// -----------------------------------------------------------------------------
//  Used by api/newsletter.js: the web page at /newsletter, and the JSON the Friday job on the F1 Card
//  Index project (api/pop-daily.js) turns into a Resend broadcast. Not a route: the leading underscore
//  keeps Vercel from serving it.
//
//  An issue covers the 7 days before it:
//    lead      the week's biggest sale on the Index, and what the last copy of that card sold for
//    records   sales that beat everything on file for that character
//    topSales  the next biggest sales
//    ending    the biggest live lots (Goldin and eBay) closing in the next 4 days
//    releases  sets out in the last few days or the next two weeks, with their checklists
//    news      what's new on the site (NEWS below: edit freely)
//  The sales are the site's own: hand-entered records (index-data.js) merged with the database the way
//  the homepage merges them, and named with the page's own helpers (api/_site.js, generated from
//  index.html), so every "See the sale" link opens that sale's page on the Index.
// =============================================================================
'use strict';

const S = require('./_site');
const { liveFeed } = require('./_live_feed');
const BT = require('../blog-text.js');   // the blog's labels ("Character spotlight" …), as on /blog

const SITE = 'https://www.popcardindex.com';
const DAY = 864e5;

// What's new on the site: shown for 10 days after its date. Newest first.
const NEWS = [
  { date: '2026-12-18', title: 'Live auctions are on the Index',
    text: 'Live Goldin and eBay lots for more than 180 characters, with countdowns and what the last copy of each card sold for.',
    hash: 'auctions', label: 'See live auctions' },
  { date: '2026-12-17', title: '285 characters and 12 set checklists',
    text: '261 more Disney, Pixar, Marvel and Star Wars characters, each with a collection checklist, plus full checklists for 12 releases.',
    hash: 'characters', label: 'Browse the characters' },
];

// ---------- small helpers ----------------------------------------------------
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = S.money, compact = S.moneyShort;
const isoDate = ms => new Date(ms).toISOString().slice(0, 10);
const isDay = s => /^\d{4}-\d{2}-\d{2}/.test(String(s || ''));
const dayMs = iso => Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z');
const fmtDay = iso => isDay(iso) ? new Date(dayMs(iso)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
const fmtMonth = iso => isDay(iso) ? new Date(dayMs(iso)).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
const nameOf = d => S.lastName(d.name);   // the site's short name: "Elsa — Ice Maker" -> "Elsa"
const lotId = a => a.driver_id + '-' + S.hash36(a.url || (a.title + '|' + a.ends_on));

function weekKey(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return `${d.getUTCFullYear()}-W${String(Math.ceil(((d - y0) / DAY + 1) / 7)).padStart(2, '0')}`;
}

// ---------- data: the same sales the homepage shows -----------------------------------
async function siteData(origin) {
  const r = await fetch(origin + '/index-data.js', { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('index-data.js ' + r.status);
  const t = await r.text();
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}

// the homepage's query (index.html, boot), a page at a time
async function dbRows(D) {
  const base = String(D.supabaseUrl || '').replace(/\/+$/, '');
  const path = '/rest/v1/pop_sales?status=eq.approved&driver_id=not.is.null&price_usd=not.is.null' +
    '&select=driver_id,title,grade,price_usd,sale_date,source,url,image_url&order=price_usd.desc';
  let out = [];
  for (let off = 0; off < 10000; off += 1000) {
    const r = await fetch(base + path + '&limit=1000&offset=' + off,
      { headers: { apikey: D.supabaseAnonKey, Authorization: 'Bearer ' + D.supabaseAnonKey }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('pop_sales ' + r.status);
    const rows = await r.json();
    out = out.concat(rows);
    if (rows.length < 1000) break;
  }
  return out;
}

// the blog's posts from the 7 days before an issue, newest first, read the way /blog reads them
// (rpc pop_blog_published with the site's public key)
async function blogPosts(D, t0) {
  const base = String(D.supabaseUrl || '').replace(/\/+$/, '');
  if (!base || !D.supabaseAnonKey) return [];
  const r = await fetch(base + '/rest/v1/rpc/pop_blog_published', {
    method: 'POST', signal: AbortSignal.timeout(12000),
    headers: { apikey: D.supabaseAnonKey, Authorization: 'Bearer ' + D.supabaseAnonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_limit: 12 }),
  });
  if (!r.ok) return [];
  const posts = await r.json();
  const https = u => /^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? String(u) : '';
  return (Array.isArray(posts) ? posts : [])
    .filter(p => { const t = Date.parse(p.published_at || ''); return t >= t0 - 7 * DAY && t <= t0; })
    .slice(0, 3)
    .map(p => ({ slug: p.slug, kind: p.kind, title: p.title, summary: p.summary || '', at: p.published_at,
      img: https(((Array.isArray(p.cards) ? p.cards : []).find(c => c && https(c.img)) || {}).img) }));
}

// index.html mergeTop10 + buildSales, on copies of the boards
function siteSales(D, rows) {
  const drivers = (D.drivers || []).map(d => ({ ...d, top10: (d.top10 || []).map(e => ({ ...e })) }));
  const byId = Object.fromEntries(drivers.map(d => [d.id, d]));
  rows.forEach(r => { if (r) r.image_url = S.okImg(r.image_url); });
  rows.forEach(r => {
    const d = r && byId[r.driver_id];
    if (!d) return;
    const price = Math.round(Number(r.price_usd) || 0);
    if (!price) return;
    const name = S.cleanTitle(r);
    const dup = d.top10.find(e => (r.url && e.url === r.url) || (e.price === price && (String(e.card).toLowerCase() === name.toLowerCase() || (r.sale_date && e.date && S.sameSaleDay(e.date, r.sale_date)))));
    if (dup) {
      if (price > dup.price) { dup.price = price; if (r.sale_date) dup.date = r.sale_date; if (r.url) dup.url = r.url; if (r.image_url) dup.img = r.image_url; }
      if (!dup.img && r.image_url) dup.img = r.image_url;
      if (!dup.url && r.url) dup.url = r.url;
      if (r.sale_date && dup.date !== r.sale_date && S.sameSaleDay(dup.date, r.sale_date)) dup.date = r.sale_date;
    } else {
      d.top10.push({ card: name, grade: r.grade || 'Raw', price, date: r.sale_date || '', source: S.normSource(r.source), url: r.url || '', img: r.image_url || '' });
    }
  });
  const seen = new Set(), out = [], days = {};
  const add = (d, e) => {
    if (!d || !(e.price > 0)) return;
    const k = d.id + '|' + (e.card || '') + '|' + e.price;
    if (seen.has(k)) return;
    const pk = d.id + '|' + e.price;
    if (e.date && (days[pk] || []).some(x => S.sameSaleDay(x, e.date))) return;
    seen.add(k); (days[pk] || (days[pk] = [])).push(e.date || '');
    out.push({ d, card: e.card || '', grade: S.gradeOf(e.card, e.grade), price: e.price, date: e.date || '', source: S.normSource(e.source),
               url: e.url || '', img: e.img || '', imgNote: e.imgNote || '' });
  };
  drivers.forEach(d => (d.top10 || []).forEach(e => add(d, e)));
  (D.feed || []).forEach(f => add(byId[f.driver], f));
  out.sort((a, b) => b.price - a.price);
  out.forEach(s => { s.id = S.saleId(s); s.short = S.shortCard(s.d, s.card); });
  return { sales: out, byId };
}

async function buildIssue(opts = {}) {
  const now = opts.now ? new Date(opts.now) : new Date();
  const t0 = now.getTime(), today = isoDate(t0), since = isoDate(t0 - 7 * DAY);
  const origin = opts.origin || SITE;
  const [D, feed] = await Promise.all([siteData(origin), liveFeed().catch(() => ({ lots: [] }))]);
  const rows = await dbRows(D);
  const { sales, byId } = siteSales(D, rows);

  const inWeek = s => isDay(s.date) && s.date.slice(0, 10) >= since && s.date.slice(0, 10) <= today;
  const week = sales.filter(inWeek);
  const lead = week[0] || null;

  // the last copy of the same card sold before this one
  const lastCopy = x => {
    const key = x && isDay(x.date) && S.compKey(x.d, x.card);
    return key ? sales.filter(s => s.d === x.d && s !== x && s.url !== x.url && isDay(s.date) && s.date.slice(0, 10) < x.date.slice(0, 10) &&
      S.compKey(s.d, s.card) === key).sort((a, b) => b.date.localeCompare(a.date))[0] || null : null;
  };
  const leadLast = lead ? lastCopy(lead) : null;

  // records: a character's best sale this week beating everything on file before the week
  const records = [];
  const bestOf = new Map();
  week.forEach(s => { if (!bestOf.has(s.d.id)) bestOf.set(s.d.id, s); });
  for (const s of bestOf.values()) {
    const prior = sales.filter(x => x.d === s.d && x !== s && !(String(x.date || '') >= since));
    const prev = Math.max(0, ...prior.map(x => x.price));
    if (prev > 0 && s.price > prev) records.push({ s, prev, pct: Math.round((s.price - prev) / prev * 100) });
  }
  records.sort((a, b) => b.s.price - a.s.price);
  // each sale shows once: the lead carries its own record line, records stay out of the top sales
  const leadRecord = records.find(r => r.s === lead) || null;
  const otherRecords = records.filter(r => r.s !== lead).slice(0, 3);
  const topSales = week.filter(s => s !== lead && !otherRecords.some(r => r.s === s)).slice(0, 6);

  const live = (feed.lots || []).filter(a => byId[a.driver_id]).map(a => ({
    d: byId[a.driver_id], card: a.title, short: S.shortCard(byId[a.driver_id], a.title), bid: Math.round(+a.current_bid || 0), bids: +a.bids || 0,
    ends: Date.parse(a.ends_at || ''), source: S.normSource(a.source), img: S.okImg(a.image_url), id: lotId(a),
  })).filter(a => !isNaN(a.ends) && a.ends > t0);
  const ending = live.filter(a => a.ends <= t0 + 4 * DAY && a.bid >= 50).sort((a, b) => b.bid - a.bid).slice(0, 6);

  const sets = new Set(Array.isArray(D.setPages) ? D.setPages : Object.keys(D.setPages || {}));
  const releases = (D.releases || []).filter(r => isDay(r.date) && r.date >= isoDate(t0 - 3 * DAY) && r.date <= isoDate(t0 + 16 * DAY))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)
    .map(r => ({ name: r.name, date: r.date, set: r.set && sets.has(r.set) ? r.set : '', out: r.date <= today,
                 watch: (r.watch || []).map(id => byId[id]).filter(Boolean).map(nameOf).slice(0, 4) }));

  const news = NEWS.filter(n => { const t = dayMs(n.date); return t <= t0 && t0 - t <= 10 * DAY; });
  const blog = await blogPosts(D, t0).catch(() => []);

  return {
    weekKey: weekKey(now), at: now.toISOString(), since,
    lead, leadLast, leadRecord, records: otherRecords, topSales, ending, releases, news, blog,
    totals: { sales: week.length, volume: week.reduce((a, s) => a + s.price, 0), live: live.length },
    hasContent: !!(lead || ending.length || releases.length),
    // for the blog's fact sheets (tools/blog_core.js): the week, every sale on file, every record, the data
    week, sales, byId, allRecords: records, lastCopy, D,
  };
}

// ---------- subject + preview line ---------------------------------------------------
function kindOf(s) {
  const set = (s.card.match(/\b(Chrome Sapphire|Sapphire|Masterwork|Chrome|Finest|Kakawow|Lorcana|Metal Universe|Masterpieces|Precious Metal Gems|Vault|Galaxy)\b/i) || [''])[0];
  const what = S.isOne(s.card) ? '1/1' : S.isAuto(s.card) ? 'auto' : /PSA 10/i.test(s.grade) ? 'PSA 10' : 'card';
  return (set ? set.replace(/\b\w/g, c => c.toUpperCase()) + ' ' : '') + what;
}
function headlineFor(issue) {
  const L = issue.lead;
  return L ? `${nameOf(L.d)}’s ${kindOf(L)} sells for ${money(L.price)}` : 'This week in pop cards';
}
function subjectFor(issue) {
  if (!issue.lead) return issue.ending.length ? `This week in pop cards: ${issue.ending.length} big lots ending this weekend` : 'This week in pop cards';
  const base = headlineFor(issue);
  return (base + ' — this week in pop cards').length <= 78 ? base + ' — this week in pop cards' : base;
}
function preheaderFor(issue) {
  const t = issue.totals, bits = [];
  if (t.sales) bits.push(`${t.sales} sale${t.sales === 1 ? '' : 's'} on the Index this week (${compact(t.volume)})`);
  const recs = issue.records.length + (issue.leadRecord ? 1 : 0);
  if (recs) bits.push(`${recs} new record${recs === 1 ? '' : 's'}`);
  if (issue.ending.length) bits.push(`${issue.ending.length} big lots ending this weekend`);
  const next = issue.releases.find(r => !r.out);
  if (next) bits.push(`${next.name} out ${fmtDay(next.date)}`);
  return bits.length ? bits.join(' · ') + '.' : 'The pop card market this week.';
}

// ---------- rendering ---------------------------------------------------------------------
const C = { bg: '#0c0d0e', panel: '#15171a', panel2: '#1b1e22', line: '#2a2e33', txt: '#eef1f3', muted: '#9aa3a9', gold: '#d9b878', red: '#e10600', up: '#39e08a', down: '#ef6a6a', ink: '#9fb7ff' };
const F = { head: "'Saira Condensed','Arial Narrow','Helvetica Neue',Arial,sans-serif",
            body: "Sora,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif",
            mono: "'JetBrains Mono',Menlo,Consolas,'Courier New',monospace" };

// opts.web: the page at /newsletter (signup box, no unsubscribe); otherwise the email, with Resend's unsubscribe link
function renderIssue(issue, opts = {}) {
  const web = !!opts.web;
  const tag = 'utm_source=newsletter&utm_medium=' + (web ? 'web' : 'email') + '&utm_campaign=' + issue.weekKey;
  const site = hash => `${SITE}/?${tag}${hash ? '#' + hash : ''}`;
  const page = path => `${SITE}${path}${path.includes('?') ? '&' : '?'}${tag}`;
  const dateLine = new Date(issue.at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const ends = ms => new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' ET';
  const dot = d => `<span style="color:${esc(d.color || C.gold)}">&#9679;</span>`;
  const abbr = d => esc(d.abbr || nameOf(d).slice(0, 3).toUpperCase());

  const thumb = (img, d, href, w) => {
    const inner = img
      ? `<img src="${esc(img)}" width="${w}" alt="" style="display:block;width:${w}px;max-width:${w}px;height:auto;border:1px solid ${C.line};border-radius:6px">`
      : `<div style="width:${w}px;height:${Math.round(w * 1.38)}px;line-height:${Math.round(w * 1.38)}px;border:1px solid ${C.line};border-radius:6px;background:${C.panel2};text-align:center;font:800 ${Math.round(w / 3.6)}px ${F.head};color:${esc(d.color || C.gold)}">${abbr(d)}</div>`;
    return `<a href="${esc(href)}" style="text-decoration:none">${inner}</a>`;
  };
  const section = (title, sub, body) => `
  <tr><td class="px" style="padding:30px 28px 8px">
    <div style="font:700 11px/1 ${F.mono};letter-spacing:.18em;text-transform:uppercase;color:${C.gold}">${esc(title)}</div>
    ${sub ? `<div style="font:400 13px/1.5 ${F.body};color:${C.muted};margin-top:7px">${sub}</div>` : ''}
  </td></tr>
  <tr><td class="px" style="padding:0 28px">${body}</td></tr>`;
  const row = ({ href, img, d, title, meta, label, price, priceColor, badge }) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line}"><tr>
      <td width="60" valign="top" style="padding:12px 12px 12px 0">${thumb(img, d, href, 60)}</td>
      <td valign="top" style="padding:12px 0">
        <div style="font:600 12px/1.3 ${F.body};color:${C.muted}">${dot(d)} ${esc(nameOf(d))}${badge || ''}</div>
        <a href="${esc(href)}" class="rt" style="display:block;font:600 15px/1.35 ${F.body};color:${C.txt};text-decoration:none;margin-top:3px">${esc(title)}</a>
        <div style="font:400 12px/1.45 ${F.body};color:${C.muted};margin-top:3px">${meta}</div>
      </td>
      <td width="96" class="pc" align="right" valign="top" style="padding:12px 0 12px 10px;white-space:nowrap">
        <div style="font:500 10px/1 ${F.mono};letter-spacing:.12em;text-transform:uppercase;color:${C.muted}">${label}</div>
        <div style="font:700 17px/1.3 ${F.mono};color:${priceColor || C.txt};margin-top:5px">${price}</div>
      </td>
    </tr></table>`;
  const badgeHtml = (text, col) => ` <span style="display:inline-block;margin-left:6px;padding:1px 6px;border:1px solid ${col};border-radius:4px;font:700 10px/1.5 ${F.mono};letter-spacing:.06em;color:${col}">${esc(text)}</span>`;
  const button = (href, text) => `<a href="${esc(href)}" style="display:inline-block;background:${C.gold};color:#1a1508;font:700 14px/1 ${F.body};text-decoration:none;padding:13px 20px;border-radius:9px">${esc(text)}</a>`;
  const pct = p => `<span style="color:${p >= 0 ? C.up : C.down};font-weight:700">${p >= 0 ? '&#9650;' : '&#9660;'} ${Math.abs(p)}%</span>`;
  const more = (href, text) => `<div style="border-top:1px solid ${C.line};padding:14px 0 0"><a href="${esc(href)}" style="font:600 13px ${F.body};color:${C.gold};text-decoration:none">${esc(text)} →</a></div>`;
  const saleMeta = s => esc([s.grade && s.grade !== 'Raw' ? s.grade : '', s.source, fmtDay(s.date)].filter(Boolean).join(' · '));
  const photo = s => (s.img && !s.imgNote ? s.img : '');   // a labelled stand-in photo of another copy stays on the site

  const parts = [];
  parts.push(`
  <tr><td class="px" style="padding:26px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td><a href="${esc(site(''))}" style="text-decoration:none"><img src="${SITE}/img/logo-email.png?v=p2b1" width="132" height="99" alt="Pop Card Index" style="display:block;width:132px;height:99px;border:0"></a></td>
      <td align="right" style="font:600 10px/1.5 ${F.mono};letter-spacing:.16em;text-transform:uppercase;color:${C.muted}">The Weekly Index<br>${esc(dateLine)}</td>
    </tr></table>
    <div style="width:44px;height:3px;background:${C.red};border-radius:2px;margin-top:14px;font-size:0;line-height:0">&nbsp;</div>
  </td></tr>
  <tr><td class="px" style="padding:18px 28px 0">
    <div style="font:800 30px/1.08 ${F.head};text-transform:uppercase;color:${C.txt}">${esc(headlineFor(issue))}</div>
    <div style="font:400 14px/1.55 ${F.body};color:${C.muted};margin-top:8px">${esc(preheaderFor(issue))}</div>
  </td></tr>`);

  if (web) parts.push(`
  <tr><td class="px" id="subscribe" style="padding:18px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.panel2};border:1px solid ${C.line};border-radius:12px"><tr>
      <td style="padding:14px 16px">
        <div style="font:400 13px/1.5 ${F.body};color:${C.muted}"><b style="color:${C.txt}">Get this every Friday.</b> The pop card market in one email: the week's sales, records, big lots ending and what's coming out.</div>
        <form id="nl" novalidate style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">
          <label for="nlEmail" style="position:absolute;left:-9999px">Email address</label>
          <input id="nlEmail" type="email" inputmode="email" autocomplete="email" required placeholder="you@email.com" style="flex:1;min-width:200px;font:400 14px ${F.body};color:${C.txt};background:${C.bg};border:1px solid ${C.line};border-radius:9px;padding:11px 12px">
          <input id="nlHp" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">
          <button type="submit" style="background:${C.gold};color:#1a1508;font:700 14px ${F.body};border:0;border-radius:9px;padding:11px 18px;cursor:pointer">Subscribe</button>
        </form>
        <p id="nlMsg" role="status" aria-live="polite" style="font:400 13px/1.5 ${F.body};color:${C.muted};margin:8px 0 0"></p>
        <div style="font:400 12px/1.5 ${F.body};color:${C.muted};margin-top:6px">One email a week. Unsubscribe any time. <a href="${SITE}/privacy" style="color:${C.gold}">Privacy</a></div>
      </td>
    </tr></table>
  </td></tr>`);

  const L = issue.lead;
  if (L) {
    const LL = issue.leadLast;
    const lastLine = LL ? `<div style="font:400 13px/1.5 ${F.body};color:${C.muted};margin-top:8px">The last copy sold for <b style="color:${C.txt}">${money(LL.price)}</b>${LL.grade && LL.grade !== 'Raw' ? ' (' + esc(LL.grade) + ')' : ''} in ${esc(fmtMonth(LL.date))} &nbsp;${pct(Math.round((L.price - LL.price) / LL.price * 100))}</div>` : '';
    const href = site('sale/' + L.id), img = photo(L);
    parts.push(`
  <tr><td class="px" style="padding:22px 28px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.panel2};border:1px solid ${C.line};border-top:3px solid ${esc(L.d.color || C.gold)};border-radius:14px">
      ${img ? `<tr><td align="center" style="padding:22px 22px 0"><a href="${esc(href)}" style="text-decoration:none"><img src="${esc(img)}" width="220" alt="${esc(L.d.name + ': ' + L.short)}" style="display:block;width:220px;max-width:100%;height:auto;border-radius:8px"></a></td></tr>` : ''}
      <tr><td style="padding:18px 22px 22px">
        <div style="font:700 11px/1 ${F.mono};letter-spacing:.18em;text-transform:uppercase;color:${C.gold}">Sale of the week</div>
        <div style="font:600 13px/1.3 ${F.body};color:${C.muted};margin-top:12px">${dot(L.d)} ${esc(L.d.name)}</div>
        <div style="font:700 19px/1.3 ${F.body};color:${C.txt};margin-top:4px">${esc(L.short)}</div>
        <div style="font:400 13px/1.5 ${F.body};color:${C.muted};margin-top:4px">${saleMeta(L)}</div>
        <div style="font:700 34px/1.1 ${F.mono};color:${C.gold};margin-top:12px">${money(L.price)}</div>
        ${lastLine}
        ${issue.leadRecord ? `<div style="font:400 13px/1.5 ${F.body};color:${C.muted};margin-top:8px">A new record for ${esc(nameOf(L.d))}: the best sale on file before this week was <b style="color:${C.txt}">${money(issue.leadRecord.prev)}</b> &nbsp;${pct(issue.leadRecord.pct)}</div>` : ''}
        <div style="margin-top:16px">${button(href, 'See the sale →')}</div>
      </td></tr>
    </table>
  </td></tr>`);
  }

  // from the blog: this week's posts, each linking to /blog/<slug>
  if ((issue.blog || []).length) parts.push(section('From the blog', 'This week’s stories on the Index.',
    issue.blog.map(p => {
      const href = page('/blog/' + encodeURIComponent(p.slug));
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line}"><tr>
      <td width="60" valign="top" style="padding:12px 12px 12px 0">${thumb(p.img, { color: C.gold, abbr: 'PCI', name: 'PCI' }, href, 60)}</td>
      <td valign="top" style="padding:12px 0">
        <div style="font:500 10px/1.3 ${F.mono};letter-spacing:.12em;text-transform:uppercase;color:${C.muted}">${esc(BT.LABEL[p.kind] || 'Blog')} &middot; ${esc(fmtDay(String(p.at || '').slice(0, 10)))}</div>
        <a href="${esc(href)}" class="rt" style="display:block;font:600 15px/1.35 ${F.body};color:${C.txt};text-decoration:none;margin-top:5px">${esc(p.title)}</a>
        ${p.summary ? `<div style="font:400 13px/1.5 ${F.body};color:${C.muted};margin-top:4px">${esc(p.summary)}</div>` : ''}
      </td>
    </tr></table>`;
    }).join('') + more(page('/blog'), 'All posts')));

  if (issue.records.length) parts.push(section('New records', 'Sales that beat everything on file for that character.',
    issue.records.map(r => row({ href: site('sale/' + r.s.id), img: photo(r.s), d: r.s.d, title: r.s.short,
      meta: `${saleMeta(r.s)}<br>Previous best ${money(r.prev)} &nbsp;${pct(r.pct)}`,
      label: 'Sold', price: money(r.s.price), priceColor: C.gold })).join('')));

  if (issue.topSales.length) parts.push(section('Top sales this week', '',
    issue.topSales.map(s => row({ href: site('sale/' + s.id), img: photo(s), d: s.d, title: s.short, meta: saleMeta(s),
      label: 'Sold', price: money(s.price), badge: S.isOne(s.card) ? badgeHtml('1/1', C.gold) : S.isAuto(s.card) ? badgeHtml('AUTO', C.ink) : '' })).join('') +
    more(site('sales'), 'The sales archive')));

  if (issue.ending.length) parts.push(section('Ending this weekend', 'The biggest live lots closing in the next few days.',
    issue.ending.map(a => row({ href: site('lot/' + a.id), img: a.img, d: a.d, title: a.short,
      meta: `${esc(a.source)} · ${a.bids} bid${a.bids === 1 ? '' : 's'} · ends ${esc(ends(a.ends))}`,
      label: 'Current bid', price: money(a.bid), priceColor: C.gold })).join('') +
    more(site('auctions'), `All ${issue.totals.live.toLocaleString('en-US')} live lots`)));

  if (issue.releases.length) parts.push(section('Release watch', 'New sets out now or coming soon.',
    issue.releases.map(r => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line}"><tr><td style="padding:12px 0">
      <div style="font:500 10px/1 ${F.mono};letter-spacing:.12em;text-transform:uppercase;color:${r.out ? C.up : C.gold}">Out ${esc(fmtDay(r.date))}</div>
      <div style="font:700 15px/1.35 ${F.body};color:${C.txt};margin-top:5px">${esc(r.name)}</div>
      ${r.watch.length ? `<div style="font:400 13px/1.55 ${F.body};color:${C.muted};margin-top:3px">Characters to watch: ${esc(r.watch.join(', '))}</div>` : ''}
      <div style="margin-top:6px"><a href="${esc(r.set ? page('/sets/' + r.set) : site('releases'))}" style="font:600 13px ${F.body};color:${C.gold};text-decoration:none">${r.set ? 'Open the checklist' : 'Release calendar'} →</a></div>
    </td></tr></table>`).join('')));

  if (issue.news.length) parts.push(section('What’s new on the Index', '',
    issue.news.map(n => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line}"><tr><td style="padding:12px 0">
      <div style="font:700 15px/1.35 ${F.body};color:${C.txt}">${esc(n.title)}</div>
      <div style="font:400 13px/1.55 ${F.body};color:${C.muted};margin-top:4px">${esc(n.text)}</div>
      <div style="margin-top:6px"><a href="${esc(n.path ? page(n.path) : site(n.hash))}" style="font:600 13px ${F.body};color:${C.gold};text-decoration:none">${esc(n.label || 'Open')} →</a></div>
    </td></tr></table>`).join('')));

  parts.push(`
  <tr><td class="px" style="padding:30px 28px 28px">
    <div style="border-top:1px solid ${C.line};padding-top:18px;font:400 12px/1.65 ${F.body};color:${C.muted}">
      ${web ? '' : `<a href="${esc(SITE + '/newsletter')}" style="color:${C.gold};text-decoration:none">Read it on the web</a> · `}<a href="${esc(site(''))}" style="color:${C.gold};text-decoration:none">popcardindex.com</a> · <a href="${SITE}/privacy" style="color:${C.gold};text-decoration:none">Privacy</a><br>
      ${web ? '' : 'You’re getting this because you subscribed at popcardindex.com. '}Prices are recorded sales, not investment advice. Live lots open on the Index; its eBay links are affiliate links, and we may earn a commission.
      ${web ? '' : `<br><a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:${C.muted};text-decoration:underline">Unsubscribe</a>`}
    </div>
  </td></tr>`);

  const pre = preheaderFor(issue);
  const script = web ? `
<script>
(function(){
  var f=document.getElementById('nl'),inp=document.getElementById('nlEmail'),hp=document.getElementById('nlHp'),msg=document.getElementById('nlMsg');
  if(!f)return;
  f.addEventListener('submit',function(e){
    e.preventDefault();
    var email=(inp.value||'').trim();
    if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)){msg.textContent='Enter a valid email address.';inp.focus();return;}
    msg.textContent='Subscribing…';
    fetch('https://www.f1cardindex.com/api/pop-subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email,hp:hp.value||''})})
      .then(function(r){return r.ok;}).catch(function(){return false;})
      .then(function(ok){
        if(ok){f.hidden=true;msg.textContent='You’re subscribed — see you Friday.';try{localStorage.setItem('popci_subscribed','1');}catch(x){}}
        else msg.textContent='That didn’t go through. Please try again in a minute.';
      });
  });
})();
</script>` : '';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<title>${esc(subjectFor(issue))}${web ? ' | Pop Card Index' : ''}</title>
${web ? `<meta name="description" content="${esc(pre)}"><link rel="canonical" href="${SITE}/newsletter"><link rel="icon" href="/favicon.ico?v=p2b1" sizes="48x48"><link rel="icon" href="/icon.svg?v=p2b1" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=p2b1"><meta property="og:image" content="${SITE}/og-image.png?v=p2b1">` : ''}
<link href="https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@700;800&amp;family=Sora:wght@400;600;700&amp;family=JetBrains+Mono:wght@500;700&amp;display=swap" rel="stylesheet">
<style>:root{color-scheme:dark}body{margin:0;padding:0;background:${C.bg}}a{color:${C.gold}}@media (max-width:620px){.wrap{border-radius:0!important;border-left:0!important;border-right:0!important}.px{padding-left:16px!important;padding-right:16px!important}.pc{width:78px!important}.pc div+div{font-size:15px!important}.rt{font-size:14px!important}}</style>
</head>
<body style="margin:0;padding:0;background:${C.bg}">
${web ? '' : `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg}">${esc(pre)}${'&nbsp;&zwnj;'.repeat(60)}</div>`}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg}"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${C.panel};border:1px solid ${C.line};border-radius:16px">
${parts.join('\n')}
</table>
</td></tr></table>${script}
</body></html>`;
}

// plain-text version for the email
function renderText(issue) {
  const out = [`THE WEEKLY INDEX · POP CARD INDEX`, headlineFor(issue), preheaderFor(issue), ''];
  const L = issue.lead;
  if (L) out.push(`SALE OF THE WEEK`, `${L.d.name}: ${L.short}`, `${money(L.price)} · ${[L.grade !== 'Raw' ? L.grade : '', L.source, fmtDay(L.date)].filter(Boolean).join(' · ')}`,
    ...(issue.leadRecord ? [`A new record for ${nameOf(L.d)}: the best sale on file before this week was ${money(issue.leadRecord.prev)}.`] : []), `${SITE}/#sale/${L.id}`, '');
  if ((issue.blog || []).length) out.push('FROM THE BLOG', ...issue.blog.map(p => `${p.title} — ${SITE}/blog/${p.slug}`), '');
  if (issue.records.length) out.push('NEW RECORDS', ...issue.records.map(r => `${r.s.d.name}: ${r.s.short} — ${money(r.s.price)} (previous best ${money(r.prev)})`), '');
  if (issue.topSales.length) out.push('TOP SALES THIS WEEK', ...issue.topSales.map(s => `${s.d.name}: ${s.short} — ${money(s.price)}`), '');
  if (issue.ending.length) out.push('ENDING THIS WEEKEND', ...issue.ending.map(a => `${a.d.name}: ${a.short} — ${money(a.bid)} on ${a.source}`), `${SITE}/#auctions`, '');
  if (issue.releases.length) out.push('RELEASE WATCH', ...issue.releases.map(r => `${r.name} — out ${fmtDay(r.date)}`), '');
  out.push('Read it on the web: ' + SITE + '/newsletter', 'Unsubscribe: {{{RESEND_UNSUBSCRIBE_URL}}}');
  return out.join('\n');
}

/* siteSales + dbRows: also how tools/build_character_pages.js gets the homepage's own sale list */
module.exports = { buildIssue, renderIssue, renderText, subjectFor, preheaderFor, weekKey, SITE, siteSales, dbRows };
