/* =============================================================================
   tools/page-parts.js — the set page layout, ported from F1 Card Index: header
   (eyebrow, facts, actions), the photo rail (gallery, characters, eBay panel),
   section tabs, the photo viewer. Runtime: sets/set-page.js (tabs, tick-offs,
   viewer, copy link). Scoped to .setpage .sp — a page opts in with
   <div class="setpage sp">.
   ============================================================================= */
'use strict';
const LAYOUT_CSS = `/* ---------- set page layout: header, photo rail, tabs (sets/set-page.js) ---------- */
.sp{max-width:1240px;display:grid;grid-template-columns:minmax(0,1fr);grid-template-areas:"head" "rail" "body";gap:20px;align-items:start}
.sp-head{grid-area:head;min-width:0}
.sp-rail{grid-area:rail;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-content:start}
.sp-body{grid-area:body;min-width:0}
.sp-eyebrow{display:flex;align-items:center;gap:10px;margin:0 0 10px;font:600 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.sp-eyebrow i{width:22px;height:4px;border-radius:2px;background:var(--lc,var(--red));transform:skewX(-20deg)}
.sp-head h1{margin:0 0 14px}
.sp-facts{list-style:none;display:flex;flex-wrap:wrap;gap:8px 20px;margin:0 0 16px;padding:0;font-size:13.5px;color:var(--muted)}
.sp-facts li{display:inline-flex;align-items:center;gap:7px}
.sp-facts svg{width:16px;height:16px;flex:none}
.sp-facts b{color:var(--txt);font-weight:600}
.sp-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 14px}
.sp-actions .btn svg{width:15px;height:15px}
.sp-got{font:600 10.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--up);border:1px solid color-mix(in srgb,var(--up) 45%,var(--line));border-radius:999px;padding:7px 11px}
.sp-src{font:600 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);text-decoration:none;padding:6px 4px}
.sp-src:hover{color:var(--gold)}
.sp-mkt{margin:0 0 12px;padding:10px 14px;background:var(--panel);border:1px solid var(--line);border-left:3px solid var(--lc,var(--gold));border-radius:12px;font-size:13.5px;color:var(--muted);text-wrap:pretty}
.sp-mkt .label{margin-right:6px}
.sp-mkt b{color:var(--txt);font:700 13.5px var(--mono)}
.setpage .sp-mkt a{color:var(--gold);font-weight:600;text-decoration:none;white-space:nowrap}
.setpage .sp-mkt a:hover{text-decoration:underline}
.sp-head .blurb{margin:4px 0 0}
.sp-head .card.blurb{margin:8px 0 0}
/* photo rail */
.sp-gal{margin:0;background:var(--panel);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow);overflow:hidden}
.box{position:absolute;top:var(--oy,50%);left:var(--ox,50%);height:var(--size,82%);transform:translate(-50%,-50%);filter:drop-shadow(0 10px 12px rgba(4,4,10,.32));transition:transform var(--dur-2) var(--ease);pointer-events:none}
.box img{display:block;height:100%;width:auto;max-width:none;clip-path:var(--shape,none)}
.sp-gal-stage{position:relative;height:220px;overflow:hidden;background:linear-gradient(150deg,color-mix(in srgb,var(--lc) 26%,var(--panel2)),var(--panel2) 72%)}
.sp-gal-credit{position:absolute;right:10px;bottom:8px;font:600 9px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.sp-gal-cap .sp-gal-n:first-child{margin-left:0}
.sp-gal-rec{margin-left:auto;font-size:12px}
.sp-gal-cap .sp-gal-rec b{font-size:13px}
.sp-gal-th{position:relative}
.sp-gal-pr{position:absolute;left:50%;bottom:5px;transform:translateX(-50%);padding:2px 6px;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--txt);font:700 10px var(--mono);white-space:nowrap}
.sp-gal-main{position:relative;display:block;width:100%;height:clamp(240px,34vh,340px);padding:16px;border:0;border-radius:0;cursor:zoom-in;background:linear-gradient(150deg,color-mix(in srgb,var(--lc) 26%,var(--panel2)),var(--panel2) 72%)}
.sp-gal-main img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 12px 16px rgba(0,0,0,.28));transition:transform var(--dur-2) var(--ease)}
.sp-gal-main:hover img{transform:scale(1.03)}
.sp-gal-cap{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;margin:0;padding:10px 14px 12px;border-top:1px solid var(--line);font-size:12.5px;color:var(--muted)}
.sp-gal-cap b{color:var(--txt);font:700 16px var(--mono)}
.sp-gal-n{margin-left:auto;font:600 9.5px var(--mono);letter-spacing:.12em;text-transform:uppercase}
.sp-gal-t{flex-basis:100%;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sp-gal-ths{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:0 14px 14px}
.sp-gal-th{height:104px;padding:6px 6px 22px;border:1px solid var(--line);border-radius:8px;background:var(--panel2);cursor:zoom-in}
.sp-gal-th img{width:100%;height:100%;object-fit:contain}
.sp-gal-th:hover{border-color:var(--gold)}
.sp-gal-empty{position:relative;height:200px;overflow:hidden;background:linear-gradient(150deg,color-mix(in srgb,var(--lc) 28%,var(--panel2)),var(--panel2) 72%)}
.sp-gal-yr{position:absolute;left:14px;bottom:-18px;font:800 96px/1 var(--disp);letter-spacing:-1px;color:color-mix(in srgb,var(--lc) 45%,transparent)}
.sp-gal-ln{position:absolute;left:16px;top:14px;font:600 10px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--txt);background:color-mix(in srgb,var(--panel) 80%,transparent);border:1px solid var(--line);border-radius:999px;padding:4px 8px 3px}
.setpage .sp-rh{display:block;margin:0 0 10px;font:700 16px/1 var(--disp);text-transform:uppercase;letter-spacing:.4px}
.sp-keys{display:none;background:var(--panel);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow);padding:14px 16px}
.sp-keys ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;font-size:12.5px;line-height:1.45}
.sp-keys li{position:relative;padding-left:14px}
.sp-keys li::before{content:"";position:absolute;left:0;top:.55em;width:6px;height:6px;border-radius:2px;background:var(--lc,var(--red))}
.setpage .sp-rail .eshop{margin:0}
/* tabs, search, check-offs */
.sp-tabs{display:flex;gap:2px;margin:0 0 14px;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none}
.sp-tabs::-webkit-scrollbar{display:none}
.sp-tab{flex:none;margin-bottom:-1px;padding:10px 12px 11px;border:0;border-bottom:2px solid transparent;background:none;color:var(--muted);font:600 13.5px var(--sans);white-space:nowrap;cursor:pointer}
.sp-tab:hover{color:var(--txt)}
.sp-tab[aria-selected="true"]{color:var(--txt);border-bottom-color:var(--red)}
.sp-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin:0 0 12px}
.sp-search{position:relative;flex:1 1 240px;max-width:440px}
.sp-search input{width:100%;font:inherit;color:var(--txt);background:var(--panel);border:1px solid var(--field-line);border-radius:10px;padding:9px 12px 9px 36px}
.sp-search svg{position:absolute;left:12px;top:50%;width:16px;height:16px;transform:translateY(-50%);color:var(--muted);pointer-events:none}
.sp-count{margin-left:auto;font:600 10.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.sp-empty{margin:0 0 12px;padding:14px 16px;border:1px dashed var(--line);border-radius:12px;color:var(--muted)}
.sp-panel{outline:none}
.setpage .sp-panel > h2:first-child,.setpage .sp-panel > .card:first-child,.setpage .sp-panel > .smk:first-child{margin-top:0}
.sp-hide{display:none!important}
.setpage th.ck,.setpage td.ck{width:42px;padding-right:0}
.setpage .ck-box{width:18px;height:18px;margin:0;vertical-align:-4px;accent-color:var(--up);cursor:pointer}
.setpage li > .ck-box{margin:0 10px 0 0}
.setpage tr.got td,.setpage li.got{background:color-mix(in srgb,var(--up) 9%,transparent)}
/* photo viewer */
.sp-lb{width:min(92vw,560px);max-width:none;padding:0;border:0;background:transparent;color:var(--txt)}
.sp-lb::backdrop{background:rgba(0,0,0,.78)}
.sp-lb-in{position:relative;padding:18px 18px 16px;background:var(--panel);border:1px solid var(--line);border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.5)}
.sp-lb img{display:block;width:100%;height:min(62vh,560px);object-fit:contain;background:var(--panel2);border-radius:10px}
.sp-lb-cap{display:grid;justify-items:center;gap:2px;margin:12px 0 0;text-align:center}
.sp-lb-p{font:700 22px var(--mono)}
.sp-lb-t{font-weight:600}
.sp-lb-m,.sp-lb-n{font:600 10px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.sp-lb-go{margin:8px 0 4px;color:var(--gold);font-weight:600;text-decoration:none}
.sp-lb-go:hover{text-decoration:underline}
.sp-lb-x,.sp-lb-nav{position:absolute;display:grid;place-items:center;width:40px;height:40px;padding:0;border:1px solid var(--line);border-radius:50%;background:var(--panel);color:var(--txt);cursor:pointer;box-shadow:var(--shadow)}
.sp-lb-x{top:10px;right:10px;z-index:1}
.sp-lb-nav{top:calc(18px + min(62vh,560px) / 2 - 20px)}
.sp-lb-prev{left:8px}
.sp-lb-next{right:8px}
.sp-lb-x svg,.sp-lb-nav svg{width:18px;height:18px}
.sp-toast{position:fixed;left:50%;bottom:24px;z-index:60;transform:translateX(-50%);padding:10px 16px;border-radius:999px;background:var(--txt);color:var(--bg);font:600 13px var(--sans);box-shadow:var(--shadow)}
@media (max-width:900px){.sp-toast{bottom:calc(84px + env(safe-area-inset-bottom))}}
@media (min-width:1240px){
  .sp{grid-template-columns:300px minmax(0,1fr);grid-template-areas:"rail head" "rail body";column-gap:32px;row-gap:18px}
  /* the column scrolls with the page (no scrollbar of its own); only the eBay panel stays in view */
  .sp-rail{display:block;align-self:stretch}
  .sp-keys{display:block;margin-top:12px}
  .setpage .sp-rail .eshop{position:sticky;top:76px;margin-top:12px;padding:14px 16px 16px}
  .setpage .sp-rail .eshop-h b{font-size:16px}
  .setpage .sp-rail .eshop-g{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
  .setpage .sp-rail .eshop-t{min-height:0;padding:8px 26px 8px 10px;border-top-width:2px}
  .setpage .sp-rail .eshop-t b{font-size:12.5px}
  .setpage .sp-rail .eshop-t span{display:none}
  .setpage .sp-rail .eshop-t i{top:7px;right:9px}
}
`;
const ICONS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="i-cards" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="12" height="15" rx="2"/><path d="M8 3h10a2 2 0 0 1 2 2v12"/></symbol>
<symbol id="i-layers" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 8l10 5 10-5z"/><path d="m2 13 10 5 10-5"/><path d="m2 18 10 5 10-5" opacity=".5"/></symbol>
<symbol id="i-pen" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16c1.6-3.4 3.4-8 5.2-8 1.8 0-.6 7.4 1.2 7.4 1.6 0 2.6-5 4.3-5 1.5 0 .1 4 1.5 4 1.1 0 2.1-1.4 3.8-2.4"/><path d="M3 20.5h18"/></symbol>
<symbol id="i-cal" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></symbol>
<symbol id="i-link" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></symbol>
<symbol id="i-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></symbol>
<symbol id="i-prev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></symbol>
<symbol id="i-next" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></symbol>
</svg>`;
const VIEWER = `<dialog class="sp-lb" id="spLb" aria-label="Card photo"><div class="sp-lb-in">
<button type="button" class="sp-lb-x" aria-label="Close"><svg aria-hidden="true"><use href="#i-x"/></svg></button>
<img alt="">
<button type="button" class="sp-lb-nav sp-lb-prev" aria-label="Previous photo"><svg aria-hidden="true"><use href="#i-prev"/></svg></button>
<button type="button" class="sp-lb-nav sp-lb-next" aria-label="Next photo"><svg aria-hidden="true"><use href="#i-next"/></svg></button>
<p class="sp-lb-cap"><b class="sp-lb-p"></b><span class="sp-lb-t"></span><span class="sp-lb-m"></span><a class="sp-lb-go" href="/#sales">Open the sale page &rarr;</a><span class="sp-lb-n"></span></p>
</div></dialog>`;
module.exports = { LAYOUT_CSS, ICONS, VIEWER };
