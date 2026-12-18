#!/usr/bin/env node
// Local preview with the API: serves the site like Vercel (clean URLs) and runs api/*.js functions.
//   node tools/dev_server.js [port]      (default 8143)
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.argv[2] || process.env.PORT || 8143);
const VERCEL = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function sendFile(res, file) {
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  let p = decodeURIComponent(url.pathname);
  // vercel.json rewrites with a plain source path (e.g. /newsletter -> /api/newsletter)
  const rw = (VERCEL.rewrites || []).find(r => r.source === p);
  if (rw) { const to = new URL(rw.destination, url); p = to.pathname; to.searchParams.forEach((v, k) => url.searchParams.set(k, v)); }
  const fn = p.match(/^\/api\/([a-z0-9-]+)$/);
  if (fn) {
    const file = path.join(ROOT, 'api', fn[1] + '.js');
    if (!fs.existsSync(file)) { res.writeHead(404); res.end('no such function'); return; }
    const shim = {
      setHeader: (k, v) => res.setHeader(k, v),
      status(c) { res.statusCode = c; return shim; },
      json(b) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); },
      send(b) { res.end(typeof b === 'string' || Buffer.isBuffer(b) ? b : JSON.stringify(b)); },
      end(b) { res.end(b); },
    };
    try { await require(file)({ method: req.method, query: Object.fromEntries(url.searchParams), headers: req.headers }, shim); }
    catch (e) { res.statusCode = 500; res.end(String(e.stack || e)); }
    return;
  }
  let file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  sendFile(res, file);
}).listen(PORT, () => console.log(`Pop Card Index dev server: http://localhost:${PORT}`));
