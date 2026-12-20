// =============================================================================
//  api/newsletter.js  —  The Weekly Index: this week's issue
// -----------------------------------------------------------------------------
//  GET /newsletter              (vercel.json rewrite) → the issue as a web page, with a signup box
//  GET /api/newsletter?format=json
//    → { weekKey, subject, preheader, html, text, hasContent, counts }
//      html/text are the email, with Resend's {{{RESEND_UNSUBSCRIBE_URL}}} placeholder. The Friday job on
//      the F1 Card Index project (api/pop-daily.js) reads this and creates the issue as a Resend broadcast.
//
//  Built fresh from the site's own data (api/_issue.js); the edge keeps it 10 minutes.
//
//  The blog rides on this function too (Vercel's free plan deploys at most 12): vercel.json sends
//  /blog, /blog/<slug>, /blog/feed.xml, /blog/sitemap.xml here with ?blog=…, and /admin's preview
//  (POST /api/blog-preview) with ?blog=preview — see api/_blog.js.
// =============================================================================

const N = require('./_issue');

module.exports = async (req, res) => {
  const q = req.query || {};
  if (q.blog === 'preview') return require('./_blog').handlePreview(req, res);
  if (q.blog) return require('./_blog').handlePublic(req, res);
  const host = String((req.headers && req.headers.host) || '');
  // local preview reads the local data file; links in the issue always point at the live site
  const origin = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http://' + host : N.SITE;
  try {
    const issue = await N.buildIssue({ origin });
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
    if (q.format === 'json') {
      res.status(200).json({
        weekKey: issue.weekKey, at: issue.at, subject: N.subjectFor(issue), preheader: N.preheaderFor(issue),
        hasContent: issue.hasContent, html: N.renderIssue(issue), text: N.renderText(issue),
        counts: { sales: issue.totals.sales, volume: issue.totals.volume, records: issue.records.length, topSales: issue.topSales.length,
                  ending: issue.ending.length, live: issue.totals.live, releases: issue.releases.length, news: issue.news.length },
      });
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).end(N.renderIssue(issue, { web: true }));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(500).json({ error: String((e && e.message) || e) });
  }
};
