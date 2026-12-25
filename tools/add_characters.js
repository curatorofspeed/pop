#!/usr/bin/env node
/* Picks the characters to track from the set checklists -> tools/data/characters.json

     node tools/add_characters.js

   Rule (Dec 2026): every character with a base card in at least two set checklists of their franchise
   (Lorcana sets excluded: Lorcana entries on the Index are single cards). The original 24 live in
   hub.html's seed; these are added on top by build_data.js. Re-running keeps every id already in the file
   and only adds newcomers, so links and saved collections stay put. Then run tools/build.sh. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(__dirname, 'data', 'characters.json');
const raw = fs.readFileSync(path.join(root, 'index-data.js'), 'utf8');
const D = JSON.parse(raw.slice(raw.indexOf('=') + 1).trim().replace(/;\s*$/, ''));
const prev = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : [];
const seedIds = new Set(D.drivers.filter(d => !prev.some(p => p.id === d.id)).map(d => d.id));
const seedNames = new Set(D.drivers.filter(d => seedIds.has(d.id)).map(d => d.name.split(/\s+[\u2014\u2013]\s+/)[0].toLowerCase()));

/* the same person under two checklist names */
const MERGE = { 'maul': 'Darth Maul' };
const PIXAR = new Set(['woody', 'jessie', 'hamm', 'rex', 'slinky dog', 'mike wazowski', 'sulley', 'nemo', 'dory', 'remy', 'carl fredricksen',
  'russell', 'joy', 'sadness', 'anger', 'joe gardner', '22', 'miguel', 'luca paguro', 'alberto scorfano', 'eve', 'wall-e', 'violet parr',
  'jack-jack parr', 'mr. incredible', 'elastigirl', 'merida', 'mater', 'ember', 'elio', 'bo peep', 'forky']);
const TEAM = { disney: 'Disney', pixar: 'Pixar', marvel: 'Marvel', starwars: 'Star Wars' };
const SMALL = new Set(['the', 'of', 'and', 'a', 'in']);

const tidy = n => n.trim().split(/\s+/).map((w, i) => i && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w).join(' ');
const slug = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function abbr(n) {
  const w = n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(x => !SMALL.has(x.toLowerCase()));
  const a = w.length > 1 ? (w[0][0] + w[w.length - 1].slice(0, 2)) : w[0].slice(0, 3);
  return a.toUpperCase().padEnd(3, 'X').slice(0, 3);
}
function color(n) {   // a stand-in for a newcomer (hue from the name): give them their own colour in characters.json by hand
  let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const s = .55, l = .45, k = x => (x + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = x => Math.round(255 * (l - a * Math.max(-1, Math.min(k(x) - 3, 9 - k(x), 1)))).toString(16).padStart(2, '0');
  return '#' + f(0) + f(8) + f(4);
}

const sets = fs.readdirSync(path.join(__dirname, 'data', 'sets')).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'sets', f), 'utf8')))
  .map(s => (s.franchises = s.franchises || [s.franchise], s)).filter(s => !s.franchises.includes('lorcana'));
const group = s => s.franchises.includes('starwars') ? 'starwars' : s.franchises.includes('marvel') ? 'marvel' : 'disney';
const seen = {};
for (const s of sets) for (const sec of s.sections) {
  if (sec.kind !== 'base') continue;
  for (const c of sec.cards) {
    let name = tidy(c.name);
    if (MERGE[name.toLowerCase()]) name = MERGE[name.toLowerCase()];
    const k = group(s) + '|' + name.toLowerCase();
    const e = seen[k] || (seen[k] = { g: group(s), names: {}, sets: new Set() });
    e.names[name] = (e.names[name] || 0) + 1;
    e.sets.add(s.slug);
  }
}
const picked = Object.values(seen).filter(e => e.sets.size >= 2).map(e => {
  const name = Object.entries(e.names).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0][0];
  const tier = e.g === 'disney' && PIXAR.has(name.toLowerCase()) ? 'pixar' : e.g;
  return { name, tier };
}).filter(x => !seedNames.has(x.name.toLowerCase()));

/* ids: the name's slug; a name in two franchises ("Beast") gets the franchise added to both */
const dupe = {}; picked.forEach(x => { const k = slug(x.name); dupe[k] = (dupe[k] || 0) + 1; });
const byKey = Object.fromEntries(prev.map(p => [p.tier + '|' + p.name.toLowerCase(), p]));
const result = prev.slice();
let added = 0;
for (const x of picked.sort((a, b) => a.tier.localeCompare(b.tier) || a.name.localeCompare(b.name))) {
  if (byKey[x.tier + '|' + x.name.toLowerCase()]) continue;
  let id = slug(x.name) + (dupe[slug(x.name)] > 1 ? '-' + x.tier : '');
  if (seedIds.has(id) || result.some(r => r.id === id)) id += '-' + x.tier;
  result.push({ id, name: x.name, abbr: abbr(x.name), team: TEAM[x.tier], tier: x.tier, color: color(x.name), checklist: id + '-card-checklist' });
  added++;
}
fs.writeFileSync(out, JSON.stringify(result, null, 1) + '\n');
const by = {}; result.forEach(r => by[r.tier] = (by[r.tier] || 0) + 1);
console.log(`characters.json: ${result.length} characters (${added} new) ` + JSON.stringify(by));
