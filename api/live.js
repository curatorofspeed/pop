// =============================================================================
//  api/live.js  —  live auctions for the Index's characters (Goldin + eBay)
// -----------------------------------------------------------------------------
//  GET /api/live
//    → { updated_at, sources: { goldin: { ok, lots }, ebay: { ok, lots, fetched_at } },
//        lots: [{ driver_id, title, current_bid, bids, ends_at, ends_on, url, image_url, source }] }
//
//  The feed itself is api/_live_feed.js. The edge keeps the answer 10 minutes (Vercel's free plan has 4 CPU-hours a month) and serves the
//  previous one while it refreshes.
// =============================================================================

const { liveFeed } = require('./_live_feed');

module.exports = async (req, res) => {
  const f = await liveFeed();
  res.setHeader('Cache-Control', f.ok ? 'public, s-maxage=600, stale-while-revalidate=3600' : 'no-store');
  res.status(f.ok ? 200 : 502).json({ updated_at: f.updated_at, sources: f.sources, lots: f.lots });
};
