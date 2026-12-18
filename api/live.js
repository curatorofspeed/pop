// =============================================================================
//  api/live.js  —  live auctions for the Index's characters (Goldin + eBay)
// -----------------------------------------------------------------------------
//  GET /api/live
//    → { updated_at, sources: { goldin: { ok, lots }, ebay: { ok, lots, fetched_at } },
//        lots: [{ driver_id, title, current_bid, bids, ends_at, ends_on, url, image_url, source }] }
//
//  Goldin: its public lot search (no key), a set of franchise and character keywords, live and
//  extended-bidding lots only. Read on every refresh, so Goldin bids are a few minutes fresh.
//  eBay:   https://www.f1cardindex.com/api/ebay-pop (the F1 Card Index project holds the eBay keys
//  and the daily call budget): every card-singles auction at $20+ with a bid, per franchise,
//  swept once an hour.
//
//  Every listing goes through api/_match.js (the matcher every sale on the Index went through):
//  it must name one tracked character with their franchise elsewhere in the title, and it can't
//  be a lot, sealed product, a comic or a group card. eBay listings also need 3+ bids, or a bid
//  at $25+ (an unbid "current bid" is only the seller's starting price).
//
//  The edge keeps the answer 3 minutes and serves the previous one while it refreshes.
// =============================================================================

const { classify } = require('./_match');

const GOLDIN_API = 'https://d1wu47wucybvr3.cloudfront.net/api/lots_v2';
const GOLDIN_IMG = 'https://d2tt46f3mh26nl.cloudfront.net/public/Lots';
const GOLDIN_KEYWORDS = ['Disney', 'Topps Chrome Disney', 'Pixar', 'Kakawow', 'Mickey', 'Lorcana',
  'Marvel', 'Spider-Man', 'X-Men', 'Avengers', 'Fantastic Four', 'Deadpool', 'Wolverine', 'Skybox',
  'Star Wars', 'Mandalorian', 'Vader', 'Skywalker', 'Grogu',
  'Harry Potter', 'Lord of the Rings', 'Jurassic', 'Marilyn Monroe', 'Bruce Lee'];
const EBAY_FEED = 'https://www.f1cardindex.com/api/ebay-pop';
const EBAY_KEYS = ['starwars', 'marvel', 'disney', 'lorcana', 'movies'];

async function pool(items, n, fn) {
  const out = [], todo = items.slice();
  await Promise.all(Array.from({ length: Math.min(n, todo.length) }, async () => {
    while (todo.length) { const x = todo.shift(); out.push(await fn(x)); }
  }));
  return out;
}

async function goldinLots() {
  const pages = await pool(GOLDIN_KEYWORDS, 6, async keyword => {
    try {
      const r = await fetch(GOLDIN_API, {
        method: 'POST', signal: AbortSignal.timeout(12000),
        headers: { 'Content-Type': 'application/json', Origin: 'https://goldin.co', Referer: 'https://goldin.co/' },
        body: JSON.stringify({ search: { keyword, size: 100, from: 0, hasAnalyticsConsent: false, queryType: 'Featured',
                                         item_type: ['Single Cards', 'Signed Cards'] } }),
      });
      const j = await r.json();
      return { ok: r.ok, lots: ((j && j.searchalgolia) || {}).lots || [] };
    } catch (e) { return { ok: false, lots: [] }; }
  });
  const seen = new Map();
  for (const p of pages) {
    for (const l of p.lots) {
      const st = String(l.status || '').toLowerCase();
      // Goldin's overtime state is "Extended_Bidding": still open, still a live bid
      if (!(st === 'live' || st === 'open' || st === 'active' || st.includes('extend'))) continue;
      if (!l.meta_slug || !l.title || seen.has(l.meta_slug) || l.auction_type === 'Fixed_Price') continue;
      seen.set(l.meta_slug, {
        title: String(l.title).trim(), current_bid: Number(l.current_price) || 0, bids: Number(l.number_of_bids) || 0,
        ends_at: l.end_timestamp || null, url: 'https://goldin.co/item/' + l.meta_slug,
        image_url: l.lot_id && l.primary_image_name ? `${GOLDIN_IMG}/${l.lot_id}/${l.primary_image_name}@1x` : null,
        source: 'Goldin',
      });
    }
  }
  return { ok: pages.some(p => p.ok), lots: [...seen.values()] };
}

async function ebayLots() {
  const feeds = await Promise.all(EBAY_KEYS.map(async key => {
    try {
      const r = await fetch(`${EBAY_FEED}?key=${key}`, { signal: AbortSignal.timeout(25000) });
      const j = await r.json();
      return r.ok && Array.isArray(j.items) ? j : null;
    } catch (e) { return null; }
  }));
  const seen = new Map();
  for (const f of feeds.filter(Boolean)) {
    for (const it of f.items) {
      const bids = Number(it.bids) || 0, price = Number(it.price) || 0;
      if (!(bids >= 3 || (bids >= 1 && price >= 25)) || seen.has(it.id)) continue;
      seen.set(it.id, { title: String(it.title || '').trim(), current_bid: price, bids, ends_at: it.ends_at || null,
                        url: it.url, image_url: it.img || null, source: 'eBay' });
    }
  }
  const ok = feeds.filter(Boolean);
  return { ok: ok.length === EBAY_KEYS.length, lots: [...seen.values()],
           fetched_at: ok.map(f => f.fetched_at).filter(Boolean).sort()[0] || null };
}

module.exports = async (req, res) => {
  const [g, e] = await Promise.all([goldinLots(), ebayLots()]);
  // an eBay auction is over at its end time; a Goldin lot can run on in extended bidding, so it gets an hour
  const now = Date.now();
  const lots = [];
  for (const x of g.lots.concat(e.lots)) {
    const t = Date.parse(x.ends_at || '');
    if (!isNaN(t) && t < (x.source === 'eBay' ? now : now - 36e5)) continue;
    const c = classify(x.title);
    if (!c.id) continue;
    lots.push({ driver_id: c.id, ...x, ends_on: x.ends_at ? x.ends_at.slice(0, 10) : null });
  }
  lots.sort((a, b) => Date.parse(a.ends_at || '9999') - Date.parse(b.ends_at || '9999') || b.current_bid - a.current_bid);
  const count = src => lots.filter(x => x.source === src).length;
  const good = g.ok || e.ok;
  res.setHeader('Cache-Control', good ? 'public, s-maxage=180, stale-while-revalidate=1800' : 'no-store');
  res.status(good ? 200 : 502).json({
    updated_at: new Date().toISOString(),
    sources: { goldin: { ok: g.ok, lots: count('Goldin') }, ebay: { ok: e.ok, lots: count('eBay'), fetched_at: e.fetched_at } },
    lots,
  });
};
