/* Pop Card Index — character checklist pages: keeps the photo rail and Top values current. The page ships
   with the character's biggest sales as of the last build (<script id="ckx">); this adds the approved
   database sales since then and redraws both with the shared templates in sets/market.js
   (window.POPCI_T). Tabs, the photo viewer and Copy link come from sets/set-page.js; the checklist
   tracker is the page's own script. Same as F1 Card Index's driver checklists. */
(function () {
  'use strict';
  const T = window.POPCI_T, D = window.POPCI_DATA || {};
  const gal = document.getElementById('spGal'), board = document.getElementById('tvBoard');
  const id = document.body.getAttribute('data-character');
  if (!T || !id || !D.supabaseUrl || !window.fetch) return;
  let baked = {};
  try { baked = JSON.parse((document.getElementById('ckx') || {}).textContent || '{}'); } catch (e) { return; }
  const q = 'pop_sales?driver_id=eq.' + encodeURIComponent(id) + '&status=eq.approved&price_usd=gt.0' +
    '&select=' + T.SELECT + '&order=price_usd.desc&limit=12';
  fetch(D.supabaseUrl + '/rest/v1/' + q, { headers: { apikey: D.supabaseAnonKey, Authorization: 'Bearer ' + D.supabaseAnonKey } })
    .then(r => r.ok ? r.json() : null)
    .then(rows => {
      if (!Array.isArray(rows)) return;
      const top = T.mergeTop([baked.top || [], rows.map(T.fromRow)], 10);
      const who = baked.who || { name: '' };
      if (gal && top.some(s => s.img)) gal.innerHTML = T.charGallery(top, who);
      if (board && top.length) board.innerHTML = T.topValues(top, who);
    })
    .catch(() => {});
})();
