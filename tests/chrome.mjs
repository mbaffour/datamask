// Opens a page in headless Chrome and waits, in real time, for it to set
// document.title to "DONE:<json>". Uses the DevTools protocol (no packages):
// --virtual-time-budget ran out while blobs were still being encoded.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const chromePath = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
  .find(p => p && fs.existsSync(p));

export async function runInChrome(url, { flags = [], timeout = 60000 } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-test-'));
  const child = spawn(chromePath, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, ...flags, 'about:blank'], { stdio: 'ignore' });
  const exited = new Promise(r => child.on('exit', r));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const deadline = Date.now() + timeout;
  let socket;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    let page;
    while (!page) {
      if (Date.now() > deadline) throw new Error('Chrome did not start');
      await sleep(50);
      if (!fs.existsSync(portFile)) continue;
      const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()).catch(() => []);
      page = targets.find(t => t.type === 'page');
    }
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let id = 0;
    const pending = new Map();
    socket.onmessage = e => { const m = JSON.parse(e.data); pending.get(m.id)?.(m.result); pending.delete(m.id); };
    const send = (method, params) => new Promise(resolve => {
      pending.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
    await send('Page.navigate', { url });
    let title = '';
    while (!title.startsWith('DONE:')) {
      if (Date.now() > deadline) throw new Error('the page did not finish: ' + title.slice(0, 3000));
      await sleep(100);
      title = (await send('Runtime.evaluate', { expression: 'document.title', returnByValue: true }))?.result?.value || '';
    }
    return JSON.parse(title.slice(5));
  } finally {
    socket?.close();
    child.kill();
    await exited;
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
