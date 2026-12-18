#!/usr/bin/env node
/* Set checklists from tools/data/sets/<slug>.json (written by tools/topps_checklist.py):

     node tools/build_sets.js && node tools/build_data.js

   1. sets/<slug>.html — the full set checklist (every card, parallel and its odds)
   2. sets/index.html  — the list of set checklists
   3. each character checklist page (<name>-card-checklist.html) gets a section per set with
      that character's cards × every parallel, between <!--set:<slug>--> markers, so a re-run
      replaces it; header counts, the spectrum and the grail board are recounted.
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
const TODAY = new Date().toISOString().slice(0, 10);

/* which Pop characters a card shows: its subject (and alias) on base/insert/relic cards, the
   characters signed for on autographs — never the film title, or every "Deadpool & Wolverine"
   cast autograph would land on both boards */
const ALIASES = { spiderman: ['Peter Parker'], wolverine: ['Logan'], 'darth-maul': ['Maul'] };
/* a different person under the character's name: not their card */
const EXCLUDE = { spiderman: /Spider-Man 2099/i, venom: /Anti-Venom|She-Venom|Kid Venom|Agent Venom/i, wolverine: /Laura Kinney|X-23/i,
  deadpool: /Lady Deadpool|Deadpool 2099/i };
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
      const hits = cands.filter(x => x.re.test(f) && !(x.ex && x.ex.test(f)));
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
  if (sec.kind !== 'auto' && !ps.some(p => p.name === 'Base')) ps.unshift({ name: 'Base', odds: {}, only: '', oneOfOne: false, implied: true });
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

/* ---------- character checklist pages ---------- */
function cardTitle(sec, c) {
  if (sec.kind === 'base') return '#' + c.no;
  if (sec.kind === 'auto') return c.no + ' ' + c.name + ' Auto';
  return c.no + ' ' + sec.name;
}
function rowLabel(sec, c, p) {
  const t = cardTitle(sec, c);
  if (sec.kind === 'base') return t + ' ' + verLabel(p);
  return p.name === 'Base' ? t + (p.only ? ' (' + p.only + ' only)' : '') : t + ' \u00b7 ' + verLabel(p);
}
function checklistSection(set, cards) {
  const year = set.release.slice(0, 4);
  const blocks = [], spec = [], grails = [];
  let n = 0;
  for (const { sec, c } of cards) {
    const vs = versions(sec), bows = [], rows = [];
    for (const p of vs) {
      const label = rowLabel(sec, c, p), k = set.name + '|' + label, sw = swatch(p.name);
      const kind = sec.kind === 'base' ? (p.name === 'Base' ? 'base' : 'parallel') : sec.kind === 'relic' ? 'insert' : sec.kind;
      const ex = sec.kind === 'base' ? '' : '<span class="ex">' + (sec.kind === 'relic' ? 'relic' : sec.kind) + '</span>';
      const pr = p.oneOfOne ? '1/1' : p.run ? '/' + p.run : '\u2014';
      const grail = p.oneOfOne || (p.run && p.run <= 5);
      const txt = [label, sec.name, set.name, c.sub, c.extra].filter(Boolean).join(' ').toLowerCase();
      bows.push('<i style="background:' + sw + '"></i>');
      rows.push('<div class="row" data-k="' + esc(k) + '" data-kind="' + kind + '" data-txt="' + esc(txt) + '"><span class="tick">\u25cb</span><i class="sw" style="background:' + sw + '"></i>' +
        '<span class="nm">' + esc(label) + ex + '</span><span class="pr">' + pr + '</span></div>');
      spec.push('<i data-k="' + esc(k) + '" style="background:' + sw + '"></i>');
      if (grail) grails.push('<div class="gr" data-k="' + esc(k) + '"><i class="sw" style="background:' + sw + '"></i><span class="t"><b>' + esc(label) + '</b><span>' + esc(set.name) + ' \u00b7 ' + pr + '</span></span><span class="st">MISSING</span></div>');
      n++;
    }
    blocks.push('<div class="card"><div class="rainbow">' + bows.join('') + '</div><div class="rows">' + rows.join('') + '</div></div>');
  }
  const section = '<section class="set open" data-set="' + esc(set.name) + '"><button class="sethead" type="button"><span class="caret">\u25b6</span><span class="t"><span class="name">' + esc(set.name) + '</span>' +
    '<span class="meta">' + year + ' \u00b7 ' + n + ' variations</span></span><span class="cnt"><b>0</b>/' + n + '</span></button>' +
    '<div class="setbar"><i></i></div><div class="setbody"><p style="margin:2px 0 10px;font-size:12px"><a href="/sets/' + set.slug + '" style="color:var(--gold)">Full ' + esc(set.name) + ' checklist &rarr;</a></p>' + blocks.join('') + '</div></section>';
  return { section, spec: spec.join(''), grails: grails.join(''), n };
}
function wrapMark(slug, html) { return '<!--set:' + slug + '-->' + html + '<!--/set:' + slug + '-->'; }
function stripMarks(s) { return s.replace(/<!--set:([a-z0-9-]+)-->[\s\S]*?<!--\/set:\1-->/g, ''); }
function updateChecklist(file, sets) {
  let s = stripMarks(fs.readFileSync(file, 'utf8'));
  for (const { set, cards } of sets) {
    const x = checklistSection(set, cards);
    s = s.replace('<main id="sets">', '<main id="sets">' + wrapMark(set.slug, x.section));
    s = s.replace('<div id="spectrum">', '<div id="spectrum">' + wrapMark(set.slug, x.spec));
    const g = s.match(/(<section id="grails">[\s\S]*?<div class="gsub">[^<]*<\/div>\s*)/);
    if (!g) throw new Error(file + ': no grail board');
    s = s.replace(g[1], g[1] + wrapMark(set.slug, x.grails));
  }
  /* recount the header from what's on the page now */
  const main = s.slice(s.indexOf('<main id="sets">'), s.indexOf('</main>'));
  const nSets = (main.match(/<section class="set[ "]/g) || []).length;
  const nVar = (main.match(/<div class="row" /g) || []).length;
  const grail = s.slice(s.indexOf('<section id="grails">'));
  const nGrail = (grail.slice(0, grail.indexOf('</section>')).match(/<div class="gr" /g) || []).length;
  s = s.replace(/(<div class="sub">[^<·]*·\s*)\d+ sets? · \d+ variations(<\/div>)/, `$1${nSets} sets · ${nVar} variations$2`)
       .replace(/(<b id="rSets">)\d+(<\/b>)/, `$1${nSets}$2`)
       .replace(/(<b id="rVar">)\d+(<\/b>)/, `$1${nVar}$2`)
       .replace(/(<b id="rGrail">)\d+(<\/b>)/, `$1${nGrail}$2`);
  fs.writeFileSync(file, s);
  return { nSets, nVar, nGrail };
}

/* ---------- set pages ---------- */
const EBAY_CAMPID = D.ebayCampid || '';
const ebay = (q, slug) => 'https://www.ebay.com/sch/i.html?_nkw=' + encodeURIComponent(q) + '&customid=' + encodeURIComponent('set-' + slug) +
  (EBAY_CAMPID ? '&mkevt=1&mkcid=1&mkrid=711-53200-19255-0&campid=' + encodeURIComponent(EBAY_CAMPID) + '&toolid=10001' : '');
const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const KIND = { base: 'Base set', insert: 'Insert', auto: 'Autographs', relic: 'Relics' };

const CSS = `
:root{--bg:#eef1f0;--panel:#fff;--panel2:#f4f7f6;--line:#dbe2df;--teal:#0b7b71;--gold:#8c6319;--txt:#17201e;--muted:#5a665f;--red:#ED1C24;--btn-ink:#fff;
  --shadow:0 1px 2px rgba(16,24,20,.05),0 10px 26px -18px rgba(16,24,20,.22);--r:14px;
  --disp:'Saira Condensed','Arial Narrow',system-ui,sans-serif;--sans:'Sora',system-ui,-apple-system,'Segoe UI',sans-serif;--mono:'JetBrains Mono',ui-monospace,Menlo,monospace}
html[data-theme="tron"]{--bg:#000409;--panel:#04121b;--panel2:#071a24;--line:#0c3a44;--teal:#22e9ff;--gold:#ffd23f;--txt:#d6faff;--muted:#7fa9b2;--btn-ink:#021016;--shadow:0 14px 32px -20px rgba(0,0,0,.85)}
*{box-sizing:border-box}html{color-scheme:light}html[data-theme="tron"]{color-scheme:dark}
body{margin:0;background:var(--bg);color:var(--txt);font:14px/1.5 var(--sans);-webkit-font-smoothing:antialiased}
a{color:inherit}[hidden]{display:none!important}
.skip{position:absolute;left:12px;top:-80px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-weight:600;z-index:9}.skip:focus{top:12px}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.top-in{max-width:1180px;margin:0 auto;padding:12px 24px;display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.brand{font:800 22px/.9 var(--disp);text-transform:uppercase;text-decoration:none;letter-spacing:.5px}.brand .red{color:var(--red)}.brand-logo{display:block;width:142px;height:26px;color:var(--txt)}
.crumb{font:600 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}.crumb a{text-decoration:none}.crumb a:hover{color:var(--txt)}.crumb b{color:var(--txt)}
.theme{margin-left:auto;display:inline-flex;border:1px solid var(--line);border-radius:999px;padding:3px;background:var(--panel)}
.theme button{border:0;background:none;color:var(--muted);font:600 10px var(--mono);letter-spacing:.12em;text-transform:uppercase;padding:6px 12px;border-radius:999px;cursor:pointer}
.theme button[aria-pressed="true"]{background:var(--txt);color:var(--bg)}
main{max-width:1180px;margin:0 auto;padding:28px 24px 48px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow)}
.eyebrow{font:600 11px var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin:0}
h1{font:800 clamp(34px,5vw,56px)/.95 var(--disp);text-transform:uppercase;margin:8px 0 12px;letter-spacing:.3px}
h2{font:800 24px/1 var(--disp);text-transform:uppercase;margin:0;letter-spacing:.3px}
.lede{color:var(--muted);max-width:760px;margin:0}
.when{display:inline-flex;align-items:center;gap:8px;margin:14px 0 0;font:600 11px var(--mono);letter-spacing:.1em;text-transform:uppercase;border:1px solid var(--line);border-radius:999px;padding:5px 12px;background:var(--panel)}
.when i{width:8px;height:8px;border-radius:50%;background:var(--gold)}
.kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin:22px 0}
.kpi{padding:14px 16px}.kpi .l{font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.kpi b{display:block;font:700 26px/1.1 var(--mono);margin-top:8px;font-variant-numeric:tabular-nums}
.btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
.btn{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 16px;border-radius:10px;border:1px solid var(--txt);background:var(--txt);color:var(--bg);font-weight:600;text-decoration:none}
.btn.ghost{background:var(--panel);color:var(--txt);border-color:var(--line)}.btn:hover{filter:brightness(1.08)}
.sec{margin-top:30px}.sec-h{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:12px}.sec-h .l{font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.chars{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.ch{padding:14px 16px;border-top:3px solid var(--tc)}.ch b{display:block;font-size:15px}.ch span{display:block;font-size:12px;color:var(--muted);margin:2px 0 10px}
.ch a{font:600 10.5px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--gold);text-decoration:none;margin-right:12px}.ch a:hover{text-decoration:underline}
.jump{display:flex;flex-wrap:wrap;gap:6px}
.jump a{font:600 11px var(--sans);text-decoration:none;border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:6px 11px;color:var(--muted)}.jump a:hover{color:var(--txt);border-color:var(--muted)}
.jump a b{color:var(--txt);font-family:var(--mono);margin-left:4px}
.filter{display:flex;gap:10px;align-items:center;margin:16px 0 4px;flex-wrap:wrap}
.filter input[type=search]{flex:1;min-width:220px;height:44px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--txt);padding:0 14px;font:inherit;font-size:16px}
.filter label{font-size:13px;color:var(--muted);display:inline-flex;gap:6px;align-items:center}.filter input[type=checkbox]{width:18px;height:18px;accent-color:var(--gold)}
.count{font:600 11px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin:6px 0 0}
.ss{margin-top:22px;padding:18px 20px}
.ss .sec-h{margin-bottom:8px}.ss h2{font-size:22px}
.pars{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.par{display:inline-flex;align-items:center;gap:6px;font-size:12px;border:1px solid var(--line);border-radius:8px;padding:4px 8px;background:var(--panel2)}
.par i{width:14px;height:14px;border-radius:4px;flex:0 0 auto}.par em{font:600 10.5px var(--mono);font-style:normal;color:var(--muted)}.par .oo{font:700 9.5px var(--mono);color:var(--gold)}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:left;font:600 10px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);padding:6px 8px;border-bottom:1px solid var(--line)}
td{padding:7px 8px;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent);vertical-align:top}
td.no{font:600 12px var(--mono);white-space:nowrap;color:var(--muted);width:1%}
td .s{display:block;color:var(--muted);font-size:12px}
tr.ours td{background:color-mix(in srgb,var(--gold) 9%,transparent)}
.tag{display:inline-block;font:700 9px var(--mono);letter-spacing:.12em;text-transform:uppercase;border:1px solid var(--line);border-radius:4px;padding:1px 5px;margin-left:6px;vertical-align:1px;color:var(--muted)}
.tag.us{border-color:var(--gold);color:var(--gold);text-decoration:none}
.scroll{overflow-x:auto}
details{margin-top:12px}summary{cursor:pointer;font:600 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--gold)}
.odds td:not(:first-child),.odds th:not(:first-child){text-align:right;font-family:var(--mono);white-space:nowrap}
.note{font-size:12px;color:var(--muted);max-width:820px}
.foot{max-width:1180px;margin:0 auto;padding:20px 24px 40px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}
.foot nav{display:flex;flex-wrap:wrap;gap:8px 16px;margin-bottom:12px}.foot nav a{text-decoration:none;font:600 10.5px var(--mono);letter-spacing:.1em;text-transform:uppercase}.foot nav a:hover{color:var(--gold)}
.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.li{display:block;padding:18px 20px;text-decoration:none}.li:hover{border-color:var(--muted)}.li b{display:block;font:800 22px/1 var(--disp);text-transform:uppercase;margin:8px 0}.li span{color:var(--muted);font-size:13px}
@media (max-width:980px){.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:560px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.top-in,main{padding-left:16px;padding-right:16px}.ss{padding:14px 12px}td{padding:6px 5px}.hide-s{display:none}}
@media print{.top,.filter,.jump,.btns{display:none}}
`;
const THEME_HEAD = `<script>(function(){var t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'tron':'light';try{var s=JSON.parse(localStorage.getItem('popCardIndex:v1')||'{}');if(s.theme==='tron'||s.theme==='light')t=s.theme;}catch(e){}document.documentElement.setAttribute('data-theme',t);})();</script>`;
const THEME_JS = `(function(){var bs=document.querySelectorAll('[data-theme-set]');function set(t,save){document.documentElement.setAttribute('data-theme',t);bs.forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.themeSet===t))});if(save){try{var k='popCardIndex:v1',s=JSON.parse(localStorage.getItem(k)||'{}');s.theme=t;localStorage.setItem(k,JSON.stringify(s));localStorage.removeItem('popcl:theme')}catch(e){}}}
set(document.documentElement.getAttribute('data-theme')==='tron'?'tron':'light');bs.forEach(function(b){b.onclick=function(){set(b.dataset.themeSet,true)}})})();`;
function page({ title, desc, canonical, crumb, body, script }) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="https://www.popcardindex.com${canonical}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Pop Card Index">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="https://www.popcardindex.com${canonical}">
${THEME_HEAD}
<link rel="icon" href="/favicon.ico?v=star1" sizes="48x48">
<link rel="icon" href="/icon.svg?v=star1" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=star1">
<link rel="manifest" href="/site.webmanifest?v=star1">
<meta property="og:image" content="https://www.popcardindex.com/og-image.png"><meta name="twitter:image" content="https://www.popcardindex.com/og-image.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@600;700;800&family=Sora:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="top-in">
  <a class="brand" href="/" aria-label="Pop Card Index home"><svg class="brand-logo" viewBox="0 0 523 96" aria-hidden="true"><use href="/img/logo.svg#logo"/></svg></a>
  <div class="crumb">${crumb}</div>
  <div class="theme" role="group" aria-label="Theme"><button type="button" data-theme-set="light" aria-pressed="true">Light</button><button type="button" data-theme-set="tron" aria-pressed="false">Dark</button></div>
</div></header>
<main id="main">
${body}
</main>
<footer class="foot">
  <nav aria-label="Site pages"><a href="/">Market overview</a><a href="/#sales">Sales archive</a><a href="/#checklists">Character checklists</a><a href="/sets">Set checklists</a><a href="/#releases">Release calendar</a></nav>
  Pop Card Index is an independent market tracker and is not affiliated with, endorsed by, or sponsored by Topps, Fanatics, Disney, Lucasfilm, Marvel, eBay or any other referenced brand. All trademarks are the property of their respective owners. Some outbound links are affiliate links; we may earn a commission.
</footer>
<script>${THEME_JS}${script || ''}</script>
</body>
</html>
`;
}

function parChip(p, channels) {
  const odds = channels.map(c => p.odds[c] && p.odds[c] !== '-' ? (channels.length > 1 ? c + ' ' : '') + p.odds[c] : '').filter(Boolean);
  return '<span class="par" title="' + esc(p.name + (odds.length ? ' \u2014 ' + odds.join(', ') : '')) + '"><i style="background:' + swatch(p.name) + '"></i>' + esc(verLabel(p)) +
    (p.oneOfOne ? '<span class="oo">1/1</span>' : p.run ? '<span class="oo">/' + p.run + '</span>' : '') + (odds[0] ? '<em>' + esc(odds[0].replace(/^Hobby /, '')) + '</em>' : '') + '</span>';
}
function setPage(set) {
  const chars = charactersIn(set);
  const ours = new Map();
  chars.forEach(({ d, cards }) => cards.forEach(({ c }) => { (ours.get(c) || ours.set(c, []).get(c)).push(d); }));
  const count = k => set.sections.filter(s => s.kind === k).reduce((a, s) => a + s.cards.length, 0);
  const released = set.release <= TODAY;
  const nPar = set.sections.reduce((a, s) => a + s.parallels.length, 0);
  const hasRuns = set.sections.some(s => s.parallels.some(p => p.run && p.run > 1));
  const kpis = [['Base cards', count('base')], ['Insert cards', count('insert')], ['Autographs', count('auto')], ['Relics', count('relic')],
    ['Parallels', nPar], ['Sketch artists', set.sketch.artists]].filter(x => x[1]);
  const secId = s => 's-' + slugify(s.name);
  const charCards = chars.map(({ d, cards }) => {
    const nVar = cards.reduce((a, { sec }) => a + versions(sec).length, 0);
    const cl = D.checklistPages[d.id];
    return '<div class="card ch" style="--tc:' + esc(d.color || '#8a968f') + '"><b>' + esc(d.name) + '</b><span>' + cards.length + ' card' + (cards.length === 1 ? '' : 's') + ' \u00b7 ' + nVar + ' variations to chase</span>' +
      (cl ? '<a href="/' + cl + '">Checklist &rarr;</a>' : '') + '<a href="/#' + d.id + '">Market board &rarr;</a></div>';
  }).join('');
  const sections = set.sections.map(s => {
    const cols = s.kind === 'auto' ? ['#', 'Signer', 'Character', ''] : ['#', 'Card', s.cards.some(c => c.extra) ? 'From' : '', ''];
    const rows = s.cards.map(c => {
      const us = ours.get(c) || [];
      const txt = [c.no, c.name, c.sub, c.extra].concat(us.map(d => d.name)).join(' ').toLowerCase();
      const ch = c.sub;
      return '<tr' + (us.length ? ' class="ours"' : '') + ' data-txt="' + esc(txt) + '"><td class="no">' + esc(c.no) + '</td>' +
        '<td>' + esc(c.name) + (c.debut ? '<span class="tag">Debut</span>' : '') + (s.kind !== 'auto' && ch ? '<span class="s">' + esc(ch) + '</span>' : '') + '</td>' +
        '<td' + (s.kind === 'auto' ? '' : ' class="hide-s"') + '>' + (s.kind === 'auto' ? esc(c.sub) + (c.extra ? '<span class="s">' + esc(c.extra) + '</span>' : '') : esc(c.extra)) + '</td>' +
        '<td>' + us.map(d => '<a class="tag us" href="/' + (D.checklistPages[d.id] || '#' + d.id) + '">' + esc(baseName(d.name)) + '</a>').join('') + '</td></tr>';
    }).join('');
    const pars = versions(s);
    return '<section class="card ss" id="' + secId(s) + '" aria-labelledby="h-' + secId(s) + '"><div class="sec-h"><h2 id="h-' + secId(s) + '">' + esc(s.name) + '</h2><span class="l">' + KIND[s.kind] + ' \u00b7 ' + s.cards.length + ' card' + (s.cards.length === 1 ? '' : 's') + '</span></div>' +
      '<div class="pars" aria-label="Versions">' + pars.map(p => parChip(p, set.channels)).join('') + '</div>' +
      '<div class="scroll"><table><thead><tr>' + cols.map((c, i) => '<th' + (i === 2 && s.kind !== 'auto' ? ' class="hide-s"' : '') + '>' + c + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div></section>';
  }).join('');
  const sketch = set.sketch.artists ? '<section class="card ss" id="s-sketch-cards"><div class="sec-h"><h2>Sketch cards</h2><span class="l">One of one \u00b7 ' + set.sketch.artists + ' artists</span></div>' +
    '<div class="pars">' + set.sketch.odds.map(p => parChip(p, set.channels)).join('') + '</div><p class="note">Hand-drawn one-of-ones from ' + set.sketch.artists + ' artists. Topps lists the artists, not the characters they drew.</p></section>' : '';
  const oddsTable = '<details><summary>Full odds sheet (' + set.oddsTable.length + ' rows)</summary><div class="scroll"><table class="odds"><thead><tr><th>Card</th>' + set.channels.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
    set.oddsTable.map(r => '<tr><td>' + esc(r.name) + '</td>' + set.channels.map(c => '<td>' + esc(r.odds[c]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></details>';
  const total = set.sections.reduce((a, s) => a + s.cards.length, 0);
  const body = `
<p class="eyebrow">Set checklist \u00b7 ${esc(set.maker)}</p>
<h1>${esc(set.name)}</h1>
<p class="lede">${esc(set.about)}</p>
<p class="when"><i></i>${released ? 'Released' : 'Releases'} ${esc(fmtDate(set.release))}</p>
<div class="kpis">${kpis.map(([l, v]) => '<div class="card kpi"><div class="l">' + l + '</div><b>' + v.toLocaleString('en-US') + '</b></div>').join('')}</div>
<div class="btns"><a class="btn" href="${esc(ebay(set.name, set.slug))}" target="_blank" rel="noopener sponsored">Shop ${esc(set.short)} on eBay &nearr;</a>${set.checklist ? `<a class="btn ghost" href="${esc(set.checklist)}" target="_blank" rel="noopener">${esc(set.checklistLabel || set.maker + ' checklist (PDF)')} &nearr;</a>` : ''}${set.odds ? `<a class="btn ghost" href="${esc(set.odds)}" target="_blank" rel="noopener">Odds (PDF) &nearr;</a>` : ''}${set.page ? `<a class="btn ghost" href="${esc(set.page)}" target="_blank" rel="noopener">${esc(set.pageLabel || set.maker + ' release page')} &nearr;</a>` : ''}</div>
${chars.length ? `<section class="sec" aria-labelledby="h-chars"><div class="sec-h"><h2 id="h-chars">Characters on the Index</h2><span class="l">Their cards are highlighted below and on their checklists</span></div><div class="chars">${charCards}</div></section>` : ''}
<section class="sec" aria-labelledby="h-all"><div class="sec-h"><h2 id="h-all">The checklist</h2><span class="l">${total.toLocaleString('en-US')} cards \u00b7 ${set.sections.length} sets</span></div>
<nav class="jump" aria-label="Jump to a set">${set.sections.map(s => '<a href="#' + secId(s) + '">' + esc(s.name) + '<b>' + s.cards.length + '</b></a>').join('')}${sketch ? '<a href="#s-sketch-cards">Sketch cards</a>' : ''}</nav>
<div class="filter"><input id="cq" type="search" aria-label="Filter cards" placeholder="Filter by character, signer, card number or film\u2026" autocomplete="off"><label><input type="checkbox" id="cours"> Index characters only</label></div>
<p class="count" id="ccount" aria-live="polite">${total.toLocaleString('en-US')} cards</p>
${sections}${sketch}
</section>
${set.oddsTable.length ? `<section class="sec" aria-labelledby="h-odds"><div class="sec-h"><h2 id="h-odds">Odds</h2><span class="l">Per pack \u00b7 ${set.channels.join(', ')}</span></div>
<p class="note">Odds are ${esc(set.maker)}\u2019s published pack odds. ${hasRuns ? 'Print runs are shown where the odds sheet prints them; ' : esc(set.maker) + ' doesn\u2019t publish print runs for this release, so '}only SuperFractors, printing plates and the one-of-ones ${esc(set.maker)} names are marked 1/1${hasRuns ? ' when no number is printed' : ''}. ${esc(set.maker)} notes that actual contents and odds may vary from the sheet.${set.oddsNote ? ' ' + esc(set.oddsNote) : ''}</p>
${oddsTable}</section>` : ''}
<section class="sec" aria-labelledby="h-src"><div class="sec-h"><h2 id="h-src">Source</h2></div>
<p class="note">${esc(set.sourceNote || ('Card list from ' + (set.checklistNote || set.maker + '\u2019s official checklist') + '.' + (set.oddsTable.length ? '' : ' No odds sheet is available to us for this release, so parallels aren\u2019t listed.')))}</p></section>`;
  const script = `
(function(){var q=document.getElementById('cq'),o=document.getElementById('cours'),n=document.getElementById('ccount'),rows=[].slice.call(document.querySelectorAll('tr[data-txt]')),secs=[].slice.call(document.querySelectorAll('.ss[id^="s-"]'));
function go(){var v=q.value.trim().toLowerCase(),only=o.checked,c=0;rows.forEach(function(r){var ok=(!v||r.dataset.txt.indexOf(v)>=0)&&(!only||r.classList.contains('ours'));r.hidden=!ok;if(ok)c++;});
secs.forEach(function(s){var t=s.querySelectorAll('tr[data-txt]');if(!t.length)return;s.hidden=![].some.call(t,function(r){return !r.hidden});});n.textContent=c.toLocaleString('en-US')+' card'+(c===1?'':'s')+(v||only?' match':'');}
q.addEventListener('input',go);o.addEventListener('change',go);})();`;
  const desc = `${set.name} checklist: all ${total} cards` + (set.oddsTable.length ? ', every parallel with odds' : '') + (chars.length ? `, plus ${chars.map(x => baseName(x.d.name)).join(', ')} cards to chase.` : '.');
  return page({
    title: `${set.name} Checklist — Every Card${nPar ? (set.oddsTable.length ? ', Parallel & Odds' : ' & Parallel') : ''} | Pop Card Index`, desc, canonical: '/sets/' + set.slug,
    crumb: '<a href="/">The Index</a> &nbsp;/&nbsp; <a href="/sets">Set checklists</a> &nbsp;/&nbsp; <b>' + esc(set.short) + '</b>', body, script
  });
}
function indexPage(sets) {
  const body = `
<p class="eyebrow">Every card, every parallel</p>
<h1>Set checklists</h1>
<p class="lede">Full checklists for the releases the Index tracks \u2014 base sets, inserts, autographs and relics, with every parallel and Topps\u2019 published odds. Each character\u2019s cards also land on their own collection checklist.</p>
<section class="sec"><div class="list">${sets.slice().sort((a, b) => b.release.localeCompare(a.release)).map(s => {
    const total = s.sections.reduce((a, x) => a + x.cards.length, 0);
    return '<a class="card li" href="/sets/' + s.slug + '"><span class="eyebrow">' + (s.release <= TODAY ? 'Released ' : 'Releases ') + esc(fmtDate(s.release)) + '</span><b>' + esc(s.name) + '</b><span>' + total.toLocaleString('en-US') + ' cards \u00b7 ' + s.sections.length + ' sets \u00b7 ' +
      charactersIn(s).map(x => esc(baseName(x.d.name))).join(', ') + '</span></a>';
  }).join('')}</div></section>`;
  return page({ title: 'Set Checklists — Pop Card Index', desc: 'Full pop-culture card set checklists with every parallel and Topps odds.', canonical: '/sets', crumb: '<a href="/">The Index</a> &nbsp;/&nbsp; <b>Set checklists</b>', body });
}

/* ---------- run ---------- */
const sets = fs.readdirSync(dataDir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')));
fs.mkdirSync(path.join(root, 'sets'), { recursive: true });
for (const set of sets) fs.writeFileSync(path.join(root, 'sets', set.slug + '.html'), setPage(set));
fs.writeFileSync(path.join(root, 'sets', 'index.html'), indexPage(sets));

const perPage = {};
for (const set of sets) for (const x of charactersIn(set)) {
  const cl = D.checklistPages[x.d.id];
  if (!cl) { console.warn('no checklist page for ' + x.d.id); continue; }
  (perPage[cl] || (perPage[cl] = [])).push({ set, cards: x.cards });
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
console.log('sets: ' + sets.map(s => s.slug).join(', ') + ' + sets/index.html + tools/data/set_characters.json');
