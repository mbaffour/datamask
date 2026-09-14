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
const HTML_PATH = path.join(ROOT, 'data_anonymizer.html');
const VENDOR_PATH = path.join(ROOT, 'vendor', 'xlsx.full.min.js');

const require = createRequire(import.meta.url);

const EXPORT_NAMES = [
  'state', 'isNum', 'minMax', 'shuffle', 'parseDelimitedText', 'sheetToRows',
  'detectType', 'isLabelType', 'buildTextLabelMap', 'applyTextLabels',
  'applyLite', 'applyStrong', 'applyVault', 'applyDateShift',
  'groupColsByMode', 'effectiveMode', 'runAnonymization', 'buildRunReport',
  'exportAs', 'neutralizeFormula', 'MODE_LABELS',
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
    appendChild() {}, removeChild() {},
    querySelector() { return makeElement('anon'); },
    querySelectorAll() { return []; },
    focus() {}, select() {}, click() {},
  };
}

export function loadApp() {
  const html = readFileSync(HTML_PATH, 'utf8');
  const match = html.match(/<script>\n([\s\S]*?)\n<\/script>\n<\/body>/);
  if (!match) throw new Error('Could not locate the inline <script> block in data_anonymizer.html');

  let code = match[1];
  // Strict mode would keep every top-level function/const out of the vm context's
  // global object — see module docstring above.
  code = code.replace(/^'use strict';\s*\n/, '');
  code += `\nglobalThis.__extract = { ${EXPORT_NAMES.join(', ')} };\n`;
  // vm.createContext() gives this code its own realm with its own Date/Array/Object
  // built-ins — an object built with Node's outer `Date` would fail `instanceof Date`
  // checks made from inside the sandbox. Expose the sandbox's own Date constructor so
  // tests can build Date values the extracted code will actually recognize as dates.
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

  const sandbox = {
    XLSX,
    document,
    navigator: { clipboard: { readText: async () => '', writeText: async () => {} } },
    location: { protocol: 'https:', hostname: 'localhost' },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL() {} },
    Blob: class Blob { constructor(parts, opts) { this.parts = parts; this.type = opts && opts.type; } },
    crypto: globalThis.crypto,
    TextEncoder,
    Uint32Array,
    console,
    setTimeout,
    requestAnimationFrame: fn => setTimeout(fn, 0),
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'data_anonymizer.inline.js' });

  return { ...sandbox.__extract, $, document, XLSX, Date: sandbox.__vmDate };
}

/** Objects/arrays built inside the vm sandbox belong to a different realm than the
 *  test file, so Node's strict deepEqual (which also compares [[Prototype]]) reports
 *  them as unequal even with identical contents. Round-tripping through JSON produces
 *  a plain value in the *caller's* realm, which is all these tests need to compare. */
export function toPlain(value) {
  return JSON.parse(JSON.stringify(value));
}
