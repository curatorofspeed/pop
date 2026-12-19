// =============================================================================
//  api/live.js  —  live auctions for the Index's characters (Goldin + eBay)
// -----------------------------------------------------------------------------
//  GET /api/live
//    → { updated_at, sources: { goldin: { ok, lots }, ebay: { ok, lots, fetched_at } },
//        lots: [{ driver_id, title, current_bid, bids, ends_at, ends_on, url, image_url, source }] }
//  GET /api/live?feed=new  ("1/1s & Autos just listed", api/_just_listed.js)
//    → { fetched_at, items: [{ id, title, price, auction, bids, ends_at, listed_at, img, url, driver_id, kinds }] }
//
//  The feed itself is api/_live_feed.js. The edge keeps the answer 10 minutes (Vercel's free plan has 4 CPU-hours a month) and serves the
//  previous one while it refreshes.
// =============================================================================

const { liveFeed } = require('./_live_feed');
const { justListed } = require('./_just_listed');

module.exports = async (req, res) => {
  if (String((req.query || {}).feed || '') === 'new') {
    // the eBay side refreshes every 15 minutes and the page checks every 3: the edge answers in between
    const n = await justListed();
    res.setHeader('Cache-Control', n.ok ? 'public, s-maxage=120, stale-while-revalidate=600' : 'no-store');
    res.status(n.ok ? 200 : 502).json({ fetched_at: n.fetched_at, items: n.items });
    return;
  }
  const f = await liveFeed();
  res.setHeader('Cache-Control', f.ok ? 'public, s-maxage=600, stale-while-revalidate=3600' : 'no-store');
  res.status(f.ok ? 200 : 502).json({ updated_at: f.updated_at, sources: f.sources, lots: f.lots });
};
