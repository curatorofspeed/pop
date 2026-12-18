// =============================================================================
//  api/_match.js  —  which Index character a listing title is about
// -----------------------------------------------------------------------------
//  A line-for-line port of the Assigner in tools/fetch_sales.py, the matcher that put every sale on
//  the Index on its character, reading the same rules (api/_rules.json, written by
//  tools/export_live_rules.py). tools/check_live_match.js runs both over thousands of real titles and
//  fails on any difference, so keep the two in step.
//
//  classify(title) -> { id, named } for a card that belongs to one character, or { drop: reason }:
//    junk      lots, sealed product, customs, comics...
//    nobody    no tracked character named (with their franchise somewhere else in the title)
//    ensemble  a card made for a group (triple autographs, autograph books, three or more characters)
// =============================================================================

const R = require('./_rules.json');

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rx = p => new RegExp(p, 'i');
const baseName = n => n.split(/\s+[\u2014\u2013]\s+/)[0].trim();
const SHORT_22 = /(?<=#)\s*22\b|(?<![\w#/])22(?=\s+(?:Soul|Pixar|Disney))/g;

const JUNK = rx(R.junk), COMIC = rx(R.comic), ENSEMBLE = rx(R.ensemble);
const MASK = R.mask.map(m => new RegExp(m, 'gi'));
const SPECIAL = Object.entries(R.special).map(([id, pats]) => ({ id, pats: pats.map(rx) }));

const cands = [];
for (const d of R.characters) {
  if (!R.evidence[d.tier]) continue;          // Lorcana single cards, films, stars: SPECIAL rules
  const words = [baseName(d.name)].concat(R.aliases[d.id] || [], R.actors[d.id] || []);
  const short = words.every(w => w.length <= 2 || /^\d+$/.test(w));
  const sorted = words.slice().sort((a, b) => b.length - a.length);
  cands.push({
    d, short,
    // a plain text search first: a name the title doesn't contain can't match, so its patterns are skipped
    lc: short ? ['22'] : sorted.map(w => w.toLowerCase()),
    re: new RegExp('(?<![A-Za-z0-9])(?:' + sorted.map(esc).join('|') + ')(?![A-Za-z0-9])', 'gi'),
    ex: R.exclude[d.id] ? rx(R.exclude[d.id]) : null,
    need: R.needs[d.id] ? rx(R.needs[d.id]) : null,
    ev: rx(R.evidence[d.tier]), no: rx(R.not_in[d.tier]),
  });
}

function spansOf(re, s) {
  const out = [];
  for (const m of s.matchAll(re)) out.push([m.index, m.index + m[0].length]);
  return out;
}

function hitsOf(title) {
  const hits = [];
  const tl = title.toLowerCase();
  for (const c of cands) {
    if (!c.lc.some(w => tl.includes(w))) continue;
    if (c.no.test(title)) continue;
    if (c.ex && c.ex.test(title)) continue;
    const spans = spansOf(c.short ? SHORT_22 : c.re, title);
    if (!spans.length) continue;
    // the franchise evidence has to be somewhere other than the name itself ("Hulk Hogan")
    let rest = title;
    for (const [a, b] of spans) rest = rest.slice(0, a) + ' '.repeat(b - a) + rest.slice(b);
    if (!c.ev.test(rest) || (c.need && !c.need.test(rest))) continue;
    hits.push([c, spans]);
  }
  // a name inside a longer tracked name's match doesn't count
  const keep = [];
  for (const [c, spans] of hits) {
    const own = spans.filter(s => !hits.some(([o, os]) => o !== c &&
      os.some(t => t[0] <= s[0] && s[1] <= t[1] && (t[1] - t[0]) > (s[1] - s[0]))));
    if (own.length) keep.push([c, own]);
  }
  return keep;
}

function assign(title) {
  let hits = hitsOf(title);
  if (!hits.length) return { d: null, named: [] };
  let masked = title;
  for (const m of MASK) masked = masked.replace(m, x => ' '.repeat(x.length));
  if (masked !== title) {
    const mh = hitsOf(masked);
    // with the set and film titles blanked out, who is left is the card's subject; if nobody is, the only
    // name was the set's ("The Mandalorian Beskar Edition ... Uncertain Negotiation") and the card is nobody's
    const mine = hits.filter(([, spans]) => spans.some(([a, b]) => masked.slice(a, b).trim()));
    hits = mh.length ? mh : mine;
  }
  if (!hits.length) return { d: null, named: [] };
  let last = hits[0], end = Math.max(...hits[0][1].map(s => s[1]));
  for (const h of hits.slice(1)) {
    const e = Math.max(...h[1].map(s => s[1]));
    if (e > end) { last = h; end = e; }
  }
  return { d: last[0].d, named: hits.map(h => h[0].d.id) };
}

function classify(title) {
  const t = String(title || '');
  if (JUNK.test(t) || COMIC.test(t)) return { drop: 'junk' };
  const sp = SPECIAL.find(s => s.pats.every(p => p.test(t)));
  if (sp) return ENSEMBLE.test(t) ? { drop: 'ensemble' } : { id: sp.id, named: [sp.id] };
  const { d, named } = assign(t);
  if (!d) return { drop: 'nobody' };
  if (named.length >= 3 || ENSEMBLE.test(t)) return { drop: 'ensemble' };
  return { id: d.id, named };
}

module.exports = { classify, assign, characters: R.characters };
