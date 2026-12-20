#!/usr/bin/env node
/* =============================================================================
   tools/blog_task.js — the hands of the "Pop blog writer" scheduled task (Claude app, Drew's Mac).
   The same as F1 Card Index's tools/blog_task.js, for Pop Card Index.

     node tools/blog_task.js next     what to write next → ~/.pop-blog/job.json (fact sheet + writing rules)
     node tools/blog_task.js check    the draft in ~/.pop-blog/draft.json against the job's facts:
                                      numbers that aren't in the facts, title/summary length, word count
     node tools/blog_task.js save     file that draft in /admin as a draft (never publishes)
     next --key <dedupe key>          a specific item instead (e.g. sale:cheshire-cat-jjsqqk); save --model <name> labels the writer
     next --refresh <post id>         rewrite a draft from freshly built facts (e.g. after prices changed)

   Order of work: requests queued in popcardindex.com/admin ("Ask for a draft", "Ask for a rewrite" with
   an optional note), then whatever is due today (tools/blog_core.js decides). `next` says "none" when
   there's nothing to do. The Supabase service key comes from the macOS Keychain (service
   f1ci-supabase-service, the same database as F1 Card Index); nothing here prints it.
   Options: --job <file>, --draft <file> to use other paths.
   ============================================================================= */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
  process.env.SUPABASE_SERVICE_ROLE_KEY = execFileSync('security', ['find-generic-password', '-s', 'f1ci-supabase-service', '-w']).toString().trim();
if (!process.env.SUPABASE_URL) process.env.SUPABASE_URL = 'https://xvpvvzvmozusfvyebvyq.supabase.co';
const B = require('./blog_core.js');

const DIR = path.join(os.homedir(), '.pop-blog');
const arg = (n, dflt) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : dflt; };
const JOB = arg('job', path.join(DIR, 'job.json'));
const DRAFT = arg('draft', path.join(DIR, 'draft.json'));
const MODEL = arg('model', 'Claude (scheduled task)');
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const flat = got => ({ kind: got.c.kind, key: got.c.key, existing: got.ex, facts: got.built.facts, cards: got.built.cards });

async function next() {
  let job = null;
  const key = arg('key', null), refresh = arg('refresh', null);
  if (refresh) {
    const p = await B.getPost(+refresh);
    if (!p) throw new Error('No post ' + refresh);
    if (p.status === 'published') throw new Error('Post ' + refresh + ' is published; unpublish it first.');
    const got = await B.buildKey(p.dedupe_key);
    if (!got) throw new Error(p.dedupe_key + ' can no longer be rebuilt from today\u2019s data.');
    job = { job: 'rewrite', refreshed: true, post: p.id, kind: p.kind, key: p.dedupe_key, facts: got.built.facts, cards: got.built.cards,
      note: arg('note', '') || 'The facts were rebuilt from current data; use the new figures throughout.',
      current: { title: p.title, summary: p.summary, sections: p.body } };
  }
  if (key && !job) { const got = await B.pick({ key }); job = got.reason ? { job: 'none', reason: got.reason } : { job: 'request', ...flat(got) }; }
  for (const r of job ? [] : (await B.pendingRequests()) || []) {
    if (r.post_id) {
      const p = await B.getPost(r.post_id);
      if (!p || p.status === 'published') { await B.finishRequest(r.id, p ? 'skipped: it is published' : 'skipped: no such post'); continue; }
      job = { job: 'rewrite', request: r.id, post: p.id, kind: p.kind, key: p.dedupe_key, facts: p.facts, note: r.note || '',
        current: { title: p.title, summary: p.summary, sections: p.body } };
      break;
    }
    const got = await B.pick({ kind: r.kind || null });
    if (got.reason) { await B.finishRequest(r.id, 'nothing to write: ' + got.reason); continue; }
    job = { job: 'request', request: r.id, ...flat(got) };
    break;
  }
  if (!job) { const got = await B.pick({}); job = got.reason ? { job: 'none', reason: got.reason } : { job: 'due', ...flat(got) }; }
  if (job.job !== 'none') {
    job.label = B.LABEL[job.kind];
    job.rules = B.rulesFor(job.kind) + (job.job === 'rewrite'
      ? '\n\nThis is a rewrite of the current draft (in "current"). ' + (job.note ? 'The editor asked for this change: ' + job.note : 'Make it better while keeping every fact exactly as given.')
      : '');
  }
  fs.mkdirSync(DIR, { recursive: true });
  try { fs.unlinkSync(DRAFT); } catch (e) { /* no old draft */ }
  fs.writeFileSync(JOB, JSON.stringify(job, null, 1));
  console.log(job.job === 'none' ? 'none: ' + job.reason : `${job.job}: ${job.label} (${job.key}) → ${JOB}; write the draft to ${DRAFT}`);
}

function review() {
  const job = readJson(JOB), d = B.tidyDraft(readJson(DRAFT));
  const numbers = B.numberChecks(d, job.facts);
  const words = d.sections.flatMap(s => s.paragraphs).join(' ').split(/\s+/).filter(Boolean).length;
  const notes = [];
  if (d.title.length > 70) notes.push(`the title is ${d.title.length} characters (70 at most)`);
  if (d.summary.length > 155) notes.push(`the summary is ${d.summary.length} characters (155 at most)`);
  if (words < 230 || words > 480) notes.push(`${words} words (aim for 250 to 450)`);
  if (d.sections.length < 2 || d.sections.length > 4) notes.push(`${d.sections.length} sections (2 to 4)`);
  return { job, d, numbers, notes, words };
}

async function check() {
  const { numbers, notes, words } = review();
  console.log(JSON.stringify({ ok: !numbers.length && !notes.length, numbersNotInFacts: numbers, notes, words }, null, 1));
}

async function save() {
  const { job, d, numbers } = review();
  if (job.job === 'none') throw new Error('Nothing to save: the job is "none".');
  let row;
  if (job.job === 'rewrite') {
    const p = await B.getPost(job.post);
    if (!p) throw new Error('The post being rewritten is gone (id ' + job.post + ').');
    row = await B.saveRewrite(p, d, { model: MODEL, ...(job.refreshed ? { facts: job.facts, cards: job.cards } : {}) });
  } else {
    row = await B.saveDraft({ kind: job.kind, key: job.key }, { facts: job.facts, cards: job.cards }, job.existing, d, { model: MODEL });
  }
  if (job.request) await B.finishRequest(job.request, 'draft ' + row.id + ' saved');
  try { fs.unlinkSync(JOB); fs.unlinkSync(DRAFT); } catch (e) { /* already gone */ }
  console.log(JSON.stringify({ saved: row.id, kind: job.label, title: row.title, status: row.status, numbersNotInFacts: numbers,
    review: 'https://www.popcardindex.com/admin' }, null, 1));
}

const run = { next, check, save }[process.argv[2]];
if (!run) { console.error('usage: node tools/blog_task.js next | check | save'); process.exit(2); }
run().catch(e => { console.error('blog_task ' + process.argv[2] + ' failed: ' + (e && e.message || e)); process.exit(1); });
