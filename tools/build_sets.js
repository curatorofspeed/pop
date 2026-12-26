#!/usr/bin/env node
/* Set checklists from tools/data/sets/<slug>.json (written by tools/topps_checklist.py):

     node tools/build_sets.js && node tools/build_data.js      (or tools/build.sh)

   1. sets/<slug>.html — the full set checklist (every card, parallel and its odds) in the homepage's
      shell and F1 Card Index's set page layout: header with the market line, photo rail, tabs
      (Parallels, Base cards, Autographs, Relics, Inserts, Characters, Market, Set info), tick-offs.
   2. sets/index.html  — /sets: the sets with what each one's cards sell for, the next release.
   3. each character checklist page (<name>-card-checklist.html) gets a section per set with
      that character's cards × every parallel, between <!--set:<slug>--> markers, so a re-run
      replaces it; tools/character-page.js then rederives the page's spectrum, grail board and facts
      (the page itself is tools/build_character_pages.js, which build.sh runs first).
   The market numbers come from pop_sales (read with the public key) and the hand-entered records,
   matched to a set by tools/data/set-match.json; the pages refresh them live (sets/market.js).
   Run build_data.js afterwards so the homepage links the new pages. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dataDir = path.join(__dirname, 'data', 'sets');
const raw = fs.readFileSync(path.join(root, 'index-data.js'), 'utf8');
const D = JSON.parse(raw.slice(raw.indexOf('=') + 1).trim().replace(/;\s*$/, ''));
const byId = Object.fromEntries(D.drivers.map(d => [d.id, d]));

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const baseName = n => String(n || '').split(/\s+[\u2014\u2013]\s+/)[0].trim();
const fmtDate = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
/* a set's release as the pages print it: its releaseText when only the year is known (1990 Impel: "1990") */
const relLong = set => set.releaseText || fmtDate(set.release);
const TODAY = new Date().toISOString().slice(0, 10);

/* which Pop characters a card shows: its subject (and alias) on base/insert/relic cards, the
   characters signed for on autographs — never the film title, or every "Deadpool & Wolverine"
   cast autograph would land on both boards */
const ALIASES = { spiderman: ['Peter Parker'], wolverine: ['Logan'], 'darth-maul': ['Maul'],
  'emperor-palpatine': ['The Emperor', 'Darth Sidious', 'Palpatine'], 'count-dooku': ['Dooku'], 'clone-captain-rex': ['Rex'], 'kylo-ren': ['Ben Solo'],
  'the-stranger': ['Qimir'], 'zeb-orrelios': ['Orrelios'], 'kaydel-connix': ['Kaydel Ko Connix'], 'jod-na-nawood': ['Jod'], 'chirrut-imwe': ['Chirrut Imwe'],
  'mickey-disney': ["Sorcerer's Apprentice Mickey"], 'the-white-rabbit': ['White Rabbit'], mcqueen: ['Mater Meets Lightning'], 'wreck-it-ralph': ['Ralph'],
  'the-thing': ['Thing'], 'luke-cage': ['Power Man', 'Cage'],   /* 1990 Impel: "Thing" #6, "Thing vs. Hulk" #88, "Power Man" #12; 1992: "Cage" #18 */
  'doctor-strange': ['Dr. Strange'], 'doctor-octopus': ['Dr. Octopus'],   /* Impel: "Dr. Strange" #44, "Dr. Octopus's Arms" #136 (1991) */
  'mister-fantastic': ['Mr. Fantastic'], 'mister-sinister': ['Mr. Sinister'], 'doctor-doom': ['Dr. Doom'] };   /* 1992 Impel #33, #135, #78 */
/* a different person under the character's name: not their card */
const EXCLUDE = { spiderman: /Spider-Man 2099/i, venom: /Anti-Venom|She-Venom|Kid Venom|Agent Venom/i, wolverine: /Laura Kinney|X-23/i,
  deadpool: /Lady Deadpool|Deadpool 2099/i, 'the-thing': /Man-Thing|Wild Thing/i, vulture: /Vulture 2099/i };
/* a card that shares a character's exact name: by set and card number */
const NOT_THEIRS = { jessie: ['2026-topps-chrome-disney DC-17'] };   /* the Disney Channel show, not Toy Story's cowgirl */
const rx = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function matcher(d) {
  const words = [baseName(d.name)].concat(ALIASES[d.id] || []);
  /* names that are numbers or two letters ("22") only match a card that is exactly that name */
  if (words.every(w => w.length <= 2 || /^\d+$/.test(w))) return { test: f => words.some(w => String(f).trim().toLowerCase() === w.toLowerCase()) };
  return new RegExp('(?<![A-Za-z0-9])(?:' + words.map(rx).join('|') + ')(?![A-Za-z0-9])', 'i');
}
function cardFields(c) {
  return c.signers ? c.signers.map(s => s.character) : [c.name, c.sub];
}
/* every Index character on a card: the subject (and alias) of base/insert/relic cards, the characters signed for on
   autographs -- never the film title. When two names match the same text the more specific one wins: "Spider-Man
   Noir" is Spider-Man Noir's card, not Spider-Man's; "She-Hulk" is not the Hulk's. */
function charactersIn(set) {
  const fr = set.franchises || [set.franchise];
  const cands = D.drivers.filter(d => fr.includes(d.tier)).map(d => ({ d, re: matcher(d), ex: EXCLUDE[d.id], base: baseName(d.name).toLowerCase() }));
  const found = new Map();
  const add = (d, sec, c) => { const l = found.get(d) || found.set(d, []).get(d); if (!l.some(x => x.c === c)) l.push({ sec, c }); };
  if (set.matchExact) {   /* Lorcana characters on the Index are single cards ("Stitch \u2014 Rock Star"): only that exact card counts */
    set.sections.forEach(sec => sec.cards.forEach(c => cands.forEach(x => {
      if (String(c.name).toLowerCase() === String(x.d.name).toLowerCase().replace(/\s+[\u2014\u2013-]\s+/, ' \u2014 ')) add(x.d, sec, c);
    })));
  } else {
    set.sections.forEach(sec => sec.cards.forEach(c => cardFields(c).forEach(f => {
      if (!f) return;
      const hits = cands.filter(x => x.re.test(f) && !(x.ex && x.ex.test(f)) && !(NOT_THEIRS[x.d.id] || []).includes(set.slug + ' ' + c.no));
      hits.filter(x => !hits.some(y => y !== x && y.base.length > x.base.length && y.base.includes(x.base))).forEach(x => add(x.d, sec, c));
    })));
  }
  return D.drivers.filter(d => found.has(d)).map(d => ({ d, cards: found.get(d) }));
}

/* ---------- parallels ---------- */
const oddsN = p => {
  const v = Object.values(p.odds || {}).find(o => o && o !== '-');
  if (!v) return Infinity;
  const [a, b] = v.replace(/,/g, '').split(':').map(Number);
  return b / a;
};
/* every version of a card in its section, most common first; base and insert cards have an
   implied plain version when the odds sheet only lists its parallels */
function versions(sec) {
  const ps = sec.parallels.slice().sort((a, b) => oddsN(a) - oddsN(b));
  /* noBase: every copy is one of the listed versions (1993 SkyBox's hologram comes only in a red, green or blue tint) */
  if (sec.kind !== 'auto' && !sec.noBase && !ps.some(p => p.name === 'Base')) ps.unshift({ name: 'Base', odds: {}, only: '', oneOfOne: false, implied: true });
  const b = ps.findIndex(p => p.name === 'Base');
  if (b > 0) ps.unshift(ps.splice(b, 1)[0]);
  return ps;
}
const SW = {
  base: 'linear-gradient(135deg,#2a2e33,#4a5258)',
  sf: 'conic-gradient(from 0deg,#ff5d5d,#e6b65c,#39e08a,#00d2be,#3671c6,#b06cf0,#ff5d5d)',
  plate: 'linear-gradient(135deg,#1c1c1c,#5a5a5a)',
  refractor: 'linear-gradient(120deg,#39414a,#a8bcc9 45%,#39414a 70%,#7fd0c8)',
  rainbow: 'linear-gradient(120deg,#ff5d5d,#e6b65c,#39e08a,#3671c6,#b06cf0)'
};
const NAMED = [
  [/thor/i, '#2d3a8a', '#e6f0ff'], [/loki/i, '#14502a', '#d4af37'], [/red and black/i, '#0e0e0e', '#d22f2f'],
  [/captain america/i, '#1b3f8a', '#d22f2f'], [/strange/i, '#5a1e8a', '#ff8a3d'], [/the thing/i, '#b34700', '#e6b65c'],
  [/void/i, '#0e0e2a', '#4a4ab0'], [/sky blue/i, '#1d5f8a', '#6cc6ff'], [/skrull/i, '#12603f', '#7a5aa0'],
  [/aqua/i, '#0f6b73', '#3fd6d6'], [/purple/i, '#5a1e8a', '#a06cf0'], [/orange/i, '#b34700', '#ff8a3d'],
  [/black/i, '#0e0e0e', '#454545'], [/\bred\b/i, '#7a0d0d', '#ff4d4d'], [/green|warp/i, '#12603f', '#39e08a'],
  [/blue/i, '#12386a', '#4a90e0'], [/gold/i, '#7a5a10', '#e6b65c'], [/bronze|copper/i, '#5a3418', '#c07a45'],
  [/silver|metal/i, '#5f6b73', '#d5dde2'], [/canvas/i, '#8a7b5c', '#e8dcc0'], [/wood/i, '#5c3a1e', '#a0703f'],
  [/lava/i, '#5a0d0d', '#ff6a00'], [/sparkle|prism|shimmer/i, '#4a5258', '#e6f0ff']
];
function swatch(name) {
  if (/superfractor/i.test(name)) return SW.sf;
  if (/printing plate/i.test(name)) return SW.plate;
  if (/rainbow/i.test(name)) return SW.rainbow;
  for (const [re, a, b] of NAMED) if (re.test(name)) return `linear-gradient(135deg,${a},${b})`;
  if (/refractor|wave/i.test(name)) return SW.refractor;
  return SW.base;
}
const verLabel = p => p.name + (p.only ? ' (' + p.only + ' only)' : '');

/* ---------- character checklist pages ----------
   One <section class="set"> per set: a header (name, release, variations, ticks), then each of the
   character's cards with a card header (number, name, kind, an eBay search) and a row per variation.
   A row's data-k ("<set>|<card · parallel>") is the key the page saves a tick under: it must not change,
   so the full label stays in data-k and data-txt while the row shows just the parallel. */
function cardTitle(sec, c) {
  if (sec.kind === 'base') return '#' + c.no;
  if (sec.kind === 'auto') return c.no + ' ' + c.name + ' ' + (sec.tag || 'Auto');   /* the 2025 Masterwork's pen relics share the on-card autographs' numbers */
  return c.no + ' ' + sec.name;
}
function rowLabel(sec, c, p) {
  const t = cardTitle(sec, c);
  if (sec.kind === 'base') return t + ' ' + verLabel(p);
  return p.name === 'Base' ? t + (p.only ? ' (' + p.only + ' only)' : '') : t + ' \u00b7 ' + verLabel(p);
}
const KIND_TAG = { base: 'Base', insert: 'Insert', auto: 'Auto', relic: 'Relic' };
function cardHead(set, sec, c) {
  const no = /^\d+$/.test(String(c.no)) ? '#' + c.no : c.no;
  const name = sec.kind === 'base' ? c.name : sec.name;
  const sub = sec.kind === 'base' ? (c.sub || c.extra || '') : sec.kind === 'auto' ? c.name + (c.sub ? ' as ' + c.sub : '') : c.name;
  const q = (SELLER_NAME[set.slug] || ebayQ(set)) + ' ' + c.name + (sec.kind === 'auto' ? ' auto' : '') + ' ' + c.no;   /* the set as sellers title it */
  const cat = set.matchExact ? '&_sacat=183454' : '&_sacat=183050';
  return '<div class="cardhead"><span class="cardno">' + esc(no) + '</span><span class="cardname">' + esc(name) +
    (sub && sub !== name ? '<span class="cardsub">' + esc(sub) + '</span>' : '') + '</span>' +
    (c.debut ? '<span class="cardtag rc">Debut</span>' : '') + '<span class="cardtag">' + KIND_TAG[sec.kind] + '</span>' +
    '<a class="ebc" href="' + esc(ebayUrl(q, cat, 'cl-card')) + '" target="_blank" rel="noopener sponsored" aria-label="' + esc('Search eBay for ' + set.name + ' ' + name + ' ' + no) + '">\u2197</a></div>';
}
/* a variation's eBay search (the row's "eBay ↗", tools/character-page.js goLink), in the words sellers put in
   a title: the set's search name, the card, the parallel (Lorcana sellers write "Foil" for Cold Foil) and the
   print run. The card: an autograph's signer ("auto" or "autograph"; two to four signers by surname, a book
   card of five or more by its name); a base card's name (a Lorcana Enchanted, Epic or Iconic says so); an
   insert's name without checklist filler ("Characters I", "Short Print", "Variations", "SP", "(Hobby Exclusive)")
   and the character — the page's character's own name when the card's title is a description ("Darth Vader
   Force Chokes Orson Krennic" is searched as Darth Vader).
   A section's own words, when its data has them (tools/guide_set.py): "search", what sellers call it ("Film Cel" for
   "ROTJ Film Cel Relics"); "word", the kind of signed card ("relic", "pen"); "scenes", its cards are titled by the scene
   alone; "searchSub", one character's cards differ by their second line (ten Goofy jerseys: "Dodgers").
   No card number: 44% of the live eBay titles for these sets leave it out (Dec 2026), and set + card +
   parallel + run already narrows a search to the card. eBay matches every word, so each is one sellers use. */
const RARITY_Q = /^(?:enchanted|epics?|iconics?)$/i;
const INSERT_FILLER = /\b(?:characters|short print|variations?|i{1,3}|s?sp)\b|\([^)]*exclusive\)/gi;
/* a set's name as sellers title it, where it differs from the checklist's (checked against live eBay titles) */
const SELLER_NAME = {
  '2026-topps-chrome-marvel-comics': '2026 Topps Chrome Marvel',
  '2022-marvel-metal-universe-spider-man': 'Marvel Metal Universe',   /* titled "2021 SkyBox" and "2022 Upper Deck" */
  '2023-kakawow-phantom-disney-100': '2023 Kakawow Phantom Disney 100',
  '2026-topps-chrome-star-wars-sapphire': '2026 Topps Chrome Star Wars Sapphire',
  '1990-impel-marvel-universe': '1990 Marvel Universe',   /* "1990 MARVEL UNIVERSE #2 SPIDER-MAN": not every title says Impel */
  '1991-impel-marvel-universe': '1991 Marvel Universe',   /* 6 of 8 live 1991 titles leave out Impel */
  '1992-impel-marvel-universe': '1992 Marvel Universe',
  'disney-lorcana-wilds-unknown': 'Lorcana',   /* 3 of 4 "Buzz Lightyear Jungle Ranger" titles leave the set out, and the card is in no other */
  '1993-skybox-marvel-universe': '1993 Marvel Universe'   /* "1993 MARVEL UNIVERSE 3-D HOLOGRAMS #H-IV": half the titles leave out SkyBox */
};
/* words as sellers write them: the checklist's "Galactic Grafitti" is "Galactic Graffiti", "Precious Metal Gems"
   is PMG, a facsimile "Autographs" insert is an auto, and Disney's nine-word Toy Story 3 lava parallel is "Lava" */
const SELLER_WORDS = [[/\bGrafitti\b/g, 'Graffiti'], [/\bPrecious Metal Gems\b/g, '(pmg,precious)'], [/\bAutographs\b/g, '(auto,autograph,autographs)'],
  /* holograms are titled "Hologram", "Holograms" or "Holo", and 1993's as "3-D" or "3D"; a tint as its colour; "Red Foil" singular */
  [/\bColored Metal\b/g, 'Metal'],   /* the 2025 Masterwork's BB-8 cards sell as "Chase Metal" */
  [/(?:\b3-D )?\bHolograms?\b/g, '(hologram,holograms,holo)'], [/\b(Red|Green|Blue) Tint\b/g, '$1'], [/\bFoils\b/g, 'foil'],
  [/\bToy Story 3 15th Anniversary Red and Orange Incinerator Lava\b/g, 'Lava']];
const surname = n => { const w = String(n).trim().split(/\s+/).filter(x => !/^(?:jr|sr|ii|iii|iv)\.?$/i.test(x)); return w[w.length - 1] || ''; };
function rowQuery(set, sec, c, p, d) {
  const setQ = SELLER_NAME[set.slug] || ebayQ(set);
  const par = p.name === 'Base' ? '' : set.franchise === 'lorcana' ? p.name.replace(/^Cold Foil$/i, 'Foil') : p.name;
  let card;
  if (sec.kind === 'auto') {
    const who = c.signers && c.signers.length ? c.signers.map(s => s.name) : String(c.name).split(/\s+\/\s+/);
    card = who.length === 1 ? [who[0], sec.word || '', '(auto,autograph)'] : who.length <= 4 ? who.map(surname).concat('(auto,autograph)') : [sec.search || sec.name];
  } else {
    let name = c.name;
    if (d && !set.matchExact && String(name).split(/\s+/).length > 4) { const re = matcher(d), m = re instanceof RegExp ? re.exec(name) : null; name = m ? m[0] : CP.baseName(d.name); }
    if (sec.searchSub) name += ' ' + String(c.sub).replace(/[^\w\s-]/g, '').trim().split(/\s+/).pop();
    card = sec.kind === 'base' ? [name, RARITY_Q.test(sec.name) ? sec.name.replace(/s$/i, '') : ''] : [sec.scenes ? '' : sec.search || sec.name.replace(INSERT_FILLER, ' '), name];
  }
  /* a set whose sellers put the card number in the title (searchWithNumber: vintage) gets it; holograms "MH1" don't need it */
  const no = set.searchWithNumber && /^\d+$/.test(String(c.no)) ? '#' + c.no : '';
  return SELLER_WORDS.reduce((q, [re, w]) => q.replace(re, w), [setQ].concat(card, [no, par, CP.runQ(p.name, p.oneOfOne, p.run)]).join(' '));
}
/* a whole section's search on the set page, in the same words: "Commons" are sold as "Common" */
function sectionQuery(set, s) {
  const q = s.search || (s.word ? s.word + ' (auto,autograph)' : set.franchise === 'lorcana' ? s.name.replace(/ies$/, 'y').replace(/s$/, '')
    : SELLER_WORDS.reduce((t, [re, w]) => t.replace(re, w), s.name.replace(/\s*\((?:Hobby|Value Box|Mega Box)[^)]*\)/g, '')));
  return ebayQ(set) + ' ' + q.replace(/[\u2014\u2013]/g, ' ');
}
/* cards that had a hand-made row before their set's checklist existed: the set's row keeps the old tick key, so a saved tick
   stays (the hand-made section itself is gone from tools/data/checklist-hand.json) */
const OLD_KEYS = { 'Disney Lorcana \u2014 Wilds Unknown|#241 Base': '2026 Lorcana Wilds|Buzz Lightyear Jungle Ranger \u2014 Iconic #241' };
function checklistSection(set, cards, d) {
  const blocks = [];
  let n = 0;
  for (const { sec, c } of cards) {
    const vs = versions(sec), bows = [], rows = [];
    for (const p of vs) {
      const label = rowLabel(sec, c, p), k = OLD_KEYS[set.name + '|' + label] || set.name + '|' + label, sw = swatch(p.name);
      const kind = sec.kind === 'base' ? (p.name === 'Base' ? 'base' : 'parallel') : sec.kind === 'relic' ? 'insert' : sec.kind;
      const pr = p.oneOfOne ? '1/1' : p.run ? '/' + p.run : '\u2014';
      const txt = [label, sec.name, set.name, c.sub, c.extra].filter(Boolean).join(' ').toLowerCase();
      bows.push('<i style="background:' + sw + '"></i>');
      rows.push('<div class="row" data-k="' + esc(k) + '" data-kind="' + kind + '" data-txt="' + esc(txt) + '"><span class="tick">\u25cb</span><i class="sw" style="background:' + sw + '"></i>' +
        '<span class="nm">' + esc(verLabel(p)) + '</span><span class="pr">' + pr + '</span>' + CP.goLink(rowQuery(set, sec, c, p, d), EBAY_CAMPID) + '</div>');
      n++;
    }
    blocks.push('<div class="card">' + cardHead(set, sec, c) + '<div class="rainbow">' + bows.join('') + '</div><div class="rows">' + rows.join('') + '</div></div>');
  }
  const when = set.releaseText || new Date(set.release + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  return '<section class="set open" data-set="' + esc(set.name) + '"><button class="sethead" type="button"><span class="caret" aria-hidden="true">\u25b6</span><span class="t"><span class="name">' + esc(set.name) + '</span>' +
    '<span class="meta">' + (set.release > TODAY ? 'Out ' : '') + when + ' \u00b7 ' + n + ' variation' + (n === 1 ? '' : 's') + '</span></span><span class="cnt"><b>0</b>/' + n + '</span></button>' +
    '<div class="setbar"><i></i></div><div class="setbody"><p class="full"><a href="/sets/' + set.slug + '">Full ' + esc(set.name) + ' checklist &rarr;</a></p>' + blocks.join('') + '</div></section>';
}
function wrapMark(slug, html) { return '<!--set:' + slug + '-->' + html + '<!--/set:' + slug + '-->'; }
function updateChecklist(file, sets) {
  let s = fs.readFileSync(file, 'utf8');
  if (s.indexOf(CP.SETS_OPEN) < 0) throw new Error(file + ': not in the checklist layout yet: run tools/build_character_pages.js first');
  s = s.replace(/<!--set:([a-z0-9-]+)-->[\s\S]*?<!--\/set:\1-->/g, '');
  for (const { set, cards, d } of sets) s = s.replace(CP.SETS_OPEN, CP.SETS_OPEN + wrapMark(set.slug, checklistSection(set, cards, d)));
  const r = CP.finish(s);
  fs.writeFileSync(file, r.html);
  return r;
}

/* ---------- set pages: the homepage shell and F1 Card Index's set page layout ----------
   Header (eyebrow, facts, actions, market line), photo rail (top-sale photos, characters on the Index,
   the eBay panel), and section tabs: Parallels, Base cards, Autographs, Relics, Inserts, Characters,
   Market, Set info. Runtime: sets/set-page.js (tabs, search, tick-offs saved on the device, copy link,
   photo viewer) and sets/market.js (live market numbers). Without JavaScript every section shows,
   stacked. Shell: tools/site-shell.js (read from index.html); layout CSS: tools/page-parts.js. */
const SHELL = require('./site-shell');
const PARTS = require('./page-parts');
const T = require('../sets/market.js');
const MK = require('./set-market');
const MATCH = require('./data/set-match.json');
const CP = require('./character-page');
const BOXES = require('./data/set-boxes.js');
/* a set's box art (tools/data/set-boxes.js): its image and where it sits on the colour panel */
const boxOf = set => BOXES[set.slug] && fs.existsSync(path.join(root, 'img', 'sets', set.slug + '.webp')) ? Object.assign({ img: '/img/sets/' + set.slug + '.webp' }, BOXES[set.slug]) : null;
const SITE = SHELL.SITE;
const EBAY_CAMPID = D.ebayCampid || '';
const ebayUrl = (q, params, tag) => 'https://www.ebay.com/sch/i.html?_nkw=' + encodeURIComponent(q) + (params || '') + '&customid=' + encodeURIComponent(tag) +
  (EBAY_CAMPID ? '&mkevt=1&mkcid=1&mkrid=711-53200-19255-0&campid=' + encodeURIComponent(EBAY_CAMPID) + '&toolid=10001' : '');
const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const shortDate = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const relShort = set => set.releaseText || shortDate(set.release);
const jsonScript = (id, o) => `<script type="application/json" id="${id}">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const NOW = Date.now();
/* franchise = the set's "line": its colour runs through the page (eyebrow bar, photo panel, /sets card) */
const FR = {
  marvel: { name: 'Marvel', color: '#e2323b' },
  starwars: { name: 'Star Wars', color: '#d9a72b' },
  disney: { name: 'Disney', color: '#2f6fd6' },
  lorcana: { name: 'Disney Lorcana', color: '#8a4fd6' }
};
const frOf = set => FR[set.franchise] || { name: set.franchise, color: '#8a968f' };
/* the set's own year ("2025 Topps Chrome Deadpool" came out in 2026); Lorcana sets carry none: their release year */
const yearOf = set => (String(set.name).match(/^(?:19|20)\d{2}\b/) || [set.release.slice(0, 4)])[0];
const isUpcoming = set => set.release > TODAY;
const isNew = set => !isUpcoming(set) && NOW - Date.parse(set.release + 'T12:00:00Z') < 120 * 864e5;
const cardsOf = (set, kind) => set.sections.filter(s => s.kind === kind).reduce((a, s) => a + s.cards.length, 0);
const nPars = set => set.matchExact ? 0 : set.sections.reduce((a, s) => a + s.parallels.length, 0);   /* Lorcana: every card has a Cold Foil, not a ladder */
const allBase = set => set.sections.every(s => s.kind === 'base');     /* Lorcana: every rarity is a "base" section */
const setMeta = set => ({ short: set.short, name: set.name, upcoming: isUpcoming(set), released: relLong(set), year: yearOf(set),
  line: frOf(set).name, maker: set.maker, box: boxOf(set), match: set.match });
const ebayQ = set => set.franchise === 'lorcana' ? set.name.replace(/\s+[\u2014\u2013]\s+/, ' ').replace(/!$/, '') : set.name;
const ebayCat = set => set.franchise === 'lorcana' ? '&_sacat=183454' : '&_sacat=183050';

const SETPAGE_CSS = `
/* ---------- set checklist page (F1 Card Index's layout) ---------- */
.setpage a:not([class]){color:var(--teal);text-decoration:none}
.setpage a:not([class]):hover{text-decoration:underline}
.setpage .back{display:inline-flex;align-items:center;min-height:24px;font:600 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);text-decoration:none;margin:0 0 12px}
.setpage .back:hover{color:var(--gold)}
.setpage .blurb{font-size:15px;line-height:1.6;margin:16px 0 8px;max-width:75ch;text-wrap:pretty}
.setpage .config{font-size:13px;color:var(--muted);margin:0 0 10px;max-width:80ch;text-wrap:pretty}
.setpage h2{font:700 22px/1.05 var(--disp);text-transform:uppercase;letter-spacing:.5px;margin:38px 0 14px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;text-wrap:balance}
.setpage h2 .d,.setpage h3.grp .d{font:600 10px var(--mono);letter-spacing:.12em;color:var(--muted);text-transform:uppercase}
.setpage h3.grp{font:700 18px/1.1 var(--disp);text-transform:uppercase;letter-spacing:.4px;margin:0 0 10px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.setpage h3.grp .shop{margin-left:auto}
.grp-sec{margin:26px 0 0;scroll-margin-top:84px}
.setpage .sp-panel > .grp-sec:first-child,.setpage .sp-panel > .jump:first-child + .grp-sec{margin-top:0}
.setpage .panel{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow);overflow:hidden}
.setpage .scroll{overflow-x:auto}
.setpage table{width:100%;border-collapse:collapse;font-size:14px}
.setpage th,.setpage td{text-align:left;padding:10px 14px;border-bottom:1px solid var(--line);vertical-align:top}
.setpage th{background:var(--panel2);font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);white-space:nowrap}
.setpage tr:last-child td{border-bottom:none}
.setpage tbody tr:hover{background:var(--panel2)}
.setpage .num{font:600 12px var(--mono);color:var(--muted);width:1%;white-space:nowrap}
.setpage .pr{font:700 13px var(--mono);color:var(--gold);white-space:nowrap;font-variant-numeric:tabular-nums}
.setpage .odds{color:var(--muted);font-size:13px}
.setpage .r{text-align:right}
.setpage td .s{display:block;color:var(--muted);font-size:12.5px;margin-top:1px}
.us-l{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
.setpage tr.ours td{background:color-mix(in srgb,var(--gold) 8%,transparent)}
.setpage tr.ours.got td,.setpage tr.got td{background:color-mix(in srgb,var(--up) 9%,transparent)}
.ctag{display:inline-block;font:700 9px/1.3 var(--mono);letter-spacing:.1em;text-transform:uppercase;border:1px solid var(--line);border-radius:5px;padding:2px 6px 1px;margin-left:7px;vertical-align:1px;color:var(--muted);white-space:nowrap}
.ctag.debut{color:var(--btn-ink);background:var(--up);border-color:var(--up)}
a.ctag{border-color:color-mix(in srgb,var(--gold) 60%,var(--line));color:var(--gold);text-decoration:none;margin:0}
a.ctag:hover{background:color-mix(in srgb,var(--gold) 12%,transparent)}
.setpage .shop{font:600 12px var(--sans);white-space:nowrap;color:var(--gold);text-decoration:none}
.setpage .shop:hover{text-decoration:underline}
.sw{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-2px;margin-right:9px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}
.pars{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.par{display:inline-flex;align-items:center;gap:6px;font-size:12px;border:1px solid var(--line);border-radius:8px;padding:4px 8px;background:var(--panel)}
.par i{width:13px;height:13px;border-radius:4px;flex:0 0 auto;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}
.par em{font:600 10.5px var(--mono);font-style:normal;color:var(--muted)}
.par .oo{font:700 9.5px var(--mono);color:var(--gold)}
.jump{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}
.setpage .jump a{font:600 12px var(--sans);text-decoration:none;border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:6px 11px;color:var(--muted);white-space:nowrap}
.setpage .jump a:hover{color:var(--txt);border-color:var(--muted)}
.setpage .jump a b{color:var(--txt);font-family:var(--mono);margin-left:5px;font-weight:600}
.chgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:10px;margin-top:8px}
.setpage .ch{position:relative;background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--tc,var(--line));border-radius:var(--r);box-shadow:var(--shadow);padding:14px 16px}
.setpage .ch .nm{font:700 18px/1.1 var(--disp);text-transform:uppercase;letter-spacing:.4px;margin:0 0 2px}
.setpage .ch .st{font-size:12.5px;color:var(--muted);margin:6px 0 8px;line-height:1.6}
.setpage .ch .st b{color:var(--txt)}
.setpage .ch a{font:600 12px var(--sans);color:var(--gold);text-decoration:none;margin-right:12px;white-space:nowrap}
.setpage .ch a:hover{text-decoration:underline}
.setpage .card{padding:18px 20px;margin:0 0 16px}
.setpage .card h2{margin:0 0 12px}
.info-dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px 22px;margin:0}
.info-dl dt{font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.info-dl dd{margin:4px 0 0;font-weight:600}
.info-links{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 0}
.setpage details.panel > summary{cursor:pointer;padding:12px 16px;font:600 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--gold);list-style-position:inside}
.setpage details.panel[open] > summary{border-bottom:1px solid var(--line)}
.oddsx td:not(:first-child),.oddsx th:not(:first-child){text-align:right;font-family:var(--mono);white-space:nowrap}
.setpage .note{font-size:12.5px;color:var(--muted);margin-top:10px;max-width:84ch;text-wrap:pretty}
.setpage .set-foot{margin:30px 0 0;padding-top:16px;border-top:1px solid var(--line);color:var(--muted);font-size:12px;max-width:90ch}
.setpage .set-foot a{color:var(--gold);text-decoration:none}
.sp-keys .more{margin-top:10px}
.setpage .sp-keys li a{font-weight:600}
.sp-keys li span{color:var(--muted)}
/* the eBay panel */
.setpage .eshop{background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--lc,var(--gold));border-radius:var(--r);box-shadow:var(--shadow);padding:18px 20px 20px;margin:22px 0 0}
.setpage .eshop-h{display:flex;justify-content:space-between;align-items:baseline;gap:6px 16px;flex-wrap:wrap;margin:0 0 12px}
.setpage .eshop-h b{font:700 20px/1.05 var(--disp);text-transform:uppercase;letter-spacing:.4px}
.setpage .eshop-h span{font:600 10px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.setpage .eshop-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:10px}
.setpage .eshop-t{position:relative;display:flex;flex-direction:column;gap:3px;min-height:72px;padding:12px 34px 12px 14px;border-radius:12px;background:var(--panel2);border:1px solid var(--line);border-top:3px solid var(--lc,var(--gold));color:var(--txt);text-decoration:none;transition:transform .15s,border-color .15s}
.setpage .eshop-t b{font-weight:700;font-size:14.5px}
.setpage .eshop-t span{font-size:12px;line-height:1.35;color:var(--muted)}
.setpage .eshop-t i{position:absolute;top:10px;right:12px;font-style:normal;font-weight:700;color:var(--gold)}
.setpage .eshop-t:hover{transform:translateY(-2px);border-color:var(--gold);border-top-color:var(--lc,var(--gold))}
/* the market tab */
.media{position:relative;display:block;aspect-ratio:4/5;background:var(--panel2);border-bottom:1px solid var(--line);overflow:hidden}
.media img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:12px;transition:transform var(--dur-2) var(--ease)}
.tile{position:absolute;inset:0;display:grid;place-items:center;font:800 40px var(--disp);letter-spacing:1px;color:var(--tc,var(--muted));background:linear-gradient(160deg,color-mix(in srgb,var(--tc,var(--muted)) 14%,var(--panel2)),var(--panel2))}
.setpage .smk .sec-h{margin-bottom:8px}
.setpage .smk .sec-h h2{margin:0}
.smk-lede{color:var(--muted);margin:0 0 14px;max-width:72ch;font-size:13.5px;text-wrap:pretty}
.smk-k{margin-bottom:4px}
.smk-k .kpi{padding:14px 16px;margin:0}
.smk-k .kpi-v{font-size:22px;margin:8px 0 2px}
.smk-h{font:700 16px/1 var(--disp);text-transform:uppercase;letter-spacing:.4px;margin:22px 0 10px}
.smk-h span{font:600 10px var(--mono);letter-spacing:.12em;color:var(--muted);margin-left:8px}
.smk-g{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(156px,1fr);gap:10px;overflow-x:auto;scroll-snap-type:x proximity;padding:2px 2px 10px;scrollbar-width:thin}
.setpage .smk-c{display:flex;flex-direction:column;overflow:hidden;text-decoration:none;color:var(--txt);scroll-snap-align:start;border-top:3px solid var(--tc,var(--line));transition:border-color var(--dur-1) var(--ease);padding:0;margin:0}
.smk-c:hover{border-color:var(--gold);border-top-color:var(--tc,var(--gold))}
.smk-c:hover .media img{transform:scale(1.04)}
.smk-c .b{display:flex;flex-direction:column;gap:2px;padding:10px 12px 12px}
.smk-c .p{font:700 16px var(--mono);font-variant-numeric:tabular-nums}
.smk-c .w{font-weight:600;font-size:13px}
.smk-c .t{font-size:12px;line-height:1.35;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.smk-c .m{font:600 9.5px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-top:4px}
.setpage .smk-l{list-style:none;margin:0;padding:4px 16px}
.setpage .smk-l li a{display:grid;grid-template-columns:100px minmax(0,1fr) auto;gap:12px;align-items:center;padding:11px 0;border-top:1px solid var(--line);text-decoration:none;color:var(--txt)}
.setpage .smk-l li:first-child a{border-top:0}
.smk-l li a:hover .who b{color:var(--gold)}
.smk-p{font:700 14px var(--mono);font-variant-numeric:tabular-nums}
.smk-d{font:600 10px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);white-space:nowrap}
.smk-none{color:var(--muted);margin:0;padding:16px 18px;border:1px dashed var(--line);border-radius:var(--r)}
@media (max-width:760px){
  .smk-k{grid-template-columns:repeat(2,minmax(0,1fr))}
  .setpage .smk-l li a{grid-template-columns:84px minmax(0,1fr)}
  .smk-d{grid-column:2}
  .setpage .eshop{padding:16px}
  .setpage .eshop-g{display:flex;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:0 16px 2px;scroll-snap-type:x proximity}
  .setpage .eshop-g::-webkit-scrollbar{display:none}
  .setpage .eshop-t{flex:0 0 150px;scroll-snap-align:start}
  .setpage th,.setpage td{padding:9px 10px}
  .setpage .hide-s{display:none}
  .jump{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 -16px 6px;padding:0 16px 2px}
  .jump::-webkit-scrollbar{display:none}
}
@media (prefers-reduced-motion:reduce){.setpage .eshop-t:hover{transform:none}}
${PARTS.LAYOUT_CSS}`;

const TABS = [['parallels', 'Parallels'], ['base', 'Base cards'], ['autos', 'Autographs'], ['relics', 'Relics'], ['inserts', 'Inserts'],
  ['chars', 'Characters'], ['market', 'Market'], ['info', 'Set info']];
const KIND_TAB = { base: 'base', insert: 'inserts', auto: 'autos', relic: 'relics' };

/* the parallel chip (its odds in the tooltip) */
function parChip(p, channels) {
  const odds = channels.map(c => p.odds[c] && p.odds[c] !== '-' ? (channels.length > 1 ? c + ' ' : '') + oddsFix(p.odds[c]) : '').filter(Boolean);
  return '<span class="par" title="' + esc(p.name + (odds.length ? ' \u2014 ' + odds.join(', ') : '')) + '"><i style="background:' + swatch(p.name) + '"></i>' + esc(verLabel(p)) +
    (p.oneOfOne ? '<span class="oo">1/1</span>' : p.run ? '<span class="oo">/' + p.run + '</span>' : '') + (odds[0] ? '<em>' + esc(odds[0].replace(/^Hobby /, '')) + '</em>' : '') + '</span>';
}
/* "Topps’" not "Topps’s"; odds sheets print "6 PER BOX" */
const poss = n => /s$/i.test(n) ? n + '\u2019' : n + '\u2019s';
const oddsFix = o => String(o == null ? '' : o).replace(/\bPER BOX\b/gi, 'per box').replace(/\bPER PACK\b/gi, 'per pack');
const oddsText = (p, channels) => channels.map(c => p.odds[c] && p.odds[c] !== '-' ? (channels.length > 1 ? c + ' ' : '') + oddsFix(p.odds[c]) : '').filter(Boolean).join(' \u00b7 ');
const runText = p => p.oneOfOne ? '1/1' : p.run ? '/' + p.run : '\u2014';

function eshopPanel(set) {
  const tag = 'set-' + set.slug, q = ebayQ(set), cat = ebayCat(set), lorcana = set.franchise === 'lorcana';
  const hasAuto = set.sections.some(s => s.kind === 'auto');
  const tiles = [
    ['Ending soon', 'Auctions closing next', ebayUrl(q, cat + '&LH_Auction=1&_sop=1', tag)],
    lorcana ? ['Booster boxes', 'Sealed boxes and cases', ebayUrl(q + ' booster (box,case)', '&_sop=15', tag)]
            : ['Hobby boxes', 'Sealed boxes and cases', ebayUrl(q + ' hobby (box,case)', '&_sop=15', tag)],
    lorcana ? ['Enchanted', 'The rarest pulls', ebayUrl(q + ' enchanted', cat, tag)]
            : hasAuto ? ['Autographs', 'Signed cards from the set', ebayUrl(q + ' (auto,autograph)', cat, tag)] : ['Graded', 'PSA, BGS and CGC slabs', ebayUrl(q + ' (PSA,BGS,CGC)', cat, tag)],
    lorcana ? ['Graded', 'PSA, BGS and CGC slabs', ebayUrl(q + ' (PSA,BGS,CGC)', cat, tag)]
            : ['SuperFractors & 1/1s', 'One-of-ones', ebayUrl(q + ' (superfractor,1/1)', cat, tag)],
    ['Buy It Now', 'Newest listings first', ebayUrl(q, cat + '&LH_BIN=1&_sop=10', tag)],
    ['Sold prices', 'What they actually sold for', ebayUrl(q, cat + '&LH_Sold=1&LH_Complete=1&_sop=13', tag)]
  ];
  return `<div class="eshop"><div class="eshop-h"><b>Shop ${esc(set.short)} on eBay</b><span>Affiliate links · we may earn a commission</span></div><div class="eshop-g">` +
    tiles.map(([t, sub, u]) => `<a class="eshop-t" href="${esc(u)}" target="_blank" rel="noopener sponsored"><b>${esc(t)}</b><span>${esc(sub)}</span><i aria-hidden="true">↗</i></a>`).join('') + `</div></div>`;
}

function spHead(set, m) {
  const fr = frOf(set), nAuto = cardsOf(set, 'auto'), nIns = cardsOf(set, 'insert'), np = nPars(set);
  const facts = [
    allBase(set) ? ['i-cards', `<b>${num(cardsOf(set, 'base'))}</b> cards`] : ['i-cards', `<b>${num(cardsOf(set, 'base'))}</b> base cards`],
    nIns ? ['i-layers', `<b>${num(nIns)}</b> insert cards`] : null,
    nAuto ? ['i-pen', `<b>${num(nAuto)}</b> autographs`] : null,
    np ? ['i-layers', `<b>${num(np)}</b> parallels`] : null,
    ['i-cal', (isUpcoming(set) ? 'Out ' : 'Released ') + esc(relShort(set))]
  ].filter(Boolean);
  const src = set.checklist ? [set.checklist, set.checklistLabel || poss(set.maker) + ' checklist'] : set.page ? [set.page, set.pageLabel || poss(set.maker) + ' release page'] : null;
  const strip = T.headStrip(m);
  return `<header class="sp-head">
  <a class="back" href="/sets">&larr; All set checklists</a>
  <p class="sp-eyebrow"><i aria-hidden="true"></i>${esc(fr.name)} &middot; ${esc(set.maker)}</p>
  <h1>${esc(set.name)}</h1>
  <ul class="sp-facts">${facts.map(([ic, h]) => `<li><svg aria-hidden="true"><use href="#${ic}"/></svg>${h}</li>`).join('')}</ul>
  <div class="sp-actions">
    <a class="btn" href="${esc(ebayUrl(ebayQ(set), '', 'set-' + set.slug))}" target="_blank" rel="noopener sponsored">Shop on eBay &#8599;</a>
    <button type="button" class="btn ghost" data-copy><svg aria-hidden="true"><use href="#i-link"/></svg>Copy link</button>
    <span class="sp-got" id="spGot" hidden></span>
    ${src ? `<a class="sp-src" href="${esc(src[0])}" target="_blank" rel="noopener">${esc(src[1])} &#8599;</a>` : ''}
  </div>
  <p class="sp-mkt" id="spMkt"${strip ? '' : ' hidden'}>${strip}</p>
  <p class="blurb">${esc(set.about)}</p>
</header>`;
}
function spRail(set, m, chars) {
  const list = chars.slice().sort((a, b) => b.cards.length - a.cards.length);
  const keys = list.slice(0, 8).map(({ d, cards }) => {
    const cl = D.checklistPages[d.id];
    return `<li><a href="/${cl ? esc(cl) : '#' + esc(d.id)}">${esc(baseName(d.name))}</a> <span>&middot; ${cards.length} card${cards.length === 1 ? '' : 's'}</span></li>`;
  }).join('');
  return `<aside class="sp-rail" aria-label="Photos, characters and eBay">
  <figure class="sp-gal" id="spGal">${T.gallery(m, setMeta(set), byId)}</figure>
  ${keys ? `<div class="sp-keys"><h2 class="sp-rh">On the Index</h2><ul>${keys}</ul>${list.length > 8 ? `<a class="more" href="#panel-chars" data-go="chars">All ${list.length} characters &rarr;</a>` : ''}</div>` : ''}
  ${eshopPanel(set)}
</aside>`;
}

/* one checklist section: heading, its versions, the card table */
function sectionHtml(set, s, ours, tab, withHead) {
  const id = 's-' + slugify(s.name);
  const auto = s.kind === 'auto', hasExtra = !auto && s.cards.some(c => c.extra);
  const rows = s.cards.map(c => {
    const us = ours.get(c) || [];
    /* the characters on the Index sit with the name they belong to (the card, or an autograph's character), linked to their checklist */
    const chips = us.length ? '<span class="us-l nk">' + us.map(d => '<a class="ctag" href="/' + esc(D.checklistPages[d.id] || '#' + d.id) + '">' + esc(baseName(d.name)) + '</a>').join('') + '</span>' : '';
    const name = auto ? esc(c.name) : esc(c.name) + (c.debut ? '<span class="ctag debut">Debut</span>' : '') + (c.sub ? '<span class="s">' + esc(c.sub) + '</span>' : '') + chips;
    const third = auto ? esc(c.sub) + (c.extra ? '<span class="s">' + esc(c.extra) + '</span>' : '') + chips : esc(c.extra || '');
    return '<tr' + (us.length ? ' class="ours"' : '') + '><td class="num">#' + esc(c.no) + '</td><td>' + name + '</td>' +
      (auto || hasExtra ? '<td' + (auto ? '' : ' class="hide-s odds"') + '>' + third + '</td>' : '') + '</tr>';
  }).join('');
  const cols = auto ? ['#', 'Signer', 'Character'] : ['#', 'Card'].concat(hasExtra ? [set.franchise === 'lorcana' ? 'Artist' : 'From'] : []);
  const vs = versions(s);
  const pars = vs.length > 1 || (vs[0] && !vs[0].implied) ? '<div class="pars" aria-label="Versions">' + vs.map(p => parChip(p, set.channels)).join('') + '</div>' : '';
  const shop = `<a class="shop" href="${esc(ebayUrl(sectionQuery(set, s), ebayCat(set), 'set-' + set.slug))}" target="_blank" rel="noopener sponsored">Shop ↗</a>`;
  return `<section class="grp-sec" id="${id}" data-grp="${esc(s.name)}" data-tab="${tab}" aria-label="${esc(s.name)}">` +
    (withHead ? `<h3 class="grp">${esc(s.name)} <span class="d">${s.cards.length} card${s.cards.length === 1 ? '' : 's'}${vs.length > 1 ? ' \u00b7 ' + vs.length + ' versions' : ''}</span>${shop}</h3>` : '') +
    pars + `<div class="panel scroll"><table><thead><tr>${cols.map((c, i) => '<th' + (i === 2 && hasExtra ? ' class="hide-s"' : '') + '>' + c + '</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
/* the parallel ladder of the base set(s): one table per distinct ladder */
function ladders(set) {
  const groups = [];
  set.sections.filter(s => s.kind === 'base').forEach(s => {
    const ps = versions(s).filter(p => p.name !== 'Base');
    if (ps.length < 2) return;
    const sig = ps.map(p => p.name + '|' + p.run + '|' + JSON.stringify(p.odds)).join(';');
    const g = groups.find(x => x.sig === sig);
    if (g) g.names.push(s.name); else groups.push({ sig, names: [s.name], ps });
  });
  return groups.map(g => {
    const grp = g.names.length > 1 ? g.names.slice(0, -1).join(', ') + ' & ' + g.names[g.names.length - 1] : g.names[0];
    return `<section class="grp-sec" id="p-${slugify(grp)}" data-grp="${esc(grp)}" data-tab="parallels" aria-label="${esc(grp)} parallels">` +
      (groups.length > 1 || g.names.length > 1 ? `<h3 class="grp">${esc(grp)} <span class="d">${g.ps.length} parallels</span></h3>` : '') +
      `<div class="panel scroll"><table><thead><tr><th>Parallel</th><th># / Run</th><th>Odds</th><th></th></tr></thead><tbody>` +
      g.ps.map(p => `<tr><td><i class="sw" style="background:${swatch(p.name)}" aria-hidden="true"></i>${esc(verLabel(p))}</td><td class="pr">${runText(p)}</td><td class="odds">${esc(oddsText(p, set.channels) || '\u2014')}</td>` +
        `<td class="r"><a class="shop" href="${esc(ebayUrl(ebayQ(set) + ' ' + p.name.replace(/\s*\(.*?\)/g, '') + (p.run ? ' /' + p.run : ''), ebayCat(set), 'set-' + set.slug))}" target="_blank" rel="noopener sponsored">Shop ↗</a></td></tr>`).join('') +
      `</tbody></table></div></section>`;
  }).join('\n');
}

function spBody(set, m, chars) {
  const ours = new Map();
  chars.forEach(({ d, cards }) => cards.forEach(({ c }) => { (ours.get(c) || ours.set(c, []).get(c)).push(d); }));
  const nodes = [];
  const lad = ladders(set);
  if (lad) {
    nodes.push(`<h2 data-tab="parallels">Parallel ladder <span class="d">${set.sections.find(s => s.kind === 'base' && versions(s).length > 2) ? 'every version of a base card' : ''}</span></h2>`);
    nodes.push(`<p class="config" data-tab="parallels">${set.oddsTable.length ? `Odds are ${esc(poss(set.maker))} published pack odds${set.channels.length > 1 ? ' by box type' : ''}${set.runsFrom ? `. The odds sheet gives no print runs, so those are ${esc(poss(set.runsFrom))}.` : `; print runs where the odds sheet prints them, 1/1 for SuperFractors, printing plates and the one-of-ones ${esc(set.maker)} names.`}` : 'The versions each base card comes in.'}</p>`);
    nodes.push(lad);
  }
  for (const kind of ['base', 'auto', 'relic', 'insert']) {
    const secs = set.sections.filter(s => s.kind === kind);
    if (!secs.length) continue;
    const tab = KIND_TAB[kind], n = secs.reduce((a, s) => a + s.cards.length, 0);
    const title = kind === 'base' ? (allBase(set) ? 'The cards' : 'Base set') : kind === 'auto' ? 'Autographs' : kind === 'relic' ? 'Relics' : 'Inserts';
    nodes.push(`<h2 data-tab="${tab}">${title} <span class="d">${num(n)} card${n === 1 ? '' : 's'}${secs.length > 1 ? ' \u00b7 ' + secs.length + ' sets' : ''}</span></h2>`);
    if (secs.length >= 5) nodes.push(`<nav class="jump" data-tab="${tab}" aria-label="Jump to a set">${secs.map(s => `<a href="#s-${slugify(s.name)}">${esc(s.name)}<b>${s.cards.length}</b></a>`).join('')}</nav>`);
    secs.forEach(s => nodes.push(sectionHtml(set, s, ours, tab, secs.length > 1 || kind !== 'base')));
  }
  /* characters on the Index */
  if (chars.length) {
    const list = chars.slice().sort((a, b) => b.cards.length - a.cards.length || a.d.name.localeCompare(b.d.name));
    nodes.push(`<h2 data-tab="chars">Characters on the Index <span class="d">${list.length} in this set</span></h2>`);
    nodes.push(`<p class="config" data-tab="chars">Their cards are marked in the checklist, and every one of them — with each version — is on the character\u2019s own collection checklist.</p>`);
    nodes.push(`<div class="chgrid" data-tab="chars">${list.map(({ d, cards }) => {
      const nVar = cards.reduce((a, { sec }) => a + versions(sec).length, 0), cl = D.checklistPages[d.id];
      return `<div class="ch" style="--tc:${esc(d.color || '#8a968f')}"><p class="nm">${esc(baseName(d.name))}</p><p class="st"><b>${cards.length}</b> card${cards.length === 1 ? '' : 's'} \u00b7 <b>${nVar}</b> versions to chase</p>` +
        (cl ? `<a href="/${esc(cl)}">Checklist &rarr;</a>` : '') + `<a href="/#${esc(d.id)}">Market board &rarr;</a></div>`;
    }).join('')}</div>`);
  }
  /* the market */
  nodes.push(`<section class="smk" data-tab="market" aria-labelledby="smk-h"><div class="sec-h"><h2 id="smk-h">The market</h2><a class="more" href="/#sales">Sales archive &rarr;</a></div>` +
    `<p class="smk-lede">What cards from this set have actually sold for: verified sales from Goldin, eBay, Fanatics and more, Goldin\u2019s at the price the buyer paid. Each one opens its sale page on the Index.</p>` +
    `<div id="smkBody">${T.marketBody(m, setMeta(set), byId)}</div>` +
    `<p class="note">A sale counts toward this set when its listing title ${set.match.year ? 'gives the year' + (Array.isArray(set.match.year) ? ' (' + set.match.year.join(' or ') + ')' : '') + ' and ' : ''}names the product${set.match.none.length ? ' \u2014 sister products that share the name, like ' + set.match.none.filter(w => !/\d/.test(w)).slice(0, 3).map(w => w.replace(/\b\w/g, c => c.toUpperCase())).join(', ') + ', are left out \u2014' : ''} and it sold after the set came out.${set.marketNote ? ' ' + esc(set.marketNote) : ''}</p></section>`);
  /* set info */
  const total = set.sections.reduce((a, s) => a + s.cards.length, 0);
  const links = [set.checklist ? [set.checklist, set.checklistLabel || set.maker + ' checklist (PDF)'] : null, set.odds ? [set.odds, set.oddsLabel || 'Odds (PDF)'] : null,
    set.page ? [set.page, set.pageLabel || set.maker + ' release page'] : null].filter(Boolean);
  nodes.push(`<h2 data-tab="info">About this release</h2>`);
  nodes.push(`<div class="card" data-tab="info"><dl class="info-dl"><div><dt>Maker</dt><dd>${esc(set.maker)}</dd></div><div><dt>${isUpcoming(set) ? 'Out' : 'Released'}</dt><dd>${esc(relLong(set))}</dd></div>` +
    `<div><dt>${set.channels.length > 1 ? 'Box types' : 'Format'}</dt><dd>${esc(set.channels.join(', '))}</dd></div><div><dt>Cards</dt><dd>${num(total)} in ${set.sections.length} set${set.sections.length === 1 ? '' : 's'}</dd></div>` +
    (set.sketch.artists ? `<div><dt>Sketch cards</dt><dd>${set.sketch.artists} artists</dd></div>` : '') + `</dl>` +
    (links.length ? `<div class="info-links">${links.map(([u, l]) => `<a class="btn ghost" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} &#8599;</a>`).join('')}</div>` : '') + `</div>`);
  if (set.sketch.artists) {
    nodes.push(`<section class="grp-sec" id="s-sketch-cards" data-grp="Sketch cards" data-tab="info"><h3 class="grp">Sketch cards <span class="d">One of one \u00b7 ${set.sketch.artists} artists</span></h3>` +
      (set.sketch.odds.length ? `<div class="pars">${set.sketch.odds.map(p => parChip(p, set.channels)).join('')}</div>` : '') +
      `<p class="config">Hand-drawn one-of-ones from ${set.sketch.artists} artists. ${set.compiledFrom ? 'The checklist' : esc(set.maker)} lists the artists, not the characters they drew.</p></section>`);
  }
  if (set.oddsTable.length) {
    const hasRuns = set.sections.some(s => s.parallels.some(p => p.run && p.run > 1));
    nodes.push(`<h2 data-tab="info">Odds <span class="d">per pack \u00b7 ${esc(set.channels.join(', '))}</span></h2>`);
    nodes.push(`<p class="config" data-tab="info">Odds are ${esc(poss(set.maker))} published pack odds. ${set.runsFrom ? `The sheet gives no print runs, so the ones shown are from ${esc(set.runsFrom)}, a third-party checklist site. ` : (hasRuns ? 'Print runs are shown where the odds sheet prints them; ' : esc(set.maker) + ' doesn\u2019t publish print runs for this release, so ') + `only SuperFractors, printing plates and the one-of-ones ${esc(set.maker)} names are marked 1/1${hasRuns ? ' when no number is printed' : ''}. `}${esc(set.oddsCaveat || set.maker + ' notes that actual contents and odds may vary from the sheet.')}${set.oddsNote ? ' ' + esc(set.oddsNote) : ''}</p>`);
    nodes.push(`<details class="panel" data-tab="info"><summary>Full odds sheet (${set.oddsTable.length} rows)</summary><div class="scroll"><table class="oddsx"><thead><tr><th>Card</th>${set.channels.map(c => '<th>' + esc(c) + '</th>').join('')}</tr></thead><tbody>` +
      set.oddsTable.map(r => '<tr><td>' + esc(r.name) + '</td>' + set.channels.map(c => '<td>' + esc(oddsFix(r.odds[c])) + '</td>').join('') + '</tr>').join('') + `</tbody></table></div></details>`);
  }
  nodes.push(`<p class="note" data-tab="info">${esc(set.sourceNote || ('Card list from ' + (set.checklistNote || poss(set.maker) + ' official checklist') + '.' + (set.oddsTable.length ? '' : ' No odds sheet is available to us for this release, so print runs and odds aren\u2019t listed.')))}</p>`);
  /* every tab */
  nodes.push(`<div data-nl-signup data-tab="all"></div>`);
  nodes.push(`<p class="set-foot" data-tab="all">Checklist compiled by <a href="/">Pop Card Index</a> from ${esc(set.compiledFrom || poss(set.maker) + ' published checklist' + (set.oddsTable.length ? ' and odds' : ''))}; verify before you buy. Some links are eBay affiliate links \u2014 we may earn a commission at no extra cost to you.</p>`);

  const present = new Set(nodes.map(h => (h.match(/^<[a-zA-Z][\w-]*\b[^>]*?\sdata-tab="([^"]+)"/) || [])[1]).filter(Boolean));
  const tabs = TABS.filter(([id]) => present.has(id)).map(([id, label]) => id === 'base' && allBase(set) ? [id, 'Cards', 'cards'] : [id, label]);
  return `<div class="sp-body">
  <div class="sp-tabs" role="tablist" aria-label="Checklist sections" hidden>${tabs.map(([id, label, noun]) =>
    `<button type="button" role="tab" class="sp-tab" id="tab-${id}" data-tab="${id}"${noun ? ` data-noun="${noun}"` : ''} aria-controls="panel-${id}" aria-selected="false" tabindex="-1">${label}</button>`).join('')}</div>
  <div class="sp-tools" hidden>
    <div class="sp-search"><svg aria-hidden="true"><use href="#i-search"/></svg><label class="vh" for="spQ">Search this section</label><input id="spQ" type="search" autocomplete="off" spellcheck="false" placeholder="Search…"></div>
    <button type="button" class="chip" id="spOnly" aria-pressed="false">Checked only</button>
    <button type="button" class="chip" id="spOurs" aria-pressed="false" hidden>On the Index</button>
    <span class="sp-count" id="spCount" aria-live="polite"></span>
  </div>
  <p class="sp-empty" id="spEmpty" hidden></p>
${nodes.join('\n')}
</div>`;
}

function setPage(set, mk) {
  const chars = charactersIn(set), m = mk.bySet[set.slug].m;
  const total = set.sections.reduce((a, s) => a + s.cards.length, 0), np = nPars(set);
  const canonical = `${SITE}/sets/${set.slug}`;
  const title = `${set.name} Checklist — Every Card${np ? (set.oddsTable.length ? ', Parallel & Odds' : ' & Parallel') : ''} | Pop Card Index`;
  const desc = `${set.name} checklist: all ${total} cards` + (set.oddsTable.length ? ', every parallel with odds' : '') +
    (chars.length ? `, plus ${chars.slice().sort((a, b) => b.cards.length - a.cards.length).slice(0, 6).map(x => baseName(x.d.name)).join(', ')} cards to chase` : '') +
    (m.sales ? ` and ${num(m.sales)} verified sales.` : '.');
  return SHELL.open({
      title, desc, canonical, css: SETPAGE_CSS, current: '/sets', bodyAttrs: `data-set="${set.slug}"`,
      crumbs: [['Set checklists', '/sets'], [set.short.length > 22 ? set.short.replace(/^(?:Star Wars|Lorcana) /, '') : set.short, '']],   /* a long one was cut before its year; the franchise is in the line below */
      jsonld: { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Pop Card Index', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Set checklists', item: SITE + '/sets' },
        { '@type': 'ListItem', position: 3, name: set.name, item: canonical }] }
    }) + PARTS.ICONS +
    `\n<div class="setpage sp" style="--lc:${frOf(set).color}">\n` +
    spHead(set, m) + '\n' + spRail(set, m, chars) + '\n' + spBody(set, m, chars) +
    `\n</div>\n` + PARTS.VIEWER + '\n' +
    jsonScript('setx', { sets: { [set.slug]: setMeta(set) }, x: { [set.slug]: mk.bySet[set.slug].x } }) +
    SHELL.close({ scripts: ['<script src="/sets/market.js" defer></script>', '<script src="/sets/set-page.js" defer></script>'] });
}

/* ---------- /sets ---------- */
const SETS_CSS = `
.sx-hero{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:12px;margin-top:12px}
.sx-next{position:relative;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr);gap:24px;padding:26px;border-left:4px solid var(--lc)}
.sx-next::before{content:"";position:absolute;inset:0;background:linear-gradient(115deg,color-mix(in srgb,var(--lc) 16%,transparent),transparent 60%);pointer-events:none}
.sx-next>*{position:relative}
.sx-next.has-box{grid-template-columns:minmax(0,1fr) 220px}
.sx-next-art{position:relative;display:block;min-height:230px}
.sx-next-art .box{height:auto;width:100%}
.sx-next-art .box img{width:100%;height:auto}
.sx-next h2{font-size:44px;line-height:.9;margin:12px 0 12px}
.sx-next h2 a{text-decoration:none}
.sx-next-t{color:var(--muted);margin:0 0 18px;max-width:58ch;text-wrap:pretty}
.sx-cd{display:flex;gap:8px;margin:0 0 20px;min-height:58px}
.sx-cd div{display:grid;justify-items:center;align-content:center;min-width:64px;padding:8px 10px 7px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}
.sx-cd b{font:700 26px/1 var(--mono);font-variant-numeric:tabular-nums}
.sx-cd span{font:600 9.5px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-top:5px}
.sx-next-f{list-style:none;display:flex;flex-wrap:wrap;gap:6px 16px;margin:-6px 0 18px;padding:0;font-size:13px;color:var(--muted)}
.sx-next-f b{font:700 15px var(--mono);color:var(--txt)}
.sx-lbw{padding:18px 18px 14px;display:flex;flex-direction:column}
.sx-lbw .sec-h{margin-bottom:2px}
.sx-lb{list-style:none;margin:6px 0 0;padding:0}
.sx-lb li a{display:grid;grid-template-columns:28px minmax(0,1fr) auto;align-items:center;gap:10px;padding:11px 4px;border-top:1px solid var(--line);text-decoration:none}
.sx-lb li a:hover .who b{color:var(--gold)}
.rank{font:600 11px var(--mono);color:var(--muted);text-align:center}
.rank.pod{font-weight:700;color:var(--txt);border-radius:5px;padding:3px 0}
.rank.p1{background:color-mix(in srgb,var(--gold) 26%,transparent)}
.rank.p2{background:color-mix(in srgb,#9aa6ad 34%,transparent)}
.rank.p3{background:color-mix(in srgb,#b8733d 28%,transparent)}
.price{font:700 14px var(--mono);font-variant-numeric:tabular-nums}
.sx-lbn{margin:auto 0 0;padding-top:12px;font-size:12px;color:var(--muted)}
.kpi-v.txt{font:800 30px/1.02 var(--disp);text-transform:uppercase;letter-spacing:.3px;margin:10px 0 4px}
.kpi-s a{color:inherit;text-decoration:none}
.kpi-s a:hover{text-decoration:underline}
.sx-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:0 0 14px}
.sx-sort{display:inline-flex;align-items:center;gap:8px;margin-left:auto}
.sx-sort select{font:600 12px var(--sans);color:var(--txt);background:var(--panel);border:1px solid var(--field-line);border-radius:10px;padding:7px 10px}
.sx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(262px,1fr));gap:12px}
.sx{position:relative;display:flex;flex-direction:column;overflow:hidden;transition:border-color var(--dur-1) var(--ease)}
.sx:hover{border-color:color-mix(in srgb,var(--lc) 60%,var(--line))}
.sx-art{position:relative;height:172px;overflow:hidden;border-bottom:1px solid var(--line);background:linear-gradient(150deg,color-mix(in srgb,var(--lc) 28%,var(--panel2)),var(--panel2) 72%)}
.sx-yr{position:absolute;left:14px;bottom:-16px;font:800 84px/1 var(--disp);letter-spacing:-1px;color:color-mix(in srgb,var(--lc) 45%,transparent);pointer-events:none}
.sx-ln{position:absolute;z-index:1;left:16px;top:14px;font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--txt);background:color-mix(in srgb,var(--panel) 80%,transparent);border:1px solid var(--line);border-radius:999px;padding:4px 8px 3px}
.sx-art > img{position:absolute;right:18px;top:14px;height:calc(100% - 28px);width:auto;max-width:56%;object-fit:contain;filter:drop-shadow(0 12px 16px rgba(0,0,0,.3));transform:rotate(3deg);transition:transform var(--dur-2) var(--ease)}
.sx:hover .sx-art > img{transform:rotate(1deg) scale(1.04)}
/* box art (tools/data/set-boxes.js), as on F1 */
.box{position:absolute;top:var(--oy,50%);left:var(--ox,50%);height:var(--size,82%);transform:translate(-50%,-50%);filter:drop-shadow(0 10px 12px rgba(4,4,10,.32));transition:transform var(--dur-2) var(--ease);pointer-events:none}
.box img{display:block;height:100%;width:auto;max-width:none;clip-path:var(--shape,none)}
.sx:hover .box{transform:translate(-50%,-52%) scale(1.04)}
.sx-b{display:flex;flex-direction:column;gap:6px;padding:14px 16px 16px;flex:1}
.sx-l{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0;min-height:20px}
.sx-tag{font:700 9.5px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;color:#16130b;background:#e3b341;border-radius:999px;padding:4px 7px 3px;white-space:nowrap}
.sx-tag.up{background:transparent;color:var(--txt);border:1px solid var(--line)}
.sx-n{font:800 25px/.95 var(--disp);text-transform:uppercase;letter-spacing:.4px;margin:2px 0 0;text-wrap:balance}
.sx-n a{text-decoration:none}
.sx-s{font-size:12.5px;color:var(--muted);margin:0}
.sx-kv{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:6px 0 0;padding:10px 0 0;border-top:1px solid var(--line)}
.sx-kv div{min-width:0}
.sx-kv dt{font:600 9.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.sx-kv dd{margin:3px 0 0;font:700 15px var(--mono);font-variant-numeric:tabular-nums;white-space:nowrap}
.sx-top{position:relative;z-index:1;font-size:12px;line-height:1.4;color:var(--muted);text-decoration:none;margin-top:8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sx-top b{color:var(--txt);font-weight:600}
.sx-top:hover{color:var(--txt)}
.sx-top span{color:var(--gold);font:600 10px var(--mono);letter-spacing:.1em;text-transform:uppercase}
.sx-none{margin:6px 0 0;padding-top:10px;border-top:1px solid var(--line);font-size:12.5px;color:var(--muted)}
.sx-e{position:relative;z-index:1;align-self:flex-start;margin-top:auto;padding-top:10px;font:600 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--gold);text-decoration:none}
.sx-e:hover{text-decoration:underline}
.sx-empty{color:var(--muted);margin:16px 0 0}
.linkish{background:none;border:0;padding:0;color:var(--gold);font:inherit;text-decoration:underline;cursor:pointer}
.sx-trk{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px 28px;align-items:center;margin-top:36px}
.sx-trk h2{margin:8px 0 8px}
.sx-trk p{margin:0;color:var(--muted);max-width:56ch}
.sx-trk-l{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sx-note{font-size:12px;color:var(--muted);margin:28px 0 0;max-width:92ch;text-wrap:pretty}
.sx-note a{color:var(--gold)}
@media (max-width:1120px){.sx-hero{grid-template-columns:minmax(0,1fr)}}
@media (max-width:760px){
  .sx-next{padding:20px;gap:16px}
  .sx-next h2{font-size:34px}
  .sx-next.has-box{grid-template-columns:minmax(0,1fr)}
  .sx-next-art{order:-1;min-height:170px;margin:-4px 0 -8px}
  .sx-next-art .box{width:auto;height:150px}
  .sx-next-art .box img{width:auto;height:100%}
  .sx-trk{grid-template-columns:minmax(0,1fr)}
  .sx-sort{margin-left:0}
}
@media (max-width:540px){
  .sx-grid{grid-template-columns:minmax(0,1fr)}
  .sx-art{height:124px}
  .sx-yr{font-size:66px;bottom:-12px}
  .sx-art > img{top:10px;height:calc(100% - 20px)}
  .sx-b{padding:12px 14px 14px;gap:5px}
  .sx-n{font-size:22px}
  .sx-cd div{min-width:54px;padding:7px 8px 6px}
  .sx-cd b{font-size:21px}
  .sx-tools .chips{width:100%}
}
`;
function indexPage(sets, mk) {
  /* newest first */
  const order = sets.slice().sort((a, b) => b.release.localeCompare(a.release) || a.name.localeCompare(b.name));
  const metaAll = {}; order.forEach(s => { metaAll[s.slug] = setMeta(s); });
  const mOf = s => mk.bySet[s.slug].m;
  const ranked = order.filter(s => mOf(s).sales).sort((a, b) => mOf(b).volume - mOf(a).volume);
  const tot = ranked.reduce((a, s) => ({ v: a.v + mOf(s).volume, n: a.n + mOf(s).sales }), { v: 0, n: 0 });
  const best = T.mergeTop(ranked.map(s => mOf(s).top.slice(0, 1)), 1)[0];
  const bestSet = best && ranked.find(s => mOf(s).top[0] && T.sameSale(mOf(s).top[0], best));
  const years = [...new Set(order.map(yearOf))].sort((a, b) => b - a);
  const span = years[years.length - 1] + ' – ' + years[0];
  const frs = Object.keys(FR).filter(k => order.some(s => s.franchise === k));

  /* hero: the next release out (or the newest), and the most traded sets */
  const ns = order.filter(isUpcoming).sort((a, b) => a.release.localeCompare(b.release))[0] || order.find(isNew) || order[0];
  const up = isUpcoming(ns);
  const firstSentence = t => { const m = String(t || '').match(/^.*?[.!?](?=\s|$)/); return m ? m[0] : String(t || ''); };
  const facts = [[cardsOf(ns, 'base'), allBase(ns) ? 'cards' : 'base cards'], [nPars(ns), 'parallels'], [ns.sections.filter(s => s.kind === 'insert').length, 'insert sets'],
    [ns.sections.filter(s => s.kind === 'auto').length, 'autograph sets']].filter(f => f[0]);
  const hero = `<div class="sx-hero">
  <div class="card sx-next${boxOf(ns) ? ' has-box' : ''}" style="--lc:${frOf(ns).color}">
    <div>
      <p class="label">${up ? 'Out next' : 'Just released'} &middot; ${esc(fmtDate(ns.release))}</p>
      <h2><a href="/sets/${ns.slug}">${esc(ns.name)}</a></h2>
      <p class="sx-next-t">${esc(firstSentence(ns.about))}</p>
      <ul class="sx-next-f">${facts.map(([v, l]) => `<li><b>${num(v)}</b> ${l}</li>`).join('')}</ul>
      ${up ? `<div class="sx-cd" data-cd="${ns.release}" role="timer" aria-label="Time until release"><div><b>${esc(shortDate(ns.release).replace(/,? \d{4}$/, ''))}</b><span>release day</span></div></div>` : ''}
      <div class="btn-row"><a class="btn" href="/sets/${ns.slug}">See the checklist &rarr;</a><a class="btn ghost" href="${esc(ebayUrl(ebayQ(ns), '', 'sets-hero'))}" target="_blank" rel="noopener sponsored">${up ? 'Pre-orders' : 'Shop it'} on eBay &#8599;</a></div>
    </div>
    ${boxOf(ns) ? `<a class="sx-next-art" href="/sets/${ns.slug}" tabindex="-1" aria-hidden="true">${T.boxArt(boxOf(ns), '')}</a>` : ''}
  </div>
  <div class="card sx-lbw">
    <div class="sec-h"><h2>Most traded sets</h2><span class="label">verified sales</span></div>
    <ol class="sx-lb" id="sxLb">${T.leaders(ranked.map(s => ({ slug: s.slug, m: mOf(s) })), metaAll)}</ol>
    <p class="sx-lbn">Every verified sale whose listing names the set. Sort the grid below by <b>Most traded</b> for the full ranking.</p>
  </div>
</div>`;

  const kpi = (l, v, s, k, cls) => `<div class="card kpi"><p class="label">${l}</p><p class="kpi-v${cls ? ' ' + cls : ''}"${k ? ` data-k="${k}"` : ''}>${v}</p><p class="kpi-s"${k ? ` data-k="${k}v"` : ''}>${s}</p></div>`;
  const kpis = `<div class="kpis">` +
    kpi('Sets covered', order.length, esc(span) + ' &middot; ' + frs.map(k => esc(FR[k].name.replace(/^Disney Lorcana$/, 'Lorcana'))).join(', ').replace(/, ([^,]*)$/, ' &amp; $1')) +
    `<div class="card kpi"><p class="label">Tracked across sets</p><p class="kpi-v" data-k="vol">${T.moneyShort(tot.v)}</p><p class="kpi-s" data-k="n">${num(tot.n)} verified sales</p></div>` +
    kpi('Most traded set', ranked[0] ? esc(ranked[0].short) : '—', ranked[0] ? T.moneyShort(mOf(ranked[0]).volume) + ' &middot; ' + num(mOf(ranked[0]).sales) + ' sales' : '', 'topset', 'txt') +
    kpi('Highest sale', best ? T.money(best.p) : '—', best ? `<a href="${esc(T.saleHref(best))}"><b>${esc(baseName((byId[best.d] || { name: best.d }).name))}</b> &middot; ${esc(bestSet ? bestSet.short : '')}</a>` : '', 'best') +
    `</div>`;

  const cards = order.map((s, i) => {
    const m = mOf(s), fr = frOf(s);
    const tag = isUpcoming(s) ? `<span class="sx-tag up">Out ${esc(shortDate(s.release).replace(/,? \d{4}$/, ''))}</span>` : isNew(s) ? '<span class="sx-tag">New</span>' : '';
    const total = s.sections.reduce((a, x) => a + x.cards.length, 0);
    const spec = [allBase(s) ? num(total) + ' cards' : num(cardsOf(s, 'base')) + '-card base', nPars(s) ? num(nPars(s)) + ' parallels' : '', (isUpcoming(s) ? 'out ' : 'released ') + relShort(s)].filter(Boolean).join(' &middot; ');
    return `<article class="sx card" data-set="${s.slug}" data-year="${yearOf(s)}" data-line="${s.franchise}" data-order="${i}" data-vol="${Math.round(m.volume)}" data-top="${m.top[0] ? Math.round(m.top[0].p) : 0}" data-n90="${m.sales_90d}" style="--lc:${fr.color}">
  <div class="sx-art" data-art><span class="sx-yr" aria-hidden="true">${yearOf(s)}</span><span class="sx-ln">${esc(fr.name)}</span>${boxOf(s) ? T.boxArt(boxOf(s), '') : T.cardArt(m)}</div>
  <div class="sx-b">
    <p class="sx-l"><span class="label">${esc(s.maker)}</span>${tag}</p>
    <h3 class="sx-n"><a class="stretch" href="/sets/${s.slug}">${esc(s.name.replace(/^\d{4} /, ''))}</a></h3>
    <p class="sx-s">${spec}</p>
    <div class="sx-m" data-m>${T.cardMarket(m, metaAll[s.slug], byId)}</div>
    <a class="sx-e" href="${esc(ebayUrl(ebayQ(s), '', 'sets-idx-' + s.slug))}" target="_blank" rel="noopener sponsored">Shop on eBay &#8599;</a>
  </div>
</article>`;
  }).join('\n');

  const chips = (attr, label, opts) => `<div class="chips" role="group" aria-label="${label}">` +
    opts.map(([v, t], i) => `<button class="chip" type="button" data-${attr}="${v}" aria-pressed="${i === 0}">${t}</button>`).join('') + `</div>`;
  const grid = `<section class="sec" aria-labelledby="h-all">
  <div class="sec-h"><h2 id="h-all">All sets</h2><span class="label" id="sxCount">${order.length} sets</span></div>
  <div class="sx-tools noprint">
    ${chips('fy', 'Filter by year', [['all', 'All years']].concat(years.map(y => [y, y])))}
    ${chips('fl', 'Filter by franchise', [['all', 'All franchises']].concat(frs.map(k => [k, FR[k].name.replace(/^Disney Lorcana$/, 'Lorcana')])))}
    <label class="sx-sort"><span class="label">Sort</span><select id="sxSort"><option value="new">Newest first</option><option value="vol">Most traded</option><option value="top">Highest sale</option><option value="hot">Busiest, last 90 days</option></select></label>
  </div>
  <div class="sx-grid" id="sxGrid">
${cards}
  </div>
  <p class="sx-empty" id="sxEmpty" hidden>No sets match those filters. <button type="button" class="linkish" id="sxReset">Show every set</button></p>
</section>`;

  /* collection checklists: the characters with the most cards in these sets */
  const nCards = {};
  order.forEach(s => charactersIn(s).forEach(({ d, cards }) => { nCards[d.id] = (nCards[d.id] || 0) + cards.length; }));
  const pages = D.checklistPages || {};
  const trackIds = Object.keys(nCards).filter(id => pages[id] && byId[id]).sort((a, b) => nCards[b] - nCards[a]).slice(0, 10);
  const tracker = `<section class="card pad sx-trk" aria-labelledby="h-trk">
  <div><p class="label">Collection checklists</p><h2 id="h-trk">Track your own run</h2><p>Every card and parallel from these sets for ${Object.keys(pages).length} characters: tick what you own and see what\u2019s left to chase. Saved on your device, no sign-up.</p></div>
  <div class="sx-trk-l">${trackIds.map(id => `<a class="chip" href="/${esc(pages[id])}">${esc(baseName(byId[id].name))}</a>`).join('')}<a class="more" href="/#checklists">All character checklists &rarr;</a></div>
</section>`;

  const body = `<div class="view-head">
  <div>
    <p class="eyebrow">Every set on the Index &middot; ${esc(span)}</p>
    <h1 id="h-sets" tabindex="-1">Set checklists</h1>
    <p class="lede">Every card, every parallel and the published odds for ${order.length} pop-culture releases \u2014 Topps Chrome, Masterwork, Disney Lorcana and more \u2014 and what each set\u2019s cards actually sell for.</p>
  </div>
  <span class="status" id="sxLive" data-state="curated"><i></i>As of ${esc(T.fmtDate(TODAY))}</span>
</div>
${kpis}
${hero}
${grid}
<div data-nl-signup></div>
${tracker}
<p class="sx-note">How sets are counted: a sale belongs to a set when its listing title gives the year and names the product (\u201c2025 Topps Chrome Disney \u2026\u201d) and it sold after the set came out; sister products that share the name, like Sapphire Edition, Chrome Black or Mint, are left out. Prices are as reported by the auction house or marketplace, with Goldin\u2019s buyer\u2019s premium included; hand-verified record sales are included. Release dates for upcoming sets are the maker\u2019s and can move. <a href="/#releases">Release calendar</a>.</p>
${jsonScript('setx', { sets: metaAll, x: Object.fromEntries(order.map(s => [s.slug, mk.bySet[s.slug].x])) })}`;

  const canonical = `${SITE}/sets`;
  const desc = `Checklists for ${order.length} pop-culture card sets from ${span.replace(' – ', ' to ')} \u2014 every card, parallel and the published odds \u2014 plus what each set\u2019s cards sell for: ${T.moneyShort(tot.v)} across ${num(tot.n)} verified sales.`;
  return SHELL.open({
    title: 'Pop Culture Card Set Checklists & Values \u2014 Topps Chrome, Star Wars, Marvel, Lorcana | Pop Card Index',
    desc, canonical, css: SETS_CSS, crumbs: [['Set checklists', '']], current: '/sets',
    jsonld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'CollectionPage', name: 'Pop Culture Trading Card Set Checklists', url: canonical, description: desc,
        mainEntity: { '@type': 'ItemList', numberOfItems: order.length, itemListElement: order.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, url: `${SITE}/sets/${s.slug}` })) } },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Pop Card Index', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Set checklists', item: canonical }] }
    ] }
  }) + body + SHELL.close({ scripts: ['<script src="/sets/market.js" defer></script>'] });
}
const num = n => Math.round(Number(n) || 0).toLocaleString('en-US');

/* ---------- run ---------- */
(async () => {
const sets = fs.readdirSync(dataDir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')));
for (const set of sets) {
  if (!MATCH[set.slug]) throw new Error('tools/data/set-match.json has no rule for ' + set.slug);
  /* no sale from before a set came out is its sale ("2026 Masterwork" sold in July 2026 was last year's set) */
  const m = MATCH[set.slug], after = d => new Date(Date.parse(set.release + 'T12:00:00Z') + d * 864e5).toISOString().slice(0, 10);
  set.match = Object.assign({ none: [] }, m, m.year ? { by: set.maker.toLowerCase() } : {}, { from: after(m.older ? 0 : -30) }, m.older ? { graded: after(30) } : {});
}
/* two sets that go by one name (sets/market.js: ofTwo): each rule gets both sets' card numbers, by character */
const numbers = set => Object.fromEntries(charactersIn(set).map(x => [x.d.id, [...new Set(x.cards.map(y => T.noKey(y.c.no)))].join(' ')]));
for (const [set, twin] of sets.filter(s => s.match.twin).map(s => [s, sets.find(x => x.slug === s.match.twin)])) {
  if (!twin) throw new Error('tools/data/set-match.json: ' + set.slug + ' has a twin that is not a set: ' + set.match.twin);
  set.match.nos = numbers(set);
  set.match.twin = { slug: twin.slug, from: twin.match.from, graded: twin.match.graded, named: twin.match.named, words: twin.match.words, nos: numbers(twin) };
}
const mk = await MK.setMarket(sets);
fs.mkdirSync(path.join(root, 'sets'), { recursive: true });
for (const set of sets) fs.writeFileSync(path.join(root, 'sets', set.slug + '.html'), setPage(set, mk));
fs.writeFileSync(path.join(root, 'sets', 'index.html'), indexPage(sets, mk));
console.log('market: ' + sets.map(s => s.slug + ' ' + mk.bySet[s.slug].m.sales).join(', '));

const perPage = {};
for (const set of sets) for (const x of charactersIn(set)) {
  const cl = D.checklistPages[x.d.id];
  if (!cl) { console.warn('no checklist page for ' + x.d.id); continue; }
  (perPage[cl] || (perPage[cl] = [])).push({ set, cards: x.cards, d: x.d });
}
/* pages that once had a set section but no longer match still get cleaned */
for (const cl of Object.values(D.checklistPages)) {
  const file = path.join(root, cl + '.html');
  if (!fs.existsSync(file)) continue;
  const had = /<!--set:/.test(fs.readFileSync(file, 'utf8'));
  if (!perPage[cl] && !had) continue;
  /* each set is inserted at the top of the page, so going oldest to newest leaves the newest release first */
  const r = updateChecklist(file, (perPage[cl] || []).slice().sort((a, b) => a.set.release.localeCompare(b.set.release)));
  console.log(`${cl}: ${(perPage[cl] || []).map(x => x.set.slug + ' ' + x.cards.length + ' cards').join(', ') || 'cleaned'} -> ${r.nSets} sets, ${r.nVar} variations, ${r.nGrail} grails`);
}
/* which Index characters each set holds, most cards first: build_data.js uses it for the release calendar's
   "characters to watch", so those chips always match the checklist */
const setChars = Object.fromEntries(sets.map(set => [set.slug,
  charactersIn(set).sort((a, b) => b.cards.length - a.cards.length).map(x => ({ id: x.d.id, cards: x.cards.length }))]));
fs.writeFileSync(path.join(__dirname, 'data', 'set_characters.json'), JSON.stringify(setChars, null, 1) + '\n');
/* each set's whole sales rule, for the release calendar (tools/build_releases.js) */
fs.writeFileSync(path.join(__dirname, 'data', 'set_rules.json'), '{\n' + sets.map(s => JSON.stringify(s.slug) + ': ' + JSON.stringify(s.match)).join(',\n') + '\n}\n');
console.log('sets: ' + sets.map(s => s.slug).join(', ') + ' + sets/index.html + tools/data/set_characters.json + set_rules.json');
})().catch(e => { console.error(e); process.exit(1); });
