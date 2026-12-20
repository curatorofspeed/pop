/* Pop Card Index — the homepage's shell on standalone pages (built by tools/site-shell.js):
   Light/Dark buttons (shared choice: localStorage popCardIndex:v1), the character search in the
   top bar (results open the character's board on the homepage), the footer year, and the
   Weekly Index signup box (<div data-nl-signup>), which signs up the same way the homepage does.
   Needs /index-data.js for the character list; loads after it (both deferred). */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var KEY = 'popCardIndex:v1';
  var D = window.POPCI_DATA || {};

  function setTheme(t, persist) {
    t = t === 'tron' ? 'tron' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    $$('[data-theme-set]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === t)); });
    if (persist) { try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); s.theme = t; localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  }
  setTheme(document.documentElement.getAttribute('data-theme'), false);
  $$('[data-theme-set]').forEach(function (b) { b.addEventListener('click', function () { setTheme(b.getAttribute('data-theme-set'), true); }); });
  if (window.matchMedia) {
    var os = matchMedia('(prefers-color-scheme: dark)');
    var follow = function (e) {
      var saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}').theme; } catch (_) {}
      if (saved !== 'tron' && saved !== 'light') setTheme(e.matches ? 'tron' : 'light', false);
    };
    if (os.addEventListener) os.addEventListener('change', follow);
  }

  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  /* "New" on the Blog links while a post is fresh (/blog-new.js) */
  var bn = document.createElement('script');
  bn.src = '/blog-new.js'; bn.async = true;
  document.head.appendChild(bn);

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ---- the Weekly Index signup box ----
     f1cardindex.com/api/pop-subscribe holds the Resend key: it adds the address to the Pop list and
     records it (source 'pop'); if that fails the address goes straight to the subscribers table and
     the daily job adds it to the list — the homepage's signup, unchanged. */
  var POP_SUBSCRIBE = 'https://www.f1cardindex.com/api/pop-subscribe', LS = 'popci_subscribed';
  $$('[data-nl-signup]').forEach(function (box, n) {
    var id = 'nl' + n;
    box.className = 'card nlbox';
    box.innerHTML = '<p class="eyebrow">Free · The Weekly Index · Fridays</p><h2 id="' + id + 'h">Get the pop card market in your inbox</h2>' +
      '<p class="lede">Every Friday: the week’s biggest sales and records, big lots ending that weekend and the release-week watchlist.</p>' +
      '<form class="nl-form" novalidate><label class="vh" for="' + id + 'e">Email address</label>' +
      '<input id="' + id + 'e" type="email" inputmode="email" autocomplete="email" placeholder="you@email.com" required>' +
      '<input class="hp" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button class="btn" type="submit">Subscribe</button></form>' +
      '<p class="nl-msg" role="status" aria-live="polite"></p>' +
      '<p class="fine">One email a week. Unsubscribe any time. <a href="/newsletter">Read this week’s issue</a> &middot; <a href="/privacy">Privacy</a></p>';
    box.setAttribute('aria-labelledby', id + 'h');
    var form = $('form', box), inp = $('input[type=email]', box), hp = $('.hp', box), btn = $('button', box), msg = $('.nl-msg', box);
    try { if (localStorage.getItem(LS)) { form.hidden = true; msg.dataset.tone = 'ok'; msg.textContent = 'You’re subscribed — thanks for reading the Index.'; return; } } catch (e) {}
    var within = function (p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(false); }, ms); })]); };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled || hp.value) return;
      var email = inp.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.dataset.tone = 'err'; msg.textContent = 'Please enter a valid email address.'; inp.focus(); return; }
      btn.disabled = true; msg.dataset.tone = ''; msg.textContent = 'Subscribing…';
      within(fetch(POP_SUBSCRIBE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, hp: '' }) })
        .then(function (r) { return r.ok; }).catch(function () { return false; }), 10000)
        .then(function (ok) {
          if (ok || !D.supabaseUrl) return ok;
          return within(fetch(D.supabaseUrl + '/rest/v1/rpc/subscribe', { method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: D.supabaseAnonKey, Authorization: 'Bearer ' + D.supabaseAnonKey },
            body: JSON.stringify({ subscriber_email: email.toLowerCase(), signup_source: 'pop' }) })
            .then(function (r) { return r.ok; }).catch(function () { return false; }), 10000);
        })
        .then(function (ok) {
          if (ok) { try { localStorage.setItem(LS, '1'); } catch (e) {} form.hidden = true; msg.dataset.tone = 'ok'; msg.textContent = 'You’re in — The Weekly Index arrives on Fridays.'; }
          else { btn.disabled = false; msg.dataset.tone = 'err'; msg.textContent = 'Something went wrong — please try again in a moment.'; }
        });
    });
  });

  /* ---- character search ---- */
  var inp = $('#q'), box = $('#qres');
  if (!inp || !box) return;
  var TIER = { starwars: 'Star Wars', marvel: 'Marvel', disney: 'Disney', pixar: 'Pixar', lorcana: 'Disney Lorcana', movies: 'Movies', celebrity: 'Icons' };
  var chars = (D.drivers || []).slice();
  var tc = function (c) { return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#8a968f'; };
  var best = function (d) { return (d.top10 || []).reduce(function (m, e) { return Math.max(m, Number(e.price) || 0); }, 0); };
  chars.sort(function (a, b) { return best(b) - best(a); });
  var close = function () { box.hidden = true; inp.setAttribute('aria-expanded', 'false'); };
  inp.addEventListener('input', function () {
    var v = inp.value.trim().toLowerCase();
    if (!v) { close(); return; }
    var m = chars.filter(function (d) { return (d.name + ' ' + (d.team || '') + ' ' + (TIER[d.tier] || '') + ' ' + (d.abbr || '')).toLowerCase().indexOf(v) > -1; }).slice(0, 8);
    box.innerHTML = m.length ? m.map(function (d) {
      return '<li><a href="/#' + encodeURIComponent(d.id) + '" style="--tc:' + tc(d.color) + '"><span class="abbr">' + esc(d.abbr || d.name.slice(0, 3).toUpperCase()) +
        '</span><span class="who"><b>' + esc(d.name) + '</b><span>' + esc(d.team || TIER[d.tier] || '') + '</span></span></a></li>';
    }).join('') : '<li class="qempty">No character matches “' + esc(inp.value.trim()) + '”</li>';
    box.hidden = false; inp.setAttribute('aria-expanded', 'true');
  });
  inp.addEventListener('keydown', function (e) {
    var first = box.querySelector('a');
    if (e.key === 'Escape') { inp.value = ''; close(); }
    else if (e.key === 'ArrowDown' && first && !box.hidden) { e.preventDefault(); first.focus(); }
    else if (e.key === 'Enter' && first && !box.hidden) { e.preventDefault(); location.href = first.href; }
  });
  box.addEventListener('keydown', function (e) {
    var links = $$('a', box), i = links.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? links[i - 1] : inp).focus(); }
    else if (e.key === 'Escape') { close(); inp.focus(); }
  });
  document.addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest('.search')) close(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); inp.focus(); }
  });
})();
