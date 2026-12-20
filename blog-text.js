/* Pop Card Index blog — the text helpers the writer (tools/blog_core.js), the pages (api/_blog.js) and
   /admin all use: post addresses, the editor's plain-text format, a written draft tidied, and the
   numbers check (every figure in a draft must come from the facts it was written from). Same rules as
   F1 Card Index's blog (its api/_blog.js). Loads in Node (require) and in the browser (window.POPBLOG). */
(function (root) {
  'use strict';

  function slugify(t) {
    let s = String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/,/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (s.length > 80) s = s.slice(0, 80).replace(/-[^-]*$/, '');
    return s || 'post';
  }

  /* the editor: "## Heading" starts a section; a blank line between paragraphs */
  const bodyToText = body => (body || []).map(s => (s.heading ? '## ' + s.heading + '\n' : '') + (s.paragraphs || []).join('\n\n')).join('\n\n');
  function textToBody(text) {
    const secs = []; let cur = null, para = [];
    const flush = () => { if (!para.length) return; if (!cur) { cur = { heading: '', paragraphs: [] }; secs.push(cur); } cur.paragraphs.push(para.join(' ').trim()); para = []; };
    for (const line of String(text || '').replace(/\r/g, '').split('\n')) {
      const h = line.match(/^\s*#{1,3}\s+(.+)$/);
      if (h) { flush(); cur = { heading: h[1].trim().slice(0, 90), paragraphs: [] }; secs.push(cur); continue; }
      if (!line.trim()) { flush(); continue; }
      para.push(line.trim());
    }
    flush();
    return secs.filter(s => s.paragraphs.length);
  }

  /* a written draft, tidied: plain text, sensible lengths */
  const tidy = (t, max) => String(t || '').replace(/\*\*|__|`/g, '').replace(/https?:\/\/\S+/gi, '').replace(/^#+\s*/, '').replace(/\s+/g, ' ').trim().slice(0, max);
  function tidyDraft(out) {
    const sections = (Array.isArray(out && out.sections) ? out.sections : []).slice(0, 6)
      .map(s => ({ heading: tidy(s.heading, 90), paragraphs: (Array.isArray(s.paragraphs) ? s.paragraphs : []).map(p => tidy(p, 2500)).filter(Boolean).slice(0, 5) }))
      .filter(s => s.paragraphs.length);
    const d = { title: tidy(out && out.title, 110), summary: tidy(out && out.summary, 260), sections };
    if (!d.title || !d.sections.length) throw new Error('The draft came back empty.');
    return d;
  }

  /* the numbers check: small whole numbers (counts, ordinals, "1/1") pass; amounts written short
     ("$1.2M", "$45K") may round; anything else that isn't in the facts is listed for the approver */
  function numbersIn(text) {
    const s = String(text || ''), out = [], taken = [];
    const free = i => !taken.some(([a, b]) => i >= a && i < b);
    let m;
    const MONEY = /\$\s?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(\s?(?:k|m|million|thousand)\b)?/gi;
    while ((m = MONEY.exec(s))) {
      let v = +m[1].replace(/,/g, ''); const u = (m[2] || '').trim().toLowerCase();
      if (u === 'k' || u === 'thousand') v *= 1e3; else if (u === 'm' || u === 'million') v *= 1e6;
      out.push({ raw: m[0].trim(), v, approx: !!u }); taken.push([m.index, m.index + m[0].length]);
    }
    const PCT = /(\d+(?:\.\d+)?)\s?(?:%|percent\b)/gi;
    while ((m = PCT.exec(s))) if (free(m.index)) { out.push({ raw: m[0], v: +m[1] }); taken.push([m.index, m.index + m[0].length]); }
    const NUM = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
    while ((m = NUM.exec(s))) if (free(m.index)) out.push({ raw: m[0], v: +m[0].replace(/,/g, '') });
    return out;
  }
  function factValues(facts) {
    const vals = new Set();
    const walk = x => {
      if (x == null) return;
      if (typeof x === 'number') vals.add(x);
      else if (typeof x === 'string') numbersIn(x).forEach(n => vals.add(n.v));
      else if (Array.isArray(x)) x.forEach(walk);
      else if (typeof x === 'object') Object.values(x).forEach(walk);
    };
    walk(facts);
    return [...vals];
  }
  function numberChecks(draft, facts) {
    const vals = factValues(facts);
    const text = [draft.title, draft.summary, ...(draft.sections || []).flatMap(x => [x.heading, ...(x.paragraphs || [])])].join('\n');
    const bad = numbersIn(text).filter(n => !(Number.isInteger(n.v) && n.v <= 10) &&
      !vals.some(v => n.approx ? Math.abs(v - n.v) <= Math.max(1, v * 0.06) : Math.abs(v - n.v) < 0.5)).map(n => n.raw);
    return [...new Set(bad)];
  }

  const LABEL = { roundup: 'Weekly roundup', sale: 'Sale spotlight', just_listed: 'Just listed', release: 'New release', character: 'Character spotlight' };
  const B = { LABEL, slugify, bodyToText, textToBody, tidy, tidyDraft, numbersIn, factValues, numberChecks };
  if (typeof module === 'object' && module.exports) module.exports = B; else root.POPBLOG = B;
})(typeof window !== 'undefined' ? window : this);
