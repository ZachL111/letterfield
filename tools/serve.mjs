// Serve the game for a look on this computer or on a phone on the same Wi-Fi.
// usage: node tools/serve.mjs [port] [--lan]
// Until the real photographs are in assets/photos, stand-in credits and flat skies are served.
import http from 'http';
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const port = Number(process.argv.find((a) => /^\d+$/.test(a))) || 8765;
const host = process.argv.includes('--lan') ? '0.0.0.0' : '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const SKY = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc2e0"/><stop offset=".55" stop-color="#e9d8a6"/><stop offset=".56" stop-color="#7d9a4a"/><stop offset="1" stop-color="#3f5a26"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#g)"/></svg>`;

http
  .createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(root, path.normalize(rel));
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      return fs.createReadStream(file).pipe(res);
    }
    if (rel === '/assets/photos/credits.json') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(fs.readFileSync(path.join(root, 'tools/dev/credits-stub.json')));
    }
    if (/^\/assets\/photos\/.+\.jpg$/.test(rel)) {
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
      return res.end(SKY);
    }
    res.writeHead(404).end('not found');
  })
  .listen(port, host, () => console.log(`Letterfield at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/`));
