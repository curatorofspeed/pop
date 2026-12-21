// =============================================================================
//  api/_blog.js  —  the blog's pages: /blog, /blog/<slug>, /blog/feed.xml, /blog/sitemap.xml
// -----------------------------------------------------------------------------
//  Same blog as F1 Card Index's (its api/_blog.js), on Pop Card Index's data. Drafts are written by the
//  "Pop blog writer" scheduled task in the Claude app on Drew's Mac (tools/blog_task.js with
//  tools/blog_core.js: a fact sheet from the Index's verified data → the article → the numbers check →
//  saved as a draft), approved in popcardindex.com/admin, and shown here once published.
//
//  This project keeps no database secrets: published posts are read through the public function
//  pop_blog_published (the site's anon key; published posts and their public fields only), and
//  /admin's preview reads the draft through pop_blog_admin with the admin passphrase the page sends.
//    /blog, /blog/<slug>, /blog/feed.xml, /blog/sitemap.xml → api/newsletter.js?blog=…       → handlePublic
//    POST /api/blog-preview { secret, id }                   → api/newsletter.js?blog=preview → handlePreview
//  Vercel's free plan deploys at most 12 functions: the blog rides on the newsletter's (vercel.json).
//  Page frame: api/_shell.js (tools/build_blog_shell.js).
// =============================================================================
'use strict';
const SH = require('./_shell');
const B = require('../blog-text.js');

const SITE = 'https://www.popcardindex.com';
const { LABEL } = B;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const https = u => /^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? String(u) : '';
const isoDay = ms => new Date(ms).toISOString().slice(0, 10);
const fmtDate = iso => { const t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z'); return isNaN(t) ? '' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); };

// ---------- reads (the site's public key) ------------------------------------------------------------
async function rpc(fn, args) {
  const r = await fetch(SH.SB.url + '/rest/v1/rpc/' + fn, {
    method: 'POST', signal: AbortSignal.timeout(12000),
    headers: { apikey: SH.SB.key, Authorization: 'Bearer ' + SH.SB.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(args || {}),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) { const e = new Error((j && (j.message || j.error)) || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return j;
}
const published = async (limit = 60) => (await rpc('pop_blog_published', { p_limit: limit })) || [];
const bySlug = slug => rpc('pop_blog_published', { p_slug: slug });

// ---------- pages ----------------------------------------------------------------------------------
const CSS = `
.blog{max-width:780px}
.blog .back{display:inline-flex;align-items:center;min-height:24px;font:600 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);text-decoration:none;margin:0 0 14px}
.blog .back:hover{color:var(--gold)}
.blog .eyebrow{display:flex;align-items:center;gap:10px}
.blog .eyebrow i{width:22px;height:3px;border-radius:2px;background:var(--red)}
.blog .lede{font-size:17px;line-height:1.55;color:var(--muted);margin:14px 0 24px;max-width:62ch;text-wrap:pretty}
.blog .hero{margin:0 0 28px}
.blog .hero a{display:grid;grid-template-columns:minmax(0,320px) minmax(0,1fr);gap:24px;align-items:center;padding:18px;background:var(--panel);border:1px solid var(--line);border-radius:var(--r,14px);box-shadow:var(--shadow);color:var(--txt);text-decoration:none}
.blog .hero a:hover{border-color:var(--gold)}
.blog .im{position:relative;display:block;overflow:hidden}
.blog .im img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.blog .hero .im{aspect-ratio:1;background:var(--panel2);border-radius:12px}
.blog .hero.box .im{aspect-ratio:1;background:transparent}
.blog .hero img{padding:14px;filter:drop-shadow(0 12px 16px rgba(0,0,0,.28))}
.blog .hero .l{font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.blog .hero b{display:block;font:700 22px/1.08 var(--disp);text-transform:uppercase;letter-spacing:.3px;margin:6px 0 8px}
.blog .hero .p{display:block;font:700 26px/1 var(--mono);color:var(--gold);font-variant-numeric:tabular-nums}
.blog .hero .m{display:block;margin-top:8px;font-size:13px;color:var(--muted)}
.blog .prose h2{font:700 24px/1.1 var(--disp);text-transform:uppercase;letter-spacing:.4px;margin:32px 0 10px}
.blog .prose p{font-size:16.5px;line-height:1.72;margin:0 0 16px;max-width:68ch;text-wrap:pretty}
.blog .cards{margin:34px 0 0}
.blog .cards h2{font:700 20px/1.1 var(--disp);text-transform:uppercase;letter-spacing:.4px;margin:0 0 12px}
.blog .cgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px}
.blog .cc{display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden;color:var(--txt);text-decoration:none;transition:transform .15s,border-color .15s}
.blog .cc:hover{transform:translateY(-2px);border-color:var(--gold)}
.blog .cc .im{aspect-ratio:1;background:var(--panel2)}
.blog .cc img{padding:10px}
.blog .cc .l{font:600 9.5px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);padding:10px 12px 0}
.blog .cc .t{font-weight:600;font-size:13px;line-height:1.35;padding:4px 12px 0}
.blog .cc .p{font:700 14px var(--mono);color:var(--gold);padding:6px 12px 0}
.blog .cc .m{font-size:12px;color:var(--muted);padding:2px 12px 12px}
.blog .bl-fine{font-size:12.5px;line-height:1.55;color:var(--muted);border-top:1px solid var(--line);padding-top:14px;margin:30px 0 18px}
.blog .bl-fine a{color:inherit}
.blog .bl-more{margin:30px 0 0}
.blog [data-nl-signup]{margin-top:30px}
.blog .bl-more h2{font:700 20px/1.1 var(--disp);text-transform:uppercase;letter-spacing:.4px;margin:0 0 12px}
.blog .plist{display:grid;gap:12px}
.blog .pc{display:grid;grid-template-columns:112px minmax(0,1fr);gap:18px;align-items:center;padding:14px;background:var(--panel);border:1px solid var(--line);border-radius:var(--r,14px);box-shadow:var(--shadow);color:var(--txt);text-decoration:none}
.blog .pc:hover{border-color:var(--gold)}
.blog .pc .im{aspect-ratio:1;background:var(--panel2);border-radius:10px}
.blog .pc img{padding:8px}
.blog .pc .im span{position:absolute;inset:0;display:grid;place-items:center;font:800 22px var(--disp);color:var(--muted)}
.blog .pc .k{font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.blog .pc b{display:block;font:700 21px/1.08 var(--disp);text-transform:uppercase;letter-spacing:.3px;margin:6px 0;text-wrap:balance}
.blog .pc .s{display:block;font-size:14px;line-height:1.45;color:var(--muted)}
.blog .bl-empty{padding:26px 20px;background:var(--panel);border:1px dashed var(--line);border-radius:var(--r,14px);color:var(--muted)}
.blog .bl-draft{margin:0 0 16px;padding:10px 14px;border:1px solid var(--gold);border-radius:10px;font:600 12px var(--mono);letter-spacing:.06em;color:var(--gold)}
@media (max-width:640px){
  .blog .hero a{grid-template-columns:minmax(0,1fr);gap:14px;padding:14px}
  .blog .hero .im{aspect-ratio:4/3}
  .blog .hero b{font-size:18px}.blog .hero .p{font-size:21px}
  .blog .pc{grid-template-columns:76px minmax(0,1fr);gap:12px;padding:12px}
  .blog .pc b{font-size:18px}
  .blog .prose p{font-size:16px}
  .blog .cgrid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (prefers-reduced-motion:reduce){.blog .cc:hover{transform:none}}
/* "From the blog" on a post: the homepage's row (index.html .bstrip), sized for the article column */
.bl-row{margin:34px 0 8px}
.bstrip{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);gap:12px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;list-style:none;margin:0;padding:2px 2px 6px}
.bstrip>li{display:flex;min-width:0;scroll-snap-align:start}
.bstrip a{flex:1;min-width:0;display:grid;grid-template-columns:64px minmax(0,1fr);gap:12px;align-items:start;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--panel);color:inherit;text-decoration:none;transition:border-color .2s ease}
.bstrip a:hover{border-color:var(--muted)}
.bstrip a:hover b{color:var(--gold)}
.bstrip-im{display:grid;place-items:center;width:64px;aspect-ratio:4/5;border-radius:8px;background:var(--panel2);overflow:hidden;font:700 13px var(--mono);color:var(--muted)}
.bstrip-im img{width:100%;height:100%;object-fit:contain;padding:3px}
.bstrip-k{display:block;font:600 10.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}
.bstrip b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px;line-height:1.35;font-weight:600}
.bstrip-s{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:4px;font-size:12.5px;line-height:1.45;color:var(--muted)}
`;

const crumbsHtml = list => [['The Index', '/'], ...list].map(([t, h], i, a) =>
  i === a.length - 1 ? `<b>${esc(t)}</b>` : `<a href="${esc(h)}">${esc(t)}</a>`).join(' &nbsp;/&nbsp; ');
function page({ title, desc, canonical, ogType = 'website', ogImage = '', head = '', crumbs, main }) {
  const fill = { TITLE: esc(title), DESC: esc(desc), CANON: esc(canonical), OGTYPE: ogType, OGIMAGE: esc(ogImage || SITE + '/og-image.png?v=p2b1'),
    HEAD: head, CSS, BODY: '', CRUMBS: crumbs };
  return SH.HEAD.replace(/%%([A-Z]+)%%/g, (m, k) => (k in fill ? fill[k] : m)) + '\n' + main + SH.FOOT.replace('%%SCRIPTS%%', '');
}
const ld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>\n`;
/* an outside link opens a new tab; it's marked sponsored unless the card says it isn't an affiliate link (aff: false) */
const linkAttrs = c => c.ext ? ` target="_blank" rel="noopener${c.aff === false ? '' : ' sponsored'}"` : '';
const isoOf = p => String(p.published_at || p.updated_at || p.created_at || '').slice(0, 10);

function heroHtml(c) {
  return `<figure class="hero${c.box ? ' box' : ''}"><a href="${esc(https(c.href) || '/blog')}"${linkAttrs(c)}>
    <span class="im"><img src="${esc(https(c.img))}" alt="${esc(c.title)}" loading="eager" decoding="async"></span>
    <span><span class="l">${esc(c.label || '')}</span><b>${esc(c.title)}</b><span class="p">${esc(c.price)}</span><span class="m">${esc([c.character, c.note].filter(Boolean).join(' · '))}</span></span>
  </a></figure>`;
}
const cardHtml = c => `<a class="cc" href="${esc(https(c.href) || '/blog')}"${linkAttrs(c)}>${https(c.img) ? `<span class="im"><img src="${esc(https(c.img))}" alt="" loading="lazy" decoding="async"></span>` : ''}
  <span class="l">${esc(c.label || '')}</span><span class="t">${esc([c.character, c.title].filter(Boolean).join(' · '))}</span><span class="p">${esc(c.price)}</span><span class="m">${esc(c.note || '')}</span></a>`;
const postCard = (p, i = 9) => {
  const img = https(((p.cards || []).find(c => https(c.img)) || {}).img);
  return `<a class="pc" href="/blog/${esc(p.slug)}"><span class="im">${img ? `<img src="${esc(img)}" alt="" loading="${i < 3 ? 'eager' : 'lazy'}" decoding="async">` : '<span>PCI</span>'}</span>
  <span><span class="k">${esc(LABEL[p.kind] || 'Blog')} · ${esc(fmtDate(isoOf(p)))}</span><b>${esc(p.title)}</b><span class="s">${esc(p.summary)}</span></span></a>`;
};

/* one post in the "From the blog" row (the homepage's row, index.html loadBlogStrip) */
const shortDay = iso => { const t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z'); if (isNaN(t)) return '';
  const o = { month: 'short', day: 'numeric', timeZone: 'UTC' }; if (new Date(t).getUTCFullYear() !== new Date().getUTCFullYear()) o.year = 'numeric';
  return new Date(t).toLocaleDateString('en-US', o); };
const rowItem = q => {
  const img = https(((q.cards || []).find(c => https(c.img)) || {}).img);
  return `<li><a href="/blog/${esc(q.slug)}"><span class="bstrip-im">${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">` : 'PCI'}</span>` +
    `<span><span class="bstrip-k">${esc(LABEL[q.kind] || 'Blog')} · ${esc(shortDay(isoOf(q)))}</span><b>${esc(q.title)}</b><span class="bstrip-s">${esc(q.summary || '')}</span></span></a></li>`;
};

function renderPost(p, { preview = false, more = [] } = {}) {
  const url = `${SITE}/blog/${p.slug}`;
  const cards = Array.isArray(p.cards) ? p.cards : [];
  const hero = cards.find(c => https(c.img));
  const rest = cards.filter(c => c !== hero);
  const date = isoOf(p) || isoDay(Date.now());
  const head = (preview ? '<meta name="robots" content="noindex">\n' : '') + ld({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BlogPosting', headline: p.title, description: p.summary, url, mainEntityOfPage: url,
        datePublished: p.published_at || undefined, dateModified: p.updated_at || undefined, image: hero ? [hero.img] : undefined,
        author: { '@type': 'Organization', name: 'Pop Card Index', url: SITE + '/' },
        publisher: { '@type': 'Organization', name: 'Pop Card Index', logo: { '@type': 'ImageObject', url: SITE + '/icon-512.png', width: 512, height: 512 } } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Pop Card Index', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: SITE + '/blog' },
        { '@type': 'ListItem', position: 3, name: p.title, item: url }] },
    ],
  });
  const main = `<article class="blog post">
  ${preview ? '<p class="bl-draft">Draft preview — not published. This is how the post will look.</p>' : ''}
  <a class="back" href="/blog">&larr; All posts</a>
  <p class="eyebrow"><i aria-hidden="true"></i>${esc(LABEL[p.kind] || 'Blog')} · <time datetime="${esc(date)}">${esc(fmtDate(date))}</time></p>
  <h1>${esc(p.title)}</h1>
  <p class="lede">${esc(p.summary)}</p>
  ${hero ? heroHtml(hero) : ''}
  <div class="prose">
${(p.body || []).map(s => (s.heading ? `    <h2>${esc(s.heading)}</h2>\n` : '') + (s.paragraphs || []).map(x => `    <p>${esc(x)}</p>`).join('\n')).join('\n')}
  </div>
  ${rest.length ? `<section class="cards" aria-labelledby="bl-cards"><h2 id="bl-cards">Cards in this story</h2><div class="cgrid">${rest.map(cardHtml).join('')}</div></section>` : ''}
  ${cards.some(c => c.ext) ? '<p class="bl-fine">' + (cards.some(c => c.ext && c.aff !== false) ? 'Links to eBay are affiliate links: Pop Card Index may earn a commission. ' : '') + 'Listing prices are asking prices or current bids when this was written.</p>' : ''}
  ${more.length ? `<section class="bl-row" aria-labelledby="bl-more"><div class="sec-h"><h2 id="bl-more">From the blog</h2><a class="more" href="/blog">All posts &rarr;</a></div><ul class="bstrip" role="list">${more.map(rowItem).join('')}</ul></section>` : ''}
  <div data-nl-signup></div>
</article>`;
  return page({ title: p.title + ' | Pop Card Index', desc: p.summary, canonical: url, ogType: 'article', ogImage: hero ? https(hero.img) : '',
    head, crumbs: crumbsHtml([['Blog', '/blog'], [p.title, '']]), main });
}

function renderIndex(posts) {
  const head = `<link rel="alternate" type="application/rss+xml" title="Pop Card Index blog" href="${SITE}/blog/feed.xml">\n` +
    ld({ '@context': 'https://schema.org', '@type': 'Blog', name: 'Pop Card Index blog', url: SITE + '/blog',
      blogPost: posts.slice(0, 20).map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}`, datePublished: p.published_at })) });
  const main = `<section class="blog bindex">
  <p class="eyebrow"><i aria-hidden="true"></i>Pop Card Index</p>
  <h1>The Index blog</h1>
  <p class="lede">Big sales and new records in Star Wars, Marvel, Disney and Lorcana cards, the week’s top results, fresh one-of-ones and autographs on eBay, and new releases — from the Index’s verified data.</p>
  ${posts.length ? `<div class="plist">${posts.map(postCard).join('')}</div>` : '<p class="bl-empty">The first posts are on their way. Follow along in the Friday email below.</p>'}
  <p class="bl-fine"><a href="/blog/feed.xml">RSS feed</a></p>
  <div data-nl-signup></div>
</section>`;
  return page({ title: 'Pop Card Index Blog — Big Sales, Records & New Releases',
    desc: 'Pop-culture card market news from Pop Card Index: big sales and new records in Star Wars, Marvel, Disney and Lorcana cards, the weekly roundup, fresh 1/1s and autographs on eBay, and new releases.',
    canonical: SITE + '/blog', head, crumbs: crumbsHtml([['Blog', '']]), main });
}

const rfc822 = iso => new Date(iso).toUTCString();
function renderFeed(posts) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Pop Card Index blog</title><link>${SITE}/blog</link>
<description>Big sales, new records, fresh 1/1s and new releases in pop-culture cards.</description><language>en-us</language>
<atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml"/>
${posts.map(p => `<item><title>${esc(p.title)}</title><link>${SITE}/blog/${esc(p.slug)}</link><guid isPermaLink="true">${SITE}/blog/${esc(p.slug)}</guid><pubDate>${rfc822(p.published_at)}</pubDate><description>${esc(p.summary)}</description></item>`).join('\n')}
</channel></rss>
`;
}
function renderSitemap(posts) {
  const last = posts[0] ? String(posts[0].updated_at || posts[0].published_at).slice(0, 10) : isoDay(Date.now());
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${SITE}/blog</loc><lastmod>${last}</lastmod></url>
${posts.map(p => `<url><loc>${SITE}/blog/${esc(p.slug)}</loc><lastmod>${String(p.updated_at || p.published_at).slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>
`;
}
function renderMissing() {
  return page({ title: 'Post not found | Pop Card Index', desc: 'This blog post is not available.', canonical: SITE + '/blog', head: '<meta name="robots" content="noindex">\n',
    crumbs: crumbsHtml([['Blog', '/blog'], ['Not found', '']]),
    main: '<section class="blog"><a class="back" href="/blog">&larr; All posts</a><h1>Post not found</h1><p class="lede">It may have been taken down or never published.</p></section>' });
}

// ---------- requests ---------------------------------------------------------------------------------
const PUBLIC_CACHE = 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400';
async function handlePublic(req, res) {
  const q = req.query || {};
  try {
    if (q.blog === 'feed' || q.blog === 'sitemap') {
      const posts = await published(q.blog === 'feed' ? 30 : 500);
      res.setHeader('Content-Type', (q.blog === 'feed' ? 'application/rss+xml' : 'application/xml') + '; charset=utf-8');
      res.setHeader('Cache-Control', PUBLIC_CACHE);
      res.status(200).send(q.blog === 'feed' ? renderFeed(posts) : renderSitemap(posts));
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (q.blog === 'post') {
      const slug = String(q.slug || '').toLowerCase();
      const post = /^[a-z0-9-]{1,100}$/.test(slug) ? await bySlug(slug) : null;
      if (!post) { res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60'); res.status(404).send(renderMissing()); return; }
      const more = (await published(4).catch(() => [])).filter(p => p.slug !== post.slug).slice(0, 3);
      res.setHeader('Cache-Control', PUBLIC_CACHE);
      res.status(200).send(renderPost(post, { more }));
      return;
    }
    res.setHeader('Cache-Control', PUBLIC_CACHE);
    res.status(200).send(renderIndex(await published(60)));
  } catch (e) {
    console.error('blog:', e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    res.status(500).send('<!doctype html><title>Pop Card Index blog</title><p style="font-family:sans-serif;padding:40px">The blog is unavailable right now. <a href="/">Back to the Index</a></p>');
  }
}

/* /admin's Preview: the draft rendered as the post page, read with the passphrase the page sends */
async function handlePreview(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const b = (req.body && typeof req.body === 'object') ? req.body : {};
  const id = parseInt(b.id, 10), secret = String(b.secret || '').trim();
  if (!secret || !(id > 0)) { res.status(400).json({ error: 'Which post, and the passphrase?' }); return; }
  try {
    const post = await rpc('pop_blog_admin', { p_secret: secret, p_action: 'get', p_id: id });
    res.status(200).json({ html: renderPost(post, { preview: true }) });
  } catch (e) {
    const bad = /unauthorized/i.test(e.message);
    if (bad) await new Promise(r => setTimeout(r, 600));
    res.status(bad ? 401 : 400).json({ error: bad ? 'wrong passphrase' : String(e.message || e) });
  }
}

module.exports = { SITE, LABEL, handlePublic, handlePreview, renderPost, renderIndex, renderFeed, renderSitemap, renderMissing, published, bySlug, fmtDate };
