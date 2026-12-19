#!/usr/bin/env node
/* Every character's checklist page (<name>-card-checklist.html, one per character in index-data.js),
   in the homepage shell and F1 Card Index's driver checklist layout (tools/character-page.js, parts in
   tools/templates/character-checklist.html).

     node tools/build_character_pages.js        (tools/build.sh runs it before tools/build_sets.js)

   Each page is rebuilt from: the character (index-data.js), its sales for the photo rail and Top values
   (the homepage's own sale list — api/_issue.js siteSales, the newsletter's copy of index.html's
   mergeTop10 + buildSales — so every sale links to a sale page that exists), the original pages' own
   sections (tools/data/checklist-hand.json) and the set sections tools/build_sets.js put in last time
   (kept until build_sets.js replaces them). */
const fs = require('fs');
const path = require('path');
const CP = require('./character-page');
const SM = require('./set-market');
const ISSUE = require('../api/_issue');

const root = path.join(__dirname, '..');

(async () => {
  const D = SM.siteData();
  const { sales } = ISSUE.siteSales(D, await ISSUE.dbRows(D));
  /* in the templates' shape; k = the homepage's sale-page key when there is no link (card|price|date) */
  const byChar = {};
  for (const s of sales) (byChar[s.d.id] || (byChar[s.d.id] = [])).push(Object.assign(
    { d: s.d.id, t: s.card, p: s.price, dt: s.date, img: s.img || '', u: s.url || '', src: s.source || '', g: s.grade || '' },
    s.url ? {} : { k: s.card + '|' + s.price + '|' + s.date }));
  let n = 0, rows = 0;
  for (const d of D.drivers) {
    const slug = D.checklistPages[d.id];
    if (!slug) { console.warn('no checklist page for ' + d.id); continue; }
    const file = path.join(root, slug + '.html');
    const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const all = byChar[d.id] || [];   /* highest price first, as the homepage sorts them */
    const page = CP.render(d, slug, { sets: CP.markedSets(old).join('') + (CP.HAND[slug] || ''), top: all.slice(0, 10), count: all.length, campid: D.ebayCampid });
    fs.writeFileSync(file, page.html);
    n++; rows += page.nVar;
  }
  console.log(`character pages: ${n} written, ${rows.toLocaleString('en-US')} variations`);
})().catch(e => { console.error(e); process.exit(1); });
