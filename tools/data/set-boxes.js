/* Box art for the set pages and /sets: /img/sets/<slug>.webp — each release's product shot, trimmed to
   the box on a transparent background (white backdrops cut away from the edges in), at most 760px.
   Sources (Dec 18 2026): Topps' launch pages (cdn.eql.media) for Deadpool, Chrome Disney 2025, Star Wars
   Sapphire 2026 and Masterwork 2026; disneylorcana.com for Fabled and Reign of Jafar; for the rest, the
   maker's product shot as published by Cardsmith's Breaks (Chrome Star Wars 2025, Chrome Marvel Comics
   2026, Marvel Studios 2026, Kakawow Phantom), Miniature Market (Whispers in the Well) and Remi Card
   Trader (Upper Deck Metal Universe Spider-Man).
   Each entry places the box on its colour panel, as on F1 Card Index:
     size  — height as a share of the panel's height
     ox/oy — the box's centre within the panel
   A set without an entry (or without its image) keeps its top-sale photo.
   tools/build_sets.js reads this; sets/market.js draws the box (boxArt). */
module.exports = {
  '2022-marvel-metal-universe-spider-man': { size: '70%', ox: '50%', oy: '52%' },
  '2023-kakawow-phantom-disney-100':       { size: '78%', ox: '50%', oy: '52%' },
  '2025-topps-chrome-deadpool':            { size: '88%', ox: '50%', oy: '50%' },
  '2025-topps-chrome-disney':              { size: '80%', ox: '50%', oy: '51%' },
  '2025-topps-chrome-star-wars':           { size: '88%', ox: '50%', oy: '50%' },
  '2026-topps-chrome-marvel-comics':       { size: '80%', ox: '50%', oy: '51%' },
  '2026-topps-chrome-marvel-studios':      { size: '80%', ox: '50%', oy: '51%' },
  '2026-topps-chrome-star-wars-sapphire':  { size: '88%', ox: '50%', oy: '50%' },
  '2026-topps-star-wars-masterwork':       { size: '70%', ox: '50%', oy: '52%' },
  'disney-lorcana-fabled':                 { size: '80%', ox: '50%', oy: '51%' },
  'disney-lorcana-reign-of-jafar':         { size: '80%', ox: '50%', oy: '51%' },
  'disney-lorcana-whispers-in-the-well':   { size: '80%', ox: '50%', oy: '51%' }
};
