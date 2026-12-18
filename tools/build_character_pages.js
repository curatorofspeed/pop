#!/usr/bin/env node
/* Collection checklist pages for the characters in tools/data/characters.json, from
   tools/templates/character-checklist.html (the original pages' layout and tracker script, no cards).

     node tools/build_character_pages.js [--force]

   Writes <id>-card-checklist.html for each character that has no page yet (--force rewrites them all).
   The cards come in afterwards: tools/build_sets.js fills each page from the set checklists. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const force = process.argv.includes('--force');
const tpl = fs.readFileSync(path.join(__dirname, 'templates', 'character-checklist.html'), 'utf8');
const chars = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'characters.json'), 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let made = 0;
for (const c of chars) {
  const file = path.join(root, c.checklist + '.html');
  if (fs.existsSync(file) && !force) continue;
  const html = tpl.replace(/\{\{NAME_UPPER\}\}/g, esc(c.name.toUpperCase())).replace(/\{\{NAME\}\}/g, esc(c.name))
    .replace(/\{\{SLUG\}\}/g, c.checklist).replace(/\{\{ID\}\}/g, c.id).replace(/\{\{ABBR\}\}/g, esc(c.abbr))
    .replace(/\{\{COLOR\}\}/g, c.color).replace(/\{\{TEAM\}\}/g, esc(c.team));
  fs.writeFileSync(file, html);
  made++;
}
console.log(`character pages: ${made} written, ${chars.length - made} already there`);
