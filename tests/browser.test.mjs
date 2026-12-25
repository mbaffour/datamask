// Runs tests/browser-harness.html in headless Chrome (set CHROME_PATH if it is elsewhere).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromePath, runInChrome } from './chrome.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };

test('the real page in headless Chrome', { skip: chromePath ? false : 'no Chrome found' }, async t => {
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const results = await runInChrome(`http://127.0.0.1:${server.address().port}/tests/browser-harness.html`,
      { flags: ['--window-size=900,1000'] });
    results.forEach(r => t.diagnostic(`${r.pass ? 'PASS' : 'FAIL'} ${r.name}`));
    assert.deepEqual(results.filter(r => !r.pass), []);
  } finally {
    server.closeAllConnections();
    await new Promise(r => server.close(r));
  }
});
