/* =============================================================================
   tools/build_releases.js — releases-data.js: what the homepage's Release
   calendar (releases.js) knows about each release before any sale or live lot
   arrives. Run by tools/build.sh after the set pages and index-data.js.

     tools/data/releases.json   its words, its colour, and its sales rule when it has no set page
     tools/data/sets/*.json     how many cards, signers and sketch artists; its published odds
     tools/data/set_rules.json  the set pages' own sales rules (tools/build_sets.js)
     img/sets/<slug>.webp       its box, and the box's shape

   To add a release: one entry in RACES (hub.html), one line in releases.json,
   then tools/build.sh.
   ============================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { siteData } = require('./set-market.js');

const ROOT = path.join(__dirname, '..'), at = (...p) => path.join(ROOT, ...p);
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const D = siteData(), WORDS = read(at('tools', 'data', 'releases.json')), RULES = read(at('tools', 'data', 'set_rules.json')), CHARS = read(at('tools', 'data', 'set_characters.json'));
const LIGHT = { 'Star Wars': '#e9c46a', Marvel: '#d95b5b', Disney: '#6f9be8', Lorcana: '#a78bdc' };
const lineOf = n => /star wars/i.test(n) ? 'Star Wars' : /lorcana/i.test(n) ? 'Lorcana' : /marvel|spider-man|x-men|avengers|deadpool|fantastic four/i.test(n) ? 'Marvel' : /disney|pixar/i.test(n) ? 'Disney' : '';

/* a WebP's width and height, from its header */
function webp(file) {
  const b = fs.readFileSync(file), k = b.toString('latin1', 12, 16);
  if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (k === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  throw new Error('not a WebP: ' + file);
}

/* published odds ("1:1,056") as packs to open for one card; several kinds together are their rates added up */
const packs = v => { const m = String(v || '').match(/^(\d+):([\d,]+)$/); return m ? +m[2].replace(/,/g, '') / +m[1] : 0; };
function oddsRows(set, pack) {
  const rows = [];
  set.sections.forEach(s => (s.parallels || []).forEach(p => { const n = packs((p.odds || {})[pack]); if (n) rows.push({ n, kind: s.kind, section: s.name, one: !!p.oneOfOne }); }));
  ((set.sketch || {}).odds || []).forEach(p => { const n = packs((p.odds || {})[pack]); if (n) rows.push({ n, kind: 'sketch', section: 'Sketch', one: false }); });
  return rows;
}
const is = q => r => (!q.kind || r.kind === q.kind) && (!q.section || r.section.startsWith(q.section)) && (!q.one || r.one);
const oneIn = (rows, q) => { const l = rows.filter(is(q)); return l.length ? 1 / l.reduce((a, r) => a + 1 / r.n, 0) : 0; };
const need = (n, what) => { if (!n) throw new Error('releases.json: no published odds for ' + what); return Math.round(n * 100) / 100; };

const out = {}, plainLine = [];
const ids = new Set(D.releases.map(r => r.id));
Object.keys(WORDS).filter(k => k !== '_about' && !ids.has(k)).forEach(k => { throw new Error('releases.json: ' + k + ' is not on the calendar (RACES in hub.html)'); });
for (const r of D.releases) {
  const w = WORDS[r.id] || {}, set = r.set ? read(at('tools', 'data', 'sets', r.set + '.json')) : null;
  if (!WORDS[r.id]) plainLine.push(r.id);
  const line = w.line || lineOf(r.name), o = { nick: w.nick || r.short.replace(/^Lorcana · /, ''), line, light: w.light || LIGHT[line] || '#8a968f' };
  if (w.hook) o.hook = w.hook;
  if (set && w.match) throw new Error('releases.json: ' + r.id + ' has a set page, so its sales rule belongs in set-match.json');
  o.match = set ? RULES[r.set] : w.match ? Object.assign({}, w.match, { from: new Date(Date.parse(r.date + 'T12:00:00Z') - 30 * 864e5).toISOString().slice(0, 10) }) : null;
  if (!o.match) console.warn('releases: ' + r.id + ' has no sales rule, so no sale or lot will count for it');
  const art = (r.set || r.art) && at('img', 'sets', (r.set || r.art) + '.webp');   // its set page's picture, or RACES' "art" without one
  if (art && fs.existsSync(art)) o.box = webp(art);
  else o.letters = w.letters || o.nick.split(' ');
  if (set) {
    const cards = k => set.sections.filter(s => !k || s.kind === k).reduce((n, s) => n + s.cards.length, 0), names = new Set();
    set.sections.filter(s => s.kind === 'auto').forEach(s => s.cards.forEach(c => (c.signers && c.signers.length ? c.signers.map(x => x.name) : String(c.name).split(/\s+\/\s+/)).forEach(n => names.add(n.trim()))));
    o.cards = cards(); if (names.size) o.signers = names.size;
    if ((set.sketch || {}).artists) o.artists = set.sketch.artists;
    o.chars = (CHARS[r.set] || []).length;
    const rarity = line === 'Lorcana' && String(set.about).match(/(\d+) (Commons|Uncommons|Rares|Super Rares|Legendaries|Epics|Enchanted|Iconic)/g);
    if (rarity) o.rarity = rarity.map(x => { const m = x.match(/^(\d+) (.*)$/); return [m[2], +m[1]]; });
    if (w.ladder) { const [pack, ...l] = w.ladder, rows = oddsRows(set, pack); o.ladder = { pack, rungs: l.map(([t, q]) => [t, need(oneIn(rows, q), r.id + ', ' + t)]) }; }
    if (w.odds) o.odds = { what: w.odds.what, when: w.odds.when, pack: w.odds.pack, n: need(oneIn(oddsRows(set, w.odds.pack), w.odds), r.id + ', ' + w.odds.what) };
  }
  if (w.before) o.before = w.before;
  out[r.id] = o;
}
fs.writeFileSync(at('releases-data.js'), '/* Generated by tools/build_releases.js -- do not edit; change tools/data/releases.json or the set data and rerun tools/build.sh. */\nwindow.POPCI_RELEASES=' + JSON.stringify(out) + ';\n');
console.log('releases-data.js: ' + D.releases.length + ' releases, ' + Object.values(out).filter(o => o.box).length + ' with box art' + (plainLine.length ? '; without a line in releases.json: ' + plainLine.join(', ') : ''));
module.exports = out;
