#!/usr/bin/env node
/* Builds /index-data.js for the homepage from the curated seed in hub.html, so the
   homepage never hand-copies characters, records, releases or checklist pages.
   Re-run after editing seedData, RACES or CHECKLIST_PAGES in hub.html:

     node tools/build_data.js

   It also rewrites the homepage footer's checklist links between the
   <!-- links:start --> and <!-- links:end --> markers in index.html.
   (Same pattern as the F1 Card Index's tools/build_v2_data.js.) */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'hub.html'), 'utf8');

function slice(startTok, endTok) {
  const s = html.indexOf(startTok);
  if (s < 0) throw new Error('hub.html: missing ' + startTok);
  const e = html.indexOf(endTok, s);
  if (e < 0) throw new Error('hub.html: missing end marker for ' + startTok);
  return html.slice(s, e);
}
function stringConst(name) {
  const m = html.match(new RegExp("const " + name + "='([^']*)'"));
  if (!m) throw new Error('hub.html: missing const ' + name);
  return m[1];
}

const seedVersion = stringConst('SEED_VERSION');

const state = {};
let n = 0;
const seedSrc = slice('function seedData(){', '/* ---------- storage ---------- */');
new Function('state', 'uid', 'defaultPromos', 'SEED_VERSION', 'console', seedSrc + '\nseedData();')(
  state, () => 's' + (n++).toString(36), () => [], seedVersion, { log() {}, warn() {}, info() {} }
);

const races = new Function(slice('const RACES=[', '];') + '];\nreturn RACES;')();
const setCharsFile = path.join(__dirname, 'data', 'set_characters.json');
const setChars = fs.existsSync(setCharsFile) ? JSON.parse(fs.readFileSync(setCharsFile, 'utf8')) : {};

const clMatch = html.match(/const CHECKLIST_PAGES=(\{[^}]*\});/);
if (!clMatch) throw new Error('hub.html: missing CHECKLIST_PAGES');
const checklistPages = new Function('return ' + clMatch[1])();

// characters added from the set checklists (tools/add_characters.js): no curated sales, a generated checklist page
const extraFile = path.join(__dirname, 'data', 'characters.json');
const extra = fs.existsSync(extraFile) ? JSON.parse(fs.readFileSync(extraFile, 'utf8')) : [];
for (const c of extra) {
  if (state.drivers.some(d => d.id === c.id)) throw new Error('characters.json: id clashes with the seed: ' + c.id);
  state.drivers.push({ id: c.id, name: c.name, abbr: c.abbr, team: c.team, number: null, color: c.color, tier: c.tier, record: null, top10: [] });
  checklistPages[c.id] = c.checklist;
}

if (!Array.isArray(state.drivers) || state.drivers.length < 10) throw new Error('seed produced too few characters');
if (!Array.isArray(races) || races.length < 5) throw new Error('RACES looks wrong');
if (races.some((r, i) => i && r.date < races[i - 1].date)) throw new Error('RACES must be in date order');

const ids = new Set(state.drivers.map(d => d.id));
for (const r of races) for (const id of r.watch || []) if (!ids.has(id)) throw new Error('RACES ' + r.id + ' watches unknown character ' + id);
for (const r of races) if (r.art && !fs.existsSync(path.join(root, 'img', 'sets', r.art + '.webp'))) throw new Error('RACES ' + r.id + ': there is no picture img/sets/' + r.art + '.webp');
for (const id of Object.keys(checklistPages)) if (!ids.has(id)) throw new Error('CHECKLIST_PAGES has unknown character ' + id);

// photos and links for curated sales, found on Goldin / Fanatics by tools/find_images.py: the same sale. An entry
// marked rep is a stand-in -- another copy of the same card in the same grade, for a top sale whose own photo can't be
// had (Heritage) -- it brings a note the site shows with the photo, and never the other sale's link
const imgFile = path.join(__dirname, 'data', 'sale_images.json');
const saleImg = fs.existsSync(imgFile) ? JSON.parse(fs.readFileSync(imgFile, 'utf8')) : {};
const imgFor = (did, e) => saleImg[did + '|' + Math.round(Number(e.price)) + '|' + (e.date || '')] || null;
const urlFor = (did, e) => { const x = imgFor(did, e); return x && !x.rep ? x.url : ''; };
const noteFor = (did, e) => { const x = imgFor(did, e); return x && x.rep ? x.note || 'Photo of another copy' : ''; };

// sold prices for the characters added from the set checklists (tools/fetch_sales.py, reviewed). Once
// tools/load_sales.py --post has written them to pop_sales (tools/data/loaded_sales.json), the homepage reads them
// from the database; any not yet loaded are published as a static file the homepage merges with the database's rows
const stagedFile = path.join(__dirname, 'data', 'staged_sales.json');
const loadedFile = path.join(__dirname, 'data', 'loaded_sales.json');
const salesFile = path.join(root, 'data', 'sales.json');
let extraSales = '';
if (fs.existsSync(stagedFile)) {
  const staged = JSON.parse(fs.readFileSync(stagedFile, 'utf8'));
  const loaded = new Set(fs.existsSync(loadedFile) ? JSON.parse(fs.readFileSync(loadedFile, 'utf8')).loads.flatMap(l => l.keys || []) : []);
  const rows = [];
  for (const id of Object.keys(staged).sort()) {
    if (!state.drivers.some(d => d.id === id)) throw new Error('staged_sales.json: unknown character ' + id);
    for (const x of staged[id]) {
      if (loaded.has(id + '|' + x.title + '|' + Math.round(Number(x.price) * 100) / 100)) continue;
      rows.push({ driver_id: id, title: x.title, grade: x.grade, price_usd: x.price, sale_date: x.date, source: x.source, url: x.url, image_url: x.img });
    }
  }
  if (rows.length) {
    const body = JSON.stringify(rows);
    fs.mkdirSync(path.dirname(salesFile), { recursive: true });
    fs.writeFileSync(salesFile, body);
    extraSales = '/data/sales.json?v=' + require('crypto').createHash('sha1').update(body).digest('hex').slice(0, 10);
  } else if (fs.existsSync(salesFile)) fs.unlinkSync(salesFile);
}

const out = {
  generatedFrom: 'hub.html',
  extraSales,
  seedVersion,
  supabaseUrl: stringConst('SUPABASE_URL'),
  supabaseAnonKey: stringConst('SUPABASE_ANON_KEY'),
  ebayCampid: state.ebayCampid || '',
  drivers: state.drivers.map(d => ({
    id: d.id, name: d.name, abbr: d.abbr || '', team: d.team || '', number: d.number ?? null,
    color: d.color || '', tier: d.tier || null, record: d.record || null,
    top10: (d.top10 || []).map(e => ({
      card: e.card || '', grade: e.grade || '', price: e.price, date: e.date || '',
      source: e.source || '', url: e.url || urlFor(d.id, e), img: e.img || (imgFor(d.id, e) || {}).img || '',
      ...(e.img || !noteFor(d.id, e) ? {} : { imgNote: noteFor(d.id, e) })
    }))
  })),
  feed: (state.feed || []).map(f => ({
    driver: f.driver, card: f.card || '', grade: f.grade || '', price: f.price,
    date: f.date || '', source: f.source || '',
    url: f.url || urlFor(f.driver, f), img: f.img || (imgFor(f.driver, f) || {}).img || '',
    ...(f.img || !noteFor(f.driver, f) ? {} : { imgNote: noteFor(f.driver, f) })
  })),
  releases: races.map(r => {
    // a set checklist page, once tools/build_sets.js has written it
    const set = r.set && fs.existsSync(path.join(root, 'sets', r.set + '.html')) ? r.set : '';
    return {
      id: r.id, name: r.name, short: r.short, maker: r.circuit, flag: r.flag || '', date: r.date, range: r.range,
      // with a checklist, the characters to watch are the Index characters actually in it; without one, hub.html's picks
      watch: set && setChars[set] ? setChars[set].slice(0, 6).map(x => x.id) : (r.watch || []),   // the six with the most cards
      set,
      ...(!set && r.art ? { art: r.art } : {})   // no set page, but a picture of its own: img/sets/<art>.webp
    };
  }),
  // the set checklists each character is in (from tools/build_sets.js), newest set first, for the character boards
  setsByCharacter: (() => {
    const names = {}, by = {};
    for (const f of fs.existsSync(path.join(__dirname, 'data', 'sets')) ? fs.readdirSync(path.join(__dirname, 'data', 'sets')) : []) {
      const s = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'sets', f), 'utf8'));
      names[s.slug] = { short: s.short, release: s.release };
    }
    for (const [slug, list] of Object.entries(setChars)) for (const x of list) (by[x.id] = by[x.id] || []).push(slug);
    for (const id in by) by[id] = by[id].filter(sl => names[sl] && fs.existsSync(path.join(root, 'sets', sl + '.html')))
      .sort((a, b) => names[b].release.localeCompare(names[a].release)).map(sl => [sl, names[sl].short]);
    return by;
  })(),
  setPages: fs.existsSync(path.join(root, 'sets')) ? fs.readdirSync(path.join(root, 'sets'))
    .filter(f => f.endsWith('.html') && f !== 'index.html').map(f => f.replace(/\.html$/, '')).sort() : [],
  checklistPages
};

const target = path.join(root, 'index-data.js');
fs.writeFileSync(target,
  '/* GENERATED by tools/build_data.js from hub.html (seed ' + seedVersion + ') — do not edit by hand. */\n' +
  'window.POPCI_DATA=' + JSON.stringify(out) + ';\n');

// ---- footer link surface: only pages that exist in this repo ----
const exists = slug => fs.existsSync(path.join(root, slug.replace(/^\//, '') + '.html'));
const nameById = Object.fromEntries(out.drivers.map(d => [d.id, d.name]));
const lists = Object.entries(checklistPages)
  .filter(([, slug]) => exists('/' + slug))
  .map(([id, slug]) => [`/${slug}`, `${nameById[id] || id} checklist`])
  .sort((a, b) => a[1].localeCompare(b[1]));
const missing = Object.values(checklistPages).filter(slug => !exists('/' + slug));
if (missing.length) console.warn('checklist pages missing on disk: ' + missing.join(', '));

const li = pairs => pairs.map(([u, label]) => `<li><a href="${u}">${label.replace(/&/g, '&amp;')}</a></li>`).join('');
const views = [['#overview', 'Market overview'], ['#sales', 'Sales archive'], ['#ones', 'One of ones'], ['#autos', 'Autographs'],
  ['#characters', 'Characters'], ['#checklists', 'Checklists'], ['#releases', 'Release calendar'], ['/blog', 'Blog']];
const setLinks = out.setPages.map(slug => {
  const f = path.join(root, 'tools', 'data', 'sets', slug + '.json');
  return ['/sets/' + slug, (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).name : slug) + ' checklist'];
});
const block = `<div class="foot-more">
        <div><p class="side-h">The Index</p><ul>${li(views)}</ul>${setLinks.length ? `<p class="side-h" style="margin-top:16px">Set checklists</p><ul>${li([['/sets', 'All set checklists']].concat(setLinks))}</ul>` : ''}</div>
        <div><p class="side-h">Character collection checklists</p><ul class="cols">${li(lists)}</ul></div>
      </div>`;

const page = path.join(root, 'index.html');
const v2Html = fs.readFileSync(page, 'utf8');
const start = '<!-- links:start -->', end = '<!-- links:end -->';
const i0 = v2Html.indexOf(start), i1 = v2Html.indexOf(end);
if (i0 < 0 || i1 < 0) throw new Error('index.html: missing links markers');
fs.writeFileSync(page, v2Html.slice(0, i0 + start.length) + block + v2Html.slice(i1));

const sales = out.drivers.reduce((a, d) => a + d.top10.length, 0);
console.log(`index-data.js: ${out.drivers.length} characters, ${sales} curated top sales, ${out.feed.length} feed sales, ${out.releases.length} releases, ${Object.keys(checklistPages).length} checklists; footer: ${lists.length} checklist links`);
