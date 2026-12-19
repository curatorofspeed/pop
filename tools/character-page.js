/* Pop Card Index — a character checklist page (<name>-card-checklist.html) in the homepage shell and the
   layout of F1 Card Index's driver checklists: header (eyebrow, facts, Market board, progress + spectrum),
   photo rail (top-sale photos, Shop on eBay), tabs (Checklist, Top values, Grail board).

   The checklist itself is the sets' HTML: each set is a <section class="set"> of cards and .row
   variations (data-k = "<set>|<card · parallel>", the key a tick is saved under). The 24 original
   pages' own sections live in tools/data/checklist-hand.json; the sets with a full set checklist are
   put in by tools/build_sets.js between <!--set:<slug>--> markers. finish() derives the rest from the
   rows: the spectrum, the grail board (1/1s and /5 or rarer), the facts and the variation count.

   Used by tools/build_character_pages.js (every page) and tools/build_sets.js (the set sections). */
const fs = require('fs');
const path = require('path');
const SHELL = require('./site-shell');
const PARTS = require('./page-parts');
const T = require('../sets/market.js');

const SITE = 'https://www.popcardindex.com';
const SETS_OPEN = '<div id="sets" data-tab="list">', SETS_CLOSE = '</div><!--/sets-->';
const SPEC_OPEN = '<div id="spectrum" aria-hidden="true">', SPEC_CLOSE = '</div><!--/spectrum-->';
const GRAIL_OPEN = '<div id="graillist">', GRAIL_CLOSE = '</div><!--/graillist-->';
const FACTS_OPEN = '<ul class="sp-facts" id="ckFacts">', FACTS_CLOSE = '</ul><!--/facts-->';

const tplAll = fs.readFileSync(path.join(__dirname, 'templates', 'character-checklist.html'), 'utf8');
const part = n => {
  const tag = '<!--CK:' + n + '-->', a = tplAll.indexOf(tag);
  if (a < 0) throw new Error('character-checklist.html: no ' + tag);
  const b = tplAll.indexOf('<!--CK:', a + tag.length);
  return tplAll.slice(a + tag.length, b < 0 ? undefined : b).replace(/^\n/, '').replace(/\n$/, '');
};
const TPL = { css: part('CSS'), body: part('BODY'), script: part('SCRIPT') };
const HAND = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'checklist-hand.json'), 'utf8'));

const h = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const baseName = n => String(n || '').split(/\s+[\u2014\u2013]\s+/)[0].trim();
/* the eyebrow's franchise; the film franchises and the two stars show their own name ("Harry Potter", "Entertainment") */
const FRANCHISE = { starwars: 'Star Wars', marvel: 'Marvel', disney: 'Disney', pixar: 'Disney · Pixar', lorcana: 'Disney Lorcana' };

/* ---------- colour: the character's colour as the accent, text in it readable on either theme ---------- */
const hexRgb = hex => { const n = parseInt(String(hex).replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgbHex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const lum = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/* mix the colour toward black (light theme) or white (dark theme) until small text in it reads at 4.5:1 on
   every panel it sits on */
function readable(hex, bgs, toward) {
  const c = hexRgb(hex);
  for (let t = 0; t <= 1.0001; t += .02) {
    const m = c.map((v, i) => v + (toward[i] - v) * t);
    if (bgs.every(bg => contrast(m, hexRgb(bg)) >= 4.6)) return rgbHex(m);
  }
  return rgbHex(toward);
}
/* light theme panels: #ffffff, #f4f7f6 (+ the 10% tint of an owned row); tron: #04121b, #071a24, #020c12 */
const txLight = hex => readable(hex, ['#ffffff', '#f4f7f6', '#e9eeec'], [0, 0, 0]);
const txDark = hex => readable(hex, ['#04121b', '#071a24', '#0b2430'], [255, 255, 255]);
const inkOn = hex => lum(hexRgb(hex)) > .179 ? '#04211d' : '#ffffff';

/* ---------- the Shop on eBay panel (F1 Card Index's driver panel, for a character) ---------- */
function eshop(d, campid) {
  const tag = 'cl-' + d.id, lorcana = d.tier === 'lorcana';
  const fr = { starwars: 'star wars', marvel: 'marvel', disney: '(disney,pixar)', pixar: '(disney,pixar)', lorcana: 'lorcana' }[d.tier] || '';
  const q = (String(d.name).replace(/\s+[\u2014\u2013]\s+/, ' ') + (fr ? ' ' + fr : '')).trim();
  const cat = '&_sacat=' + (lorcana ? '183454' : '183050');
  const url = (qq, params) => 'https://www.ebay.com/sch/i.html?_nkw=' + encodeURIComponent(qq) + params + '&customid=' + encodeURIComponent(tag) +
    (campid ? '&mkevt=1&mkcid=1&mkrid=711-53200-19255-0&campid=' + encodeURIComponent(campid) + '&toolid=10001' : '');
  const tiles = [
    ['Ending soon', 'Auctions closing next', url(q, cat + '&LH_Auction=1&_sop=1')],
    ['Buy It Now', 'Newest listings first', url(q, cat + '&LH_BIN=1&_sop=10')],
    lorcana ? ['Enchanted', 'The rarest version', url(q + ' enchanted', cat)] : ['Autographs', 'Signed ' + baseName(d.name) + ' cards', url(q + ' (auto,autograph,signed)', cat)],
    lorcana ? ['Cold foils', 'Foil copies', url(q + ' foil', cat)] : ['SuperFractors & 1/1s', 'One-of-ones', url(q + ' (superfractor,1/1,padparadscha)', cat)],
    ['Graded', 'PSA, BGS and CGC slabs', url(q + ' (PSA,BGS,CGC)', cat)],
    ['Sold prices', 'What they actually sold for', url(q, cat + '&LH_Sold=1&LH_Complete=1&_sop=13')]
  ];
  return `<div class="eshop"><div class="eshop-h"><b>Shop ${h(baseName(d.name))} on eBay</b><span>Affiliate links · we may earn a commission</span></div><div class="eshop-g">` +
    tiles.map(([t, sub, u]) => `<a class="eshop-t" href="${h(u)}" target="_blank" rel="noopener sponsored"><b>${h(t)}</b><span>${h(sub)}</span><i aria-hidden="true">↗</i></a>`).join('') + `</div></div>`;
}

/* ---------- the parts that come from the checklist itself ---------- */
const between = (s, open, close) => { const a = s.indexOf(open), b = s.indexOf(close, a); if (a < 0 || b < 0) throw new Error('page part missing: ' + open); return [a + open.length, b]; };
const replaceBetween = (s, open, close, html) => { const [a, b] = between(s, open, close); return s.slice(0, a) + html + s.slice(b); };
function rowsOf(setsHtml) {
  const out = [];
  for (const m of setsHtml.matchAll(/<div class="row" data-k="([^"]*)"[^>]*>[\s\S]*?<i class="sw" style="background:([^"]*)"><\/i>[\s\S]*?<span class="pr">([^<]*)<\/span>/g)) {
    const pr = m[3].trim(), run = pr === '1/1' ? 1 : /^\/(\d+)$/.test(pr) ? +RegExp.$1 : 0;
    out.push({ k: m[1], bg: m[2], pr, run });
  }
  return out;
}
function finish(html) {
  const [a, b] = between(html, SETS_OPEN, SETS_CLOSE), setsHtml = html.slice(a, b);
  const rows = rowsOf(setsHtml);
  const nSets = (setsHtml.match(/<section class="set[ "]/g) || []).length;
  if ((setsHtml.match(/<div class="row" /g) || []).length !== rows.length) throw new Error('a checklist row did not parse');
  const spec = rows.map(r => `<i data-k="${r.k}" style="background:${r.bg}"></i>`).join('');
  /* data-k is already escaped for an attribute, so its halves go into the grail card as they are */
  const grails = rows.filter(r => r.run && r.run <= 5).map(r => {
    const i = r.k.indexOf('|'), set = i > -1 ? r.k.slice(0, i) : '', label = i > -1 ? r.k.slice(i + 1) : r.k;
    return `<div class="gr" data-k="${r.k}"><i class="sw" style="background:${r.bg}"></i><span class="t"><b>${label}</b><span>${set} · ${r.pr}</span></span><span class="st">MISSING</span></div>`;
  }).join('') || '<p class="empty">No one-of-ones or /5 parallels on this checklist yet.</p>';
  const nOnes = rows.filter(r => r.run === 1).length;
  const fact = (ic, n, one, many) => `<li><svg aria-hidden="true"><use href="#${ic}"/></svg><b>${n.toLocaleString('en-US')}</b> ${n === 1 ? one : many}</li>`;
  const facts = fact('i-cards', rows.length, 'variation', 'variations') + fact('i-layers', nSets, 'set', 'sets') + (nOnes ? fact('i-ones', nOnes, 'one-of-one', 'one-of-ones') : '');
  html = replaceBetween(html, SPEC_OPEN, SPEC_CLOSE, spec);
  html = replaceBetween(html, GRAIL_OPEN, GRAIL_CLOSE, grails);
  html = replaceBetween(html, FACTS_OPEN, FACTS_CLOSE, facts);
  html = html.replace(/(<b id="rTot">)\d+(<\/b>)/, `$1${rows.length}$2`);
  return { html, nSets, nVar: rows.length, nGrail: rows.filter(r => r.run && r.run <= 5).length, nOnes };
}
/* the set sections tools/build_sets.js put in, from a page in this layout or the one before it */
function markedSets(html) {
  const out = [];
  for (const m of html.matchAll(/<!--set:([a-z0-9-]+)-->([\s\S]*?)<!--\/set:\1-->/g)) {
    if (m[2].indexOf('<section class="set') === 0) out.push(m[0]);
  }
  return out;
}

/* ---------- the page ---------- */
const TOP_H = '66px';   /* the shell's sticky top bar on desktop (the controls sit just under it) */
function render(d, slug, { sets = '', top = [], count = 0, campid = '' } = {}) {
  const name = d.name, full = h(name);
  const lorcana = d.tier === 'lorcana';
  const canonical = `${SITE}/${slug}`;
  const title = lorcana ? `${name} Card Checklist & Collection Tracker | Pop Card Index`
    : `${name} Card Checklist & Collection Tracker — Every Parallel | Pop Card Index`;
  const desc = `Every ${name} card in one checklist: all parallels, inserts, autographs and 1/1s — with a collection tracker and verified record sales.`;
  const who = { name: baseName(name), abbr: d.abbr || '', color: d.color || '', team: d.team || '' };
  const pics = top.filter(s => s.img);
  const pulse = count ? `${count.toLocaleString('en-US')} verified sale${count === 1 ? '' : 's'} on file · record ${T.money(top[0].p)}` : `No verified ${baseName(name)} sales logged yet.`;
  const rep = {
    '{{ACCENT}}': d.color, '{{ACCENT_INK}}': inkOn(d.color), '{{ACCENT_TX}}': txLight(d.color), '{{ACCENT_TX_DARK}}': txDark(d.color), '{{TOP_H}}': TOP_H,
    '{{EYEBROW}}': h('Card checklist · ' + (FRANCHISE[d.tier] || d.team)),
    '{{NAME}}': full, '{{ID}}': h(d.id), '{{SLUG}}': h(slug),
    '{{GALLERY}}': T.charGallery(pics, who),
    '{{ESHOP}}': eshop(d, campid),
    '{{SETS}}': sets,
    '{{PULSE}}': h(pulse),
    '{{TOPVALUES}}': T.topValues(top, who) || '<p class="empty">Sales will show here once they’re logged.</p>'
  };
  const fill = s => { for (const [k, v] of Object.entries(rep)) s = s.split(k).join(v); const left = s.match(/\{\{[A-Z_]+\}\}/); if (left) throw new Error(slug + ': template placeholder not filled: ' + left[0]); return s; };
  const page = SHELL.open({
    title, desc, canonical, css: PARTS.LAYOUT_CSS + fill(TPL.css), current: '/#checklists', bodyAttrs: `data-character="${h(d.id)}"`,
    crumbs: [['Checklists', '/#checklists'], [name, '']],
    jsonld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebPage', name: `${name} Card Checklist & Collection Tracker`, url: canonical, isPartOf: { '@type': 'WebSite', name: 'Pop Card Index', url: SITE + '/' } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Pop Card Index', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Checklists', item: SITE + '/#checklists' },
        { '@type': 'ListItem', position: 3, name, item: canonical }] }] }
  }) + PARTS.ICONS + '\n' + fill(TPL.body) + '\n' + PARTS.VIEWER + '\n' +
    `<script type="application/json" id="ckx">${JSON.stringify({ who: Object.assign({ id: d.id }, who), top: top.slice(0, 10), count }).replace(/</g, '\\u003c')}</script>` +
    SHELL.close({ scripts: [fill(TPL.script), '<script src="/sets/market.js" defer></script>', '<script src="/sets/set-page.js" defer></script>', '<script src="/checklist-page.js" defer></script>'] });
  return finish(page);
}

module.exports = { render, finish, markedSets, HAND, SETS_OPEN, SETS_CLOSE, baseName, txLight, txDark };
