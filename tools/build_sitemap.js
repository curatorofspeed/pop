#!/usr/bin/env node
/* sitemap.xml: every public page of the site, for Google Search Console. The blog keeps its own sitemap
   (/blog/sitemap.xml, rendered from the posts by api/_blog.js); robots.txt lists both.

     node tools/build_sitemap.js        (tools/build.sh runs it last, once every page is written)

   Pages: the homepage, /sets and every set page, every character checklist, /privacy and /newsletter (the
   current issue, built on request: no date). The addresses are the pages' canonical ones (www, clean URLs
   as vercel.json serves them). <lastmod> is the day a page's file last changed: tools/data/sitemap-dates.json
   keeps each file's hash and that day, so a rebuild that leaves a page as it was keeps its date (the first
   time a file is seen, the date of its last commit, or today if it has changes not yet committed).
   admin.html and hub.html are noindex and left out. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const SITE = 'https://www.popcardindex.com';
const STATE = path.join(__dirname, 'data', 'sitemap-dates.json');
const raw = fs.readFileSync(path.join(root, 'index-data.js'), 'utf8');
const D = JSON.parse(raw.slice(raw.indexOf('=') + 1).trim().replace(/;\s*$/, ''));

const today = new Date().toLocaleDateString('en-CA');   /* YYYY-MM-DD, this machine's day */
const git = args => { try { return execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return ''; } };
const dirty = new Set(git(['status', '--porcelain']).split('\n').filter(Boolean).map(l => l.slice(3).trim()));

const setSlugs = fs.readdirSync(path.join(root, 'sets')).filter(f => f.endsWith('.html') && f !== 'index.html').map(f => f.slice(0, -5)).sort();
const checklists = [...new Set(Object.values(D.checklistPages || {}))].sort();
const pages = [
  { loc: '/', file: 'index.html' },
  { loc: '/sets', file: 'sets/index.html' },
  ...setSlugs.map(s => ({ loc: '/sets/' + s, file: 'sets/' + s + '.html' })),
  ...checklists.map(s => ({ loc: '/' + s, file: s + '.html' })),
  { loc: '/privacy', file: 'privacy.html' },
  { loc: '/newsletter', file: null }
];

const prev = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
const state = {};
for (const p of pages) {
  if (!p.file) continue;
  const abs = path.join(root, p.file);
  if (!fs.existsSync(abs)) throw new Error('sitemap: no file for ' + p.loc + ' (' + p.file + ')');
  const h = crypto.createHash('sha1').update(fs.readFileSync(abs)).digest('hex').slice(0, 16);
  const was = prev[p.file];
  p.lastmod = was && was.h === h ? was.d
    : was ? today
    : dirty.has(p.file) ? today : (git(['log', '-1', '--format=%cs', '--', p.file]) || today);
  state[p.file] = { h, d: p.lastmod };
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  pages.map(p => '<url><loc>' + esc(SITE + (p.loc === '/' ? '/' : p.loc)) + '</loc>' + (p.lastmod ? '<lastmod>' + p.lastmod + '</lastmod>' : '') + '</url>').join('\n') +
  '\n</urlset>\n';
fs.writeFileSync(path.join(root, 'sitemap.xml'), xml);
/* keys in order (an array replacer would also drop each entry's h and d) */
const out = JSON.stringify(Object.fromEntries(Object.keys(state).sort().map(k => [k, state[k]])), null, 1) + '\n';
if (!fs.existsSync(STATE) || fs.readFileSync(STATE, 'utf8') !== out) fs.writeFileSync(STATE, out);
const changed = pages.filter(p => p.file && (!prev[p.file] || prev[p.file].h !== state[p.file].h)).length;
console.log(`sitemap.xml: ${pages.length} pages (${setSlugs.length} sets, ${checklists.length} checklists), ${changed} new or changed since the last build`);
