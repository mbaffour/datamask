// The privacy promise is the product: no page may load anything from another host.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

for (const page of ['data_anonymizer.html', 'index.html', 'blog.html']) {
  test(`${page}: loads nothing from another host and has a CSP`, () => {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const loads = [...html.matchAll(/<(?:link|script|img|iframe)\b[^>]*?(?:href|src)\s*=\s*["']([^"']+)["']/g)].map(m => m[1]);
    assert.deepEqual(loads.filter(u => /^(https?:)?\/\//i.test(u)), []);
    assert.doesNotMatch(html, /fonts\.(googleapis|gstatic)\.com|@import\s|url\(\s*['"]?https?:/);
    const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
    assert.ok(csp, 'no CSP');
    assert.match(csp[1], /default-src 'none'/);
    assert.match(csp[1], /connect-src 'none'/);
    assert.doesNotMatch(csp[1], /frame-ancestors/);
  });
}

test('the vendored SheetJS file matches its recorded SHA-256', async () => {
  const { createHash } = await import('node:crypto');
  const hash = createHash('sha256').update(fs.readFileSync(path.join(root, 'vendor', 'xlsx.full.min.js'))).digest('hex');
  assert.ok(fs.readFileSync(path.join(root, 'vendor', 'README.md'), 'utf8').includes(hash));
});
