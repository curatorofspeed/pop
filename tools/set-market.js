/* =============================================================================
   tools/set-market.js — what each set's cards have sold for, for /sets and the
   set checklist pages (used by tools/build_sets.js at build time). Ported from
   F1 Card Index.

   A sale belongs to a set by the set's "match" rule (sets/market.js: inSet).
   Two sources, merged the way the homepage merges them:
     - pop_sales (Supabase): every approved database sale.
     - index-data.js: the hand-entered record sales (drivers[].top10 and feed)
       the homepage also counts. Some of these are also in the database,
       sometimes at a different price — the homepage keeps the higher figure
       and counts the sale once, and so does this.
   The build bakes the merged numbers into the HTML (instant, indexable), plus
   each set's hand-entered records, so sets/market.js can merge them with the
   live rows in the browser.
   ============================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const T = require('../sets/market.js');

const ROOT = path.join(__dirname, '..');

function siteData() {
  const src = fs.readFileSync(path.join(ROOT, 'index-data.js'), 'utf8');
  const window = {};
  new Function('window', src)(window);
  return window.POPCI_DATA;
}

/* the hand-entered sales, in the shape the templates use; k = the homepage's sale-page key for one
   without a URL (its card text, price and date exactly as index-data.js has them) */
const entry = (id, e) => Object.assign({ d: id, t: e.card || '', p: Math.round(Number(e.price) || 0), dt: e.date || '', img: T.okImg(e.img), u: e.url || '', src: e.source || '' },
  e.url ? {} : { k: (e.card || '') + '|' + e.price + '|' + (e.date || '') });
function curatedSales(D) {
  const out = [];
  for (const d of D.drivers || []) for (const e of d.top10 || []) out.push(entry(d.id, e));
  for (const f of D.feed || []) out.push(entry(f.driver, f));
  return T.mergeTop([out]);
}

async function rest(D, q) {
  const r = await fetch(D.supabaseUrl + '/rest/v1/' + q, { headers: { apikey: D.supabaseAnonKey, Authorization: 'Bearer ' + D.supabaseAnonKey } });
  if (!r.ok) throw new Error('Supabase ' + r.status + ' for ' + q.slice(0, 80));
  return r.json();
}
/* every approved sale of a Pop character (the shared project's other rows are left out, as on the homepage) */
async function approvedSales(D) {
  const chars = new Set((D.drivers || []).map(d => d.id));
  const rows = [];
  for (let off = 0; ; off += 1000) {
    const page = await rest(D, 'pop_sales?status=eq.approved&driver_id=not.is.null&price_usd=gt.0&select=' + T.SELECT + '&order=id&limit=1000&offset=' + off);
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows.filter(r => chars.has(r.driver_id)).map(T.fromRow);
}

/* a hand-entered record and its database twin are one sale on the homepage (mergeTop10): the record
   keeps its wording, takes the twin's price (and date, link, photo) when the twin's is higher, and
   borrows the twin's link and photo when it has none — its sale page is then keyed by that link. The
   twin may not name the set ("HUGH JACKMAN RYAN REYNOLDS 2025 TOPPS CHROME DEADPOOL…"), so this looks
   at every database sale of the character, not just the set's. */
function withTwins(cur, db) {
  const byChar = {};
  db.forEach(r => (byChar[r.d] || (byChar[r.d] = [])).push(r));
  return cur.map(c => {
    const twin = (byChar[c.d] || []).filter(r => T.sameSale(r, c)).sort((a, b) => b.p - a.p)[0];
    if (!twin) return c;
    const m = Object.assign({}, c);
    if (twin.p > m.p) { m.p = twin.p; if (twin.dt) m.dt = twin.dt; if (twin.u) m.u = twin.u; if (twin.img) m.img = twin.img; }
    if (!m.u && twin.u) m.u = twin.u;
    if (!m.img && twin.img) m.img = twin.img;
    return m;
  });
}

/* per set slug: { m: {sales, volume, sales_90d, volume_90d, last_sale, top: [8], latest: [6]},
   x: the set's hand-entered records (baked for the browser's merge) } */
async function setMarket(sets) {
  const D = siteData();
  const db = await approvedSales(D), cur = withTwins(curatedSales(D), db);
  const bySet = {};
  for (const set of sets) {
    const x = cur.filter(c => T.inSet(c.t, set.match, c.dt));
    const rows = db.filter(r => T.inSet(r.t, set.match, r.dt));
    bySet[set.slug] = { x, m: T.stats(T.mergeTop([x, rows])), nDb: rows.length };
  }
  return { D, bySet };
}

module.exports = { setMarket, siteData, curatedSales, approvedSales, withTwins };
