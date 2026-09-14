// DM-2 (P0): parseDelimitedText (.txt upload / clipboard paste) must handle real
// CSV/TSV quoting, not just a hand-rolled `split(sep)` — quoted fields, embedded
// delimiters/newlines inside quotes, doubled-quote escaping, and delimiter sniffing
// beyond just tab-or-comma (semicolon, for European CSVs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, toPlain } from './lib/extract.mjs';

test('DM-2: quoted field containing the delimiter stays one column', () => {
  const app = loadApp();
  const rows = toPlain(app.parseDelimitedText('name,note\n"Doe, Jane","hello, world"\n'));
  assert.deepEqual(rows, [['name', 'note'], ['Doe, Jane', 'hello, world']]);
});

test('DM-2: quoted field containing an embedded newline stays one row/column', () => {
  const app = loadApp();
  const rows = toPlain(app.parseDelimitedText('id,note\n1,"line one\nline two"\n2,plain\n'));
  assert.deepEqual(rows, [['id', 'note'], ['1', 'line one\nline two'], ['2', 'plain']]);
});

test('DM-2: doubled-quote escaping ("" -> ") inside a quoted field', () => {
  const app = loadApp();
  const rows = toPlain(app.parseDelimitedText('note\n"she said ""hi"""\n'));
  assert.deepEqual(rows, [['note'], ['she said "hi"']]);
});

test('DM-2: semicolon-delimited (European) CSV is sniffed, not collapsed to one column', () => {
  const app = loadApp();
  const rows = toPlain(app.parseDelimitedText('nom;age;ville\nJean;30;Paris\nMarie;25;Lyon\n'));
  assert.deepEqual(rows, [
    ['nom', 'age', 'ville'],
    ['Jean', '30', 'Paris'],
    ['Marie', '25', 'Lyon'],
  ]);
});

test('DM-2: tab-delimited text still works', () => {
  const app = loadApp();
  const rows = toPlain(app.parseDelimitedText('a\tb\tc\n1\t2\t3\n'));
  assert.deepEqual(rows, [['a', 'b', 'c'], ['1', '2', '3']]);
});

test('DM-2: CRLF line endings and a UTF-8 BOM are handled', () => {
  const app = loadApp();
  const rows = toPlain(app.parseDelimitedText('﻿a,b\r\n1,2\r\n'));
  assert.deepEqual(rows, [['a', 'b'], ['1', '2']]);
});

test('DM-2: ragged rows (fewer/more fields than the header) are padded, not misaligned', () => {
  const app = loadApp();
  const rows = toPlain(app.parseDelimitedText('a,b,c\n1,2\n3,4,5,6\n'));
  assert.equal(rows[0].length, rows[1].length);
  assert.equal(rows[0].length, rows[2].length);
});
