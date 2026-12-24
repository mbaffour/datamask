// Runs tests/browser-harness.html in headless Chrome (set CHROME_PATH if it is elsewhere).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const chrome = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
  .find(p => p && fs.existsSync(p));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };

test('the real page in headless Chrome', { skip: chrome ? false : 'no Chrome found' }, async t => {
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const { stdout } = await promisify(execFile)(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=900,1000', '--virtual-time-budget=20000',
      '--dump-dom', `http://127.0.0.1:${server.address().port}/tests/browser-harness.html`,
    ], { timeout: 60000, maxBuffer: 10 * 1024 * 1024 })
      // Headless Chrome sometimes exits non-zero after it has already dumped the finished page.
      .catch(e => { if (/<title>DONE:/.test(e.stdout || '')) return e; throw e; });
    const title = stdout.match(/<title>DONE:([\s\S]*?)<\/title>/);
    assert.ok(title, 'harness did not finish:\n' + stdout.slice(0, 3000));
    const results = JSON.parse(title[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    results.forEach(r => t.diagnostic(`${r.pass ? 'PASS' : 'FAIL'} ${r.name}`));
    assert.deepEqual(results.filter(r => !r.pass), []);
  } finally {
    server.closeAllConnections();
    await new Promise(r => server.close(r));
  }
});
