// =============================================================================
//  api/_just_listed.js  —  "1/1s & Autos just listed": new eBay listings of the Index's characters
// -----------------------------------------------------------------------------
//  Served by api/live.js?feed=new (one function, for Vercel's free plan). Not a route: the leading
//  underscore keeps Vercel from serving it.
//
//  eBay is read through https://www.f1cardindex.com/api/ebay-pop?key=new (F1 Card Index holds the eBay
//  keys and the shared daily call budget): the newest one-of-ones and autographs listed at $100 or more,
//  auctions and Buy It Now, refreshed at most every 15 minutes.
//
//  Each listing goes through api/_match.js (the matcher every sale on the Index went through), and what
//  counts as a 1/1 or an autograph is the homepage's own test (isOne / isAuto in index.html), repeated
//  here so the rail and the 1/1s and Autographs pages agree. Sketch cards with no card maker and no year
//  in the title (fan-made "original sketch cards" from art studios) aren't official cards and stay off.
//  The newest 30 of each kind are kept.
// =============================================================================

const { classify } = require('./_match');

const FEED = 'https://www.f1cardindex.com/api/ebay-pop?key=new';
const PER_KIND = 30;

// ---- index.html: cardSpec() print run, isOne(), isAuto() ----
const LOT = /\bpair\s*\(\s*\d+\s*\)|\blot of\b/i;
function printRun(t) {
  const head = t.split(/\s+-\s+(?=(?:PSA|BGS|SGC|CGC|TAG|HGA|CSG|Topps Encased|Pop\b))/i)[0].trim();
  const ser = head.match(/\(#?(\d{1,4})\s*\/\s*(\d{1,4})\)/) || head.match(/(?:^|\s)#?(\d{1,4})\/(\d{1,4})(?=\s|$|\))/);
  return ser ? +ser[2] : 0;
}
const isOne = t => !LOT.test(t) && (printRun(t) === 1 || /superfractor|padparadscha|printing plate/i.test(t));
const AUTO_RE = /\b(?:auto|autos|autograph|autographs|autographed|signed|signature|signatures)\b/i;
const NOT_AUTO_RE = /\bautos of\b|\bunsigned\b|\bnon[- ]?auto\b|\bno auto\b|\bfacsimile\b/i;
const MEMO_RE = /\b(?:hat|cap|visor|helmet|race suit|fire ?suit|shirt|t-shirt|polo|jacket|photo|photograph|poster|canvas|flag|pass|lanyard|ticket|programme|program|die-?cast|scale model|shoe|boot|banner|mug)\b/i;
const CARD_SIG = /\b(?:topps|panini|futera|leaf|upper deck|bowman|donruss|prizm|fleer|artbox|rittenhouse|kakawow|lorcana|cards?|rookie|rc|refractor|fractor|parallel|sapphire|chrome|finest|metal)\b/i;
const isAuto = t => AUTO_RE.test(t) && !NOT_AUTO_RE.test(t) && !LOT.test(t) && !(MEMO_RE.test(t) && !CARD_SIG.test(t));
const MAKER = /\b(?:(?:19|20)\d{2}|topps|upper deck|ud|fleer|skybox|panini|rittenhouse|kakawow|artbox|leaf|impel|cryptozoic|ravensburger|lorcana)\b/i;
const fanMade = t => /\bsketch/i.test(t) && !MAKER.test(t);

async function justListed() {
  let j = null;
  try {
    const r = await fetch(FEED, { signal: AbortSignal.timeout(25000) });
    j = await r.json();
    if (!r.ok || !Array.isArray(j.items)) j = null;
  } catch (e) { j = null; }
  if (!j) return { ok: false, fetched_at: null, items: [] };

  const now = Date.now(), all = [], seen = new Set();
  for (const it of j.items) {
    const title = String(it.title || '').replace(/\s+/g, ' ').trim();
    if (!title || !it.url || seen.has(it.id)) continue;
    // an auction that has closed is no longer for sale
    const end = Date.parse(it.ends_at || '');
    if (it.auction && !isNaN(end) && end < now) continue;
    const kinds = [isOne(title) && 'one', isAuto(title) && 'auto'].filter(Boolean);
    if (!kinds.length || fanMade(title)) continue;
    const c = classify(title);
    if (!c.id) continue;
    seen.add(it.id);
    all.push({ id: String(it.id), title, price: Number(it.price) || 0, auction: !!it.auction, bids: it.auction ? Number(it.bids) || 0 : null,
               ends_at: it.ends_at || null, listed_at: it.listed_at || null, img: it.img || null, url: it.url, driver_id: c.id, kinds });
  }
  all.sort((a, b) => Date.parse(b.listed_at || 0) - Date.parse(a.listed_at || 0));
  // autographs are listed far more often than 1/1s: keep the newest of each kind so both rails stay full
  const keep = new Set([...all.filter(x => x.kinds.includes('one')).slice(0, PER_KIND),
                        ...all.filter(x => x.kinds.includes('auto')).slice(0, PER_KIND)]);
  return { ok: true, fetched_at: j.fetched_at || null, partial: !!j.partial, items: all.filter(x => keep.has(x)) };
}

module.exports = { justListed, isOne, isAuto };
