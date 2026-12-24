// Test harness: extracts the inline <script> from data_anonymizer.html and runs it
// in a sandboxed Node vm context, so tests exercise the real shipped logic instead of
// a reimplementation. Mirrors the audit's own methodology of pulling functions out of
// the HTML verbatim and running them in plain Node scripts.
//
// How it works:
//   - The inline script is not a module, so it can't be `require()`d directly. We run
//     it with Node's `vm` module inside a fabricated DOM (just enough of `document`/`$`/
//     etc. for the script to execute without throwing at load time — none of the fake
//     elements need to behave like a real browser, since the tests call the extracted
//     functions directly rather than clicking buttons).
//   - The script begins with 'use strict', which we strip before running it in the vm
//     context: a strict-mode top-level function/const declaration does NOT attach to
//     the global object, so nothing would be reachable afterwards. In sloppy mode, the
//     vm context's global object (our `sandbox`) picks up every top-level `function`
//     declaration as its own property, which is how `loadApp()` below retrieves them.
//   - `const`/`let` bindings (e.g. `state`) still don't attach to the global object even
//     in sloppy mode, so the extracted script has one line appended that copies
//     everything a test might need onto `globalThis.__extract`.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
// DM_HTML lets a test run be pointed at another copy of the page (e.g. an older release).
const HTML_PATH = process.env.DM_HTML || path.join(ROOT, 'data_anonymizer.html');
const VENDOR_PATH = path.join(ROOT, 'vendor', 'xlsx.full.min.js');

const require = createRequire(import.meta.url);

const EXPORT_NAMES = [
  'state', 'isNum', 'minMax', 'shuffle', 'parseDelimitedText', 'sheetToRows',
  'detectType', 'injectParsedData', 'isLabelType', 'buildTextLabelMap', 'applyTextLabels',
  'applyLite', 'applyStrong', 'applyVault', 'applyDateShift',
  'groupColsByMode', 'effectiveMode', 'runAnonymization', 'buildRunReport',
  'exportAs', 'neutralizeFormula', 'MODE_LABELS',
];
// Added in 1.2.0; exported only if the page defines them, so older pages still load.
const OPTIONAL_NAMES = [
  'setData', 'decodeText', 'runMessages', 'reportToText', 'exportMapping', 'safeSheetName',
  'xlsxValue', 'roundTo', 'looksLikeId', 'columnMode', 'formatDate', 'asDate',
  'handleFile',
];

/** A generic auto-vivifying fake DOM element — supports every method/property the
 *  inline script touches at top-level parse time or inside the functions under test. */
function makeElement(id) {
  const listeners = {};
  return {
    id,
    value: '',
    checked: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    className: '',
    style: {},
    dataset: {},
    classList: {
      _set: new Set(),
      add(...c) { c.forEach(x => this._set.add(x)); },
      remove(...c) { c.forEach(x => this._set.delete(x)); },
      toggle(c, force) { if (force === undefined) { this._set.has(c) ? this._set.delete(c) : this._set.add(c); } else if (force) this._set.add(c); else this._set.delete(c); },
      contains(c) { return this._set.has(c); },
    },
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {},
    log: [],   // text of appended children (toasts), for tests that check a message
    appendChild(el) { this.log.push(String(el && (el.innerHTML || el.textContent))); }, removeChild() {},
    querySelector() { return makeElement('anon'); },
    querySelectorAll() { return []; },
    focus() {}, select() {}, click() {},
  };
}

export function loadApp({ crypto = globalThis.crypto } = {}) {
  const html = readFileSync(HTML_PATH, 'utf8');
  const match = html.match(/<script>\n([\s\S]*?)\n<\/script>\n<\/body>/);
  if (!match) throw new Error('Could not locate the inline <script> block in data_anonymizer.html');

  let code = match[1];
  // Strict mode would keep every top-level function/const out of the vm context's
  // global object — see module docstring above.
  code = code.replace(/^'use strict';\s*\n/, '');
  code += `\nglobalThis.__extract = { ${EXPORT_NAMES.join(', ')} };\n`;
  code += OPTIONAL_NAMES.map(n => `if (typeof ${n} === 'function') __extract.${n} = ${n};\n`).join('');
  // The sandbox is given Node's own Date (below) so that dates built by the vendored
  // SheetJS, which lives in the outer realm, pass `instanceof Date` inside it.
  code += `\nglobalThis.__vmDate = Date;\n`;

  const XLSX = require(VENDOR_PATH);

  const elements = new Map();
  const $ = id => {
    if (!elements.has(id)) elements.set(id, makeElement(id));
    return elements.get(id);
  };
  const document = {
    getElementById: $,
    querySelector() { return makeElement('anon'); },
    querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {},
    createElement(tag) { return makeElement('created_' + tag); },
    body: makeElement('body'),
  };

  const downloads = [];   // { name?, text } for Blob downloads, { workbook } for .xlsx
  const sandbox = {
    Date,
    XLSX: { ...XLSX, utils: XLSX.utils, writeFile: (workbook, name) => downloads.push({ workbook, name }) },
    document,
    navigator: { clipboard: { readText: async () => '', writeText: async () => {} } },
    location: { protocol: 'https:', hostname: 'localhost' },
    URL: { createObjectURL: b => { downloads.push({ text: b.parts.join('') }); return 'blob:mock'; }, revokeObjectURL() {} },
    Blob: class Blob { constructor(parts, opts) { this.parts = parts; this.type = opts && opts.type; } },
    crypto,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    Uint32Array,
    // Reads the test's { name, bytes } files, at once.
    FileReader: class FileReader { readAsArrayBuffer(file) { this.onload({ target: { result: new Uint8Array(file.bytes).buffer } }); } },
    console,
    // Long timers (URL revocation, toast removal) must not hold the test process open.
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (ms > 1000) t.unref(); return t; },
    requestAnimationFrame: fn => setTimeout(fn, 0),
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'data_anonymizer.inline.js' });

  return { ...sandbox.__extract, $, document, XLSX, Date: sandbox.__vmDate, downloads };
}

/** Objects/arrays built inside the vm sandbox belong to a different realm than the
 *  test file, so Node's strict deepEqual (which also compares [[Prototype]]) reports
 *  them as unequal even with identical contents. Round-tripping through JSON produces
 *  a plain value in the *caller's* realm, which is all these tests need to compare. */
export function toPlain(value) {
  return JSON.parse(JSON.stringify(value));
}
