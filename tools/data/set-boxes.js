/* Box art for the set pages and /sets: /img/sets/<slug>.webp — each release's product shot, trimmed to
   the box on a transparent background (white backdrops cut away from the edges in), at most 760px.
   Sources (Dec 18 2026): Topps' launch pages (cdn.eql.media) for Deadpool, Chrome Disney 2025, Star Wars
   Sapphire 2026 and Masterwork 2026; disneylorcana.com for Fabled and Reign of Jafar; for the rest, the
   maker's product shot as published by Cardsmith's Breaks (Chrome Star Wars 2025, Chrome Marvel Comics
   2026, Marvel Studios 2026, Kakawow Phantom), Miniature Market (Whispers in the Well) and Remi Card
   Trader (Upper Deck Metal Universe Spider-Man).
   Added Dec 25 2026: disneylorcana.com's product pages for Winterspell, Wilds Unknown (a loose card stood
   in front of the box and was cut away), Attack of the Vine! and Hyperia City; The Awesome Card Shop's
   photos for Masterwork 2025 and Chrome Disney 2026.
   Five releases have a picture but no set page, so no entry below: hub.html's RACES names the file in
   "art", for the calendar and the homepage's Next release card. Also Dec 25 2026: The Awesome Card Shop
   for Finest Fantastic Four and Chrome Disney Sapphire 2026, Giant Sports Cards for Chrome Star Wars
   2026, Midwest Cards for Into the Inkdark. Topps NOW's Mandalorian and Grogu never had a box: its
   picture is the card itself in its sealed case, squared up from the seller's photo on eBay listing
   236904525104. If one of them gets a set page, give it an entry here.
   The four 1990-93 Marvel Universe sets, also added Dec 25 2026: photos of real sealed boxes from
   Baseball Card Exchange (1990), Midwest Cards (1991), StockX (1992) and ToyWiz (1993), each cut to
   the front of the box and squared up; nothing on the boxes was changed.
   Each entry places the box on its colour panel, as on F1 Card Index:
     size  — height as a share of the panel's height
     ox/oy — the box's centre within the panel
   A set without an entry (or without its image) keeps its top-sale photo.
   tools/build_sets.js reads this; sets/market.js draws the box (boxArt). */
module.exports = {
  '1990-impel-marvel-universe':            { size: '88%', ox: '50%', oy: '50%' },
  '1991-impel-marvel-universe':            { size: '88%', ox: '50%', oy: '50%' },
  '1992-impel-marvel-universe':            { size: '88%', ox: '50%', oy: '50%' },
  '1993-skybox-marvel-universe':           { size: '64%', ox: '50%', oy: '55%' },
  '2022-marvel-metal-universe-spider-man': { size: '70%', ox: '50%', oy: '52%' },
  '2023-kakawow-phantom-disney-100':       { size: '78%', ox: '50%', oy: '52%' },
  '2025-topps-chrome-deadpool':            { size: '88%', ox: '50%', oy: '50%' },
  '2025-topps-chrome-disney':              { size: '80%', ox: '50%', oy: '51%' },
  '2025-topps-chrome-star-wars':           { size: '88%', ox: '50%', oy: '50%' },
  '2025-topps-star-wars-masterwork':       { size: '52%', ox: '50%', oy: '52%' },
  '2026-topps-chrome-disney':              { size: '64%', ox: '50%', oy: '52%' },
  '2026-topps-chrome-marvel-comics':       { size: '80%', ox: '50%', oy: '51%' },
  '2026-topps-chrome-marvel-studios':      { size: '80%', ox: '50%', oy: '51%' },
  '2026-topps-chrome-star-wars-sapphire':  { size: '88%', ox: '50%', oy: '50%' },
  '2026-topps-star-wars-masterwork':       { size: '70%', ox: '50%', oy: '52%' },
  'disney-lorcana-attack-of-the-vine':     { size: '80%', ox: '50%', oy: '51%' },
  'disney-lorcana-fabled':                 { size: '80%', ox: '50%', oy: '51%' },
  'disney-lorcana-hyperia-city':           { size: '80%', ox: '50%', oy: '51%' },
  'disney-lorcana-reign-of-jafar':         { size: '80%', ox: '50%', oy: '51%' },
  'disney-lorcana-whispers-in-the-well':   { size: '80%', ox: '50%', oy: '51%' },
  'disney-lorcana-wilds-unknown':          { size: '80%', ox: '50%', oy: '51%' },
  'disney-lorcana-winterspell':            { size: '80%', ox: '50%', oy: '51%' }
};
