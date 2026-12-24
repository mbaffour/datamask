// Regression tests for the December 2026 loop (DAT-R1-xx). All data is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, toPlain } from './lib/extract.mjs';

/** An app with the page's default settings and one dataset loaded (first row = headers). */
function withData(table, select, opts = {}) {
  const app = loadApp(opts.load);
  const d = { liteNoise: '25', liteDec: '-1', strongDist: '5', strongMix: '15', strongScale: '1000',
    strongDec: '3', vaultDec: '-1', labelPassphrase: '', vaultSeed: '', dateGroup: '', ...opts.settings };
  Object.entries(d).forEach(([id, v]) => { app.$(id).value = v; });
  app.$('liteSign').checked = true;
  app.$('vaultShape').checked = true;
  app.state.selMode = opts.mode || 'lite';
  app.state.liteMethod = opts.method || 'noise';
  (app.setData || app.injectParsedData)(table);
  if (opts.settings && opts.settings.dateGroup !== undefined) app.$('dateGroup').value = opts.settings.dateGroup;
  select.forEach(c => app.state.selectedCols.add(app.state.headers.indexOf(c)));
  app.rows = table.slice(1);
  return app;
}
async function run(app) {
  const { masked, modesUsed } = await app.runAnonymization(app.rows);
  app.state.maskedData = masked;
  app.buildRunReport(app.rows, masked, modesUsed);
  return toPlain(masked);
}
const col = (rows, i) => rows.map(r => r[i]);
const report = (app, name) => toPlain(app.state.lastRunReport).columns.find(c => c.name === name);

test('DAT-R1-01: text in numeric columns is labelled, before and after row 200, in every mode', async () => {
  const table = [['mrn', 'late_id', 'keep']];
  for (let i = 0; i < 300; i++) {
    table.push([i % 10 === 0 ? `MRN-SYNTH${i}` : String(1000 + i), i < 270 ? String(i + 1) : `Synthetic Name${i}`, i === 5 ? 'NA' : 'x']);
  }
  for (const mode of ['lite', 'strong', 'vault']) {
    const app = withData(table, ['mrn', 'late_id'], { mode });
    const out = await run(app);
    out.forEach((r, i) => assert.doesNotMatch(r[0] + '|' + r[1], /SYNTH|Name/, `${mode} row ${i}`));
    assert.equal(report(app, 'mrn').labelled_non_conforming, 30);
    assert.equal(report(app, 'late_id').labelled_non_conforming, 30);
  }
});

test('DAT-R1-01: missing-value words stay, are counted and are announced', async () => {
  const app = withData([['v'], ['1'], ['2'], ['NA'], ['N/A'], ['.'], ['3'], ['<0.5'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'], ['10'], ['11'], ['12'], ['13'], ['14'], ['15'], ['16']], ['v']);
  const out = col(await run(app), 0);
  assert.deepEqual(out.slice(2, 5), ['NA', 'N/A', '.']);
  assert.match(out[6], /^SAMPLE_/);
  assert.equal(report(app, 'v').missing_kept, 3);
  assert.match(app.runMessages(app.state.lastRunReport).join(' '), /kept as they are: v \(3\)/);
});

test('DAT-R1-01: text in a date column is labelled', async () => {
  const table = [['dob']];
  for (let i = 1; i <= 18; i++) table.push([`2001-02-${String(i).padStart(2, '0')}`]);
  table.push(['approx 1950 (Synthetic)'], ['unknown person']);
  const app = withData(table, ['dob']);
  const out = col(await run(app), 0);
  assert.match(out[18], /^SAMPLE_/);
  assert.match(out[19], /^SAMPLE_/);
  assert.equal(report(app, 'dob').labelled_non_conforming, 2);
});

test('DAT-R1-02: negative numbers export unchanged, formulae are still neutralised', () => {
  const app = withData([['a'], ['x']], []);
  for (const s of ['-5.2', '+3', '-1e-6', '-0.790', '-', '.5']) assert.equal(app.neutralizeFormula(s), s);
  for (const s of ['=1+1', '-1+cmd', '@SUM(A1)', '+A1', '\t=1', '\r=1']) assert.equal(app.neutralizeFormula(s), "'" + s);
  app.state.maskedData = [[-0.79], ['=1+1']];
  app.exportAs('csv', 'f');
  assert.equal(app.downloads.at(-1).text, "a\n-0.79\n'=1+1");
});

function sheetFrom(XLSX) {
  const ws = XLSX.utils.aoa_to_sheet([
    ['name', 'raw', 'thousands', 'pct', 'bigint', 'padded'],
    ['P0', 0.123456789, 1234567.891, 0.1234567, 1234567890123, 42],
    ['P1', 0.246913578, 2469135.5, 0.25, 1234567890124, 7],
  ]);
  ['B', 'C', 'D', 'F'].forEach((c, i) => ['2', '3'].forEach(r => { ws[c + r].z = ['0.00', '#,##0', '0%', '00000'][i]; }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}

test('DAT-V1-04: decimal commas, percentages and a lone + export unchanged', () => {
  const app = withData([['a'], ['x']], []);
  for (const s of ['-0,100', '-1%', '+2.5%', '-12,5%', '-1,234.5', '+', '-']) assert.equal(app.neutralizeFormula(s), s);
  for (const s of ['-1%+A1', '-1,2+cmd', '+-1', '-%', '- 1+1', '+,', '=1,5', '@1%']) assert.equal(app.neutralizeFormula(s), "'" + s);
  app.state.headers = ['logfc', 'pct', 'growth'];
  app.state.maskedData = [['-0,100', '-1%', '+']];
  app.exportAs('csv', 'f');
  assert.equal(app.downloads.at(-1).text, 'logfc,pct,growth\n"-0,100",-1%,+');
});

test('DAT-R1-03: .xlsx numbers keep their stored value and export as numbers', () => {
  const app = loadApp();
  const wb = app.XLSX.read(new Uint8Array(sheetFrom(app.XLSX)), { type: 'array', cellDates: true, cellNF: true });
  const rows = app.sheetToRows(wb.Sheets.Data);
  assert.deepEqual(toPlain(rows[1]), ['P0', 0.123456789, 1234567.891, 0.1234567, 1234567890123, '00042']);
  app.state.headers = toPlain(rows[0]);
  app.state.fromSpreadsheet = false; // the added row is written the way CSV text is
  app.state.maskedData = [...rows.slice(1), ['007', '47.30', '12', '', '1.5', 'x']];
  app.state.activeSheet = 'Data';
  app.exportAs('xlsx', 'f');
  const ws = app.downloads.at(-1).workbook.Sheets.Data;
  assert.equal(ws.B2.t, 'n'); assert.equal(ws.B2.v, 0.123456789);
  assert.equal(ws.E3.v, 1234567890124);
  assert.equal(ws.F2.t, 's'); assert.equal(ws.F2.v, '00042');
  assert.deepEqual([ws.A4.t, ws.B4.t, ws.C4.t, ws.E4.t], ['s', 'n', 'n', 'n']); // 007 is in a text column
  assert.deepEqual([ws.B4.v, ws.B4.z], [47.3, '0.00']);
});

/** Export the loaded data as .xlsx bytes and read them back, as a spreadsheet would. */
function xlsxRoundTrip(app, table) {
  app.state.headers = table[0];
  app.state.maskedData = table.slice(1);
  app.state.activeSheet = 'Data';
  app.exportAs('xlsx', 'f');
  const bytes = app.XLSX.write(app.downloads.at(-1).workbook, { type: 'array', bookType: 'xlsx' });
  return app.XLSX.read(new Uint8Array(bytes), { type: 'array', cellNF: true }).Sheets.Data;
}

test('DAT-V1-01: an .xlsx column is all numbers or all text, never a mix', () => {
  const app = loadApp();
  const table = [['ph', 'od', 'sample', 'zip', 'limit', 'barcode']];
  for (let i = 0; i < 40; i++) {
    table.push([(6 + (i % 10) / 10).toFixed(1), i === 3 ? 'NA' : ((i % 4) / 4).toFixed(2), `S${i}`,
      i === 0 ? '02139' : '90210', i === 0 ? '<0.5' : String(i), i === 0 ? '1234567890123456' : '12']);
  }
  const ws = xlsxRoundTrip(app, table);
  const cells = c => table.slice(1).map((_, i) => ws[c + (i + 2)]);
  const mean = v => v.reduce((a, b) => a + b, 0) / v.length;
  assert.ok(cells('A').every(c => c.t === 'n' && c.z === '0.0'));
  assert.equal(mean(cells('A').map(c => c.v)), mean(table.slice(1).map(r => Number(r[0]))));
  assert.equal(cells('B').filter(c => c.t === 'n' && c.z === '0.00').length, 39);
  assert.equal(ws.B5.v, 'NA');
  for (const c of ['C', 'D', 'E', 'F']) assert.ok(cells(c).every(x => x.t === 's'), c + ' is all text');
  assert.equal(ws.F2.v, '1234567890123456');
});

test('DAT-V1-02: NaN and Infinity stay as written in .xlsx', () => {
  const app = loadApp();
  const ws = xlsxRoundTrip(app, [['a', 'b'], ['1.5', '1'], ['NaN', 'Infinity'], ['2.5', '-Infinity']]);
  assert.deepEqual([ws.A2.t, ws.A3.t, ws.A3.v, ws.A4.t], ['n', 's', 'NaN', 'n']);
  assert.deepEqual([ws.B2.t, ws.B3.t, ws.B3.v, ws.B4.t, ws.B4.v], ['s', 's', 'Infinity', 's', '-Infinity']);
});

test('DAT-R1-04: blank and whitespace cells are never zeros', async () => {
  const table = [['v']];
  for (let i = 0; i < 300; i++) table.push([i % 3 === 0 ? (i % 2 ? ' ' : '') : String(50 + (i % 10))]);
  const real = table.slice(1).map(r => r[0]).filter(v => v.trim() !== '');
  for (const method of ['shuffle', 'replace', 'noise']) {
    const app = withData(table, ['v'], { method });
    const out = col(await run(app), 0);
    out.forEach((v, i) => { if (table[i + 1][0].trim() === '') assert.equal(v, table[i + 1][0]); });
    const nums = out.filter(v => String(v).trim() !== '').map(Number);
    assert.equal(nums.length, real.length);
    if (method === 'shuffle') assert.deepEqual(nums.sort(), real.map(Number).sort());
    if (method === 'replace') assert.ok(Math.min(...nums) >= 50 && Math.max(...nums) <= 59);
  }
  const app = withData(table, ['v'], { mode: 'vault', settings: { vaultSeed: 'seeded phrase' } });
  const nums = col(await run(app), 0).filter(v => String(v).trim() !== '').map(Number);
  const mean = nums.reduce((a, b) => a + b) / nums.length;
  assert.ok(Math.abs(mean - 54.5) < 0.8, 'vault mean ' + mean);
  assert.ok(Math.min(...nums) >= 48);
});

test('DAT-R1-05: dates in unselected columns do not move with the time zone', () => {
  const before = process.env.TZ;
  try {
    for (const TZ of ['America/Chicago', 'Asia/Tokyo', 'UTC']) {
      process.env.TZ = TZ;
      const app = loadApp();
      app.state.headers = ['visit'];
      app.state.maskedData = [[new Date('2024-01-15T00:00:00Z')], [new Date('2024-07-15T13:30:00Z')]];
      app.state.activeSheet = 'Data';
      app.exportAs('csv', 'f');
      assert.equal(app.downloads.at(-1).text, 'visit\n2024-01-15\n2024-07-15T13:30:00', TZ);
      app.exportAs('json', 'f');
      assert.deepEqual(JSON.parse(app.downloads.at(-1).text)[0], { visit: '2024-01-15' }, TZ);
      app.exportAs('xlsx', 'f');
      assert.equal(app.downloads.at(-1).workbook.Sheets.Data.A2.v, 45306, TZ); // Excel serial of 2024-01-15
    }
  } finally {
    if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
  }
});

test('DAT-R1-06: unchanged values are counted as unchanged and warned about', async () => {
  const table = [['hiv', 'zero']];
  for (let i = 0; i < 100; i++) table.push([String(i % 2), '0']);
  const app = withData(table, ['hiv', 'zero'], { settings: { liteDec: '0' } });
  await run(app);
  const r = toPlain(app.state.lastRunReport);
  assert.equal(r.values_changed, 0);
  assert.deepEqual(r.unchanged_columns, ['hiv', 'zero']);
  assert.equal(report(app, 'hiv').values_unchanged, 100);
  assert.match(app.runMessages(app.state.lastRunReport).join(' '), /WARNING, values identical.*hiv \(100 of 100\)/);
});

test('DAT-R1-07: the two ids that collided get different 16-character labels', async () => {
  const app = withData([['id'], ['PT-043781'], ['PT-058290']], ['id'], { settings: { labelPassphrase: 'study' } });
  const out = col(await run(app), 0);
  assert.notEqual(out[0], out[1]);
  out.forEach(l => assert.match(l, /^SAMPLE_[0-9A-Z]{16}$/));
  assert.equal(out[0], 'SAMPLE_' + await expectedLabel('study::PT-043781')); // independent reference
});
async function expectedLabel(s) {
  const { createHash } = await import('node:crypto');
  const n = BigInt('0x' + createHash('sha256').update(s).digest('hex').slice(0, 32));
  return (n % 36n ** 16n).toString(36).toUpperCase().padStart(16, '0');
}

test('DAT-R1-07: a label collision stops the run with a message', async () => {
  const crypto = { subtle: { digest: async () => new ArrayBuffer(32) } };
  const app = withData([['id'], ['alpha'], ['beta']], ['id'], { load: { crypto }, settings: { labelPassphrase: 'p' } });
  await assert.rejects(run(app), /same label/);
});

test('DAT-R1-08: a passphrase typed after a first run is applied', async () => {
  const app = withData([['name'], ['Ann Synthetic'], ['Ben Synthetic']], ['name']);
  assert.match((await run(app))[0][0], /^SAMPLE_\d{3}$/);
  app.$('labelPassphrase').value = 'study';
  assert.match((await run(app))[0][0], /^SAMPLE_[0-9A-Z]{16}$/);
});

test('DAT-R1-10: sheet names are made legal for Excel', () => {
  const app = loadApp();
  assert.equal(app.safeSheetName('a_plain_text_export_with_a_very_long_name_2024').length, 31);
  assert.equal(app.safeSheetName('a[1]:b*?/\\c'), 'a_1__b____c');
  assert.equal(app.safeSheetName(''), 'Data');
});

test('DAT-R1-11: shuffle is an exact permutation of signed and tiny values', async () => {
  const table = [['v']];
  for (let i = 0; i < 100; i++) table.push([i % 2 ? `-${i}.125` : `${i}e-7`]);
  const app = withData(table, ['v'], { method: 'shuffle', settings: { liteDec: '2' } });
  const out = col(await run(app), 0);
  assert.deepEqual([...out].sort(), col(table.slice(1), 0).sort());
  assert.notDeepEqual(out, col(table.slice(1), 0));
});

test('DAT-R1-12: ISO and provable slash dates are date-shifted; ambiguous ones are labelled', async () => {
  const table = [['iso', 'dmy', 'ambiguous', 'compact']];
  for (let i = 1; i <= 20; i++) {
    const d = String(i).padStart(2, '0');
    table.push([`2024-01-${d}`, `${d}/03/2024`, `0${1 + (i % 9)}/02/2024`, `202401${d}`]);
  }
  const app = withData(table, ['iso', 'dmy', 'ambiguous']);
  assert.deepEqual(toPlain(app.state.colTypes), ['date', 'date', 'text', 'numeric']);
  const notes = app.state.dataNotes.join(' ');
  assert.match(notes, /dmy: read as day\/month\/year/);
  assert.match(notes, /ambiguous: looks like slash dates/);
  assert.match(notes, /compact: looks like dates written as YYYYMMDD/);
  const out = await run(app);
  out.forEach((r, i) => {
    assert.match(r[0], /^\d{4}-\d{2}-\d{2}$/);
    // Same row, same shift: 1 March and 1 January stay as far apart as before.
    const gap = (Date.parse(r[1]) - Date.parse(r[0])) / 86400000;
    assert.equal(gap, (Date.UTC(2024, 2, i + 1) - Date.UTC(2024, 0, i + 1)) / 86400000);
    assert.match(r[2], /^SAMPLE_/);
  });
});

test('DAT-R1-13: dates can be kept together by a subject column', async () => {
  const table = [['subject', 'visit']];
  for (let i = 0; i < 40; i++) table.push([`S${i % 4}`, `2024-03-${String((i % 28) + 1).padStart(2, '0')}`]);
  const app = withData(table, ['visit'], { settings: { dateGroup: '0' } });
  const out = await run(app);
  const offset = {};
  out.forEach((r, i) => {
    const d = Date.parse(r[1]) - Date.parse(table[i + 1][1]);
    assert.equal(offset[r[0]] ??= d, d);
  });
  assert.equal(app.state.lastRunReport.settings.date.one_shift_per, 'subject');
});

test('DAT-R1-14: Auto decimals keep the precision of each column', async () => {
  const table = [['molar', 'age']];
  for (let i = 1; i <= 20; i++) table.push([`${i}e-6`, String(20 + i)]);
  for (const mode of ['lite', 'vault']) {
    const app = withData(table, ['molar', 'age'], { mode });
    const out = await run(app);
    out.forEach(r => { assert.ok(r[0] !== 0, mode + ' molar ' + r[0]); assert.ok(Number.isInteger(r[1])); });
  }
  const app = withData(table, ['molar'], { settings: { liteDec: '2' } });
  await run(app);
  assert.equal(report(app, 'molar').rounded_to_zero, 20);
});

test('DAT-R1-15: an ID column can be set to Labels and keeps repeats linked', async () => {
  const app = withData([['record_id', 'MRN', 'age'], ['1', '10000000', '30'], ['2', '10000000', '31']], ['record_id', 'MRN', 'age']);
  assert.deepEqual([0, 1, 2].map(i => app.looksLikeId(i)), [true, true, false]);
  app.state.colModeOverrides = { 1: 'labels' };
  const out = await run(app);
  assert.match(out[0][1], /^SAMPLE_/);
  assert.equal(out[0][1], out[1][1]);
});

test('DAT-R1-18 / 23: the report records settings, version and unmasked columns', async () => {
  const app = withData([['patient_name', 'v'], ['Ann Synthetic', '1'], ['Ben Synthetic', '2']], ['v'], { settings: { labelPassphrase: 'secret-phrase' } });
  await run(app);
  const r = toPlain(app.state.lastRunReport);
  assert.equal(r.tool_version, '1.2.2');
  assert.deepEqual(r.settings.lite, { method: 'noise', noise_percent: 25, decimals: 'auto', preserve_sign: true });
  assert.deepEqual(r.columns_not_masked, ['patient_name']);
  assert.equal(r.passphrase_used, true);
  assert.doesNotMatch(app.reportToText(app.state.lastRunReport) + JSON.stringify(r), /secret-phrase/);
  assert.match(app.runMessages(app.state.lastRunReport).join(' '), /Not masked: patient_name/);
});

test('DAT-R1-20: repeated headers survive JSON export', () => {
  const app = loadApp();
  app.state.headers = ['name', 'OD', 'OD', '__proto__'];
  app.state.maskedData = [['a', 1, 2, '__proto__']];
  app.exportAs('json', 'f');
  assert.equal(app.downloads.at(-1).text.replace(/\s/g, ''), '[{"name":"a","OD":1,"OD_2":2,"__proto__":"__proto__"}]');
});

test('DAT-R1-21: a Latin-1 file is decoded and announced', () => {
  const app = loadApp();
  const latin = app.decodeText(new Uint8Array([0x4D, 0xFC, 0x6C]).buffer);
  assert.equal(latin.text, 'Mül');
  assert.match(latin.note, /Windows-1252/);
  assert.equal(app.decodeText(new TextEncoder().encode('Mül').buffer).note, '');
});

test('DAT-R1-22: decimal-comma columns are pointed out', () => {
  const app = withData([['od'], ['0,512'], ['0,601']], []);
  assert.match(app.state.dataNotes.join(' '), /od: looks like decimal-comma numbers/);
});

test('DAT-R1-25: settings and mapping do not carry over', async () => {
  const app = withData([['patient_name', 'v'], ['Ann Synthetic', '1'], ['Ben Synthetic', '2']], ['patient_name']);
  await run(app);
  app.state.selectedCols = new Set([1]);
  await run(app);
  await app.exportMapping('csv'); // no selected column has labels, so nothing is written
  assert.equal(app.downloads.length, 0);
  app.state.colModeOverrides = { 1: 'strong' };
  (app.setData || app.injectParsedData)([['a', 'b'], ['1', '2']]);
  assert.deepEqual(toPlain(app.state.colModeOverrides), {});
});

test('DAT-R1-27: Vault output for a given phrase is byte-identical to 1.1.0', async () => {
  // Golden values captured from release 1.1.0 (phrase "golden-phrase", 3 decimals).
  const golden = {
    true: [[10.445, 117.268], [-0.161, 121.712], [2.17, 130.965], [25.251, 141.282], [11.934, 129.06], [4.602, 131.25]],
    false: [[8.17, 127.576], [4.997, 126.479], [6.432, 122.546], [2.825, 106.213], [13.552, 120.612], [13.124, 100.675]],
  };
  const rows = [];
  for (let i = 0; i < 40; i++) rows.push([String((i * 7) % 23 + 0.5), String(100 + i)]);
  for (const shape of [true, false]) {
    const app = withData([['a', 'b'], ...rows], ['a', 'b'], { mode: 'vault', settings: { vaultDec: '3', vaultSeed: 'golden-phrase' } });
    app.$('vaultShape').checked = shape;
    assert.deepEqual((await run(app)).slice(0, 6), golden[shape]);
  }
});

test('DAT-R1-28: a shifted date is never the original date', () => {
  const app = loadApp();
  app.state.dateOrder = {};
  const day = new Date('2024-01-01T00:00:00Z');
  const out = app.applyDateShift(Array.from({ length: 20000 }, () => [day]), [0]);
  assert.equal(out.filter(r => r[0] === '2024-01-01').length, 0);
});

test('DAT-R1-29: __proto__ as a value is labelled, and trailing blank rows are dropped', async () => {
  const app = withData([['name'], ['__proto__'], ['constructor']], ['name']);
  (await run(app)).forEach(r => assert.match(r[0], /^SAMPLE_/));
  const ws = app.XLSX.utils.aoa_to_sheet([['a'], [1]]);
  ws['!ref'] = 'A1:A100000';
  assert.equal(app.sheetToRows(ws).length, 2);
});

test('DAT-R1-19: after a second pass the report still describes the file against the original', async () => {
  const app = withData([['name', 'v'], ['Ann Synthetic', '10'], ['Ben Synthetic', '20']], ['name', 'v']);
  await run(app);
  const first = app.state.maskedData;
  const { masked } = await app.runAnonymization(first, null, { rebuildTextMap: false, shiftDates: false });
  app.buildRunReport(app.rows, masked, ['lite'], { passes: 2, notRemasked: ['name'] });
  assert.equal(report(app, 'name').values_changed, 2);
  assert.equal(app.state.lastRunReport.passes, 2);
  assert.deepEqual(toPlain(app.state.lastRunReport.not_remasked_in_later_passes), ['name']);
});

test('DAT-R1-14: Auto decimals round to the column precision, and only avoid a false zero', async () => {
  const app = withData([['od', 'molar'], ['7.4', '1e-6'], ['8.1', '2e-6']], ['od', 'molar'], { method: 'replace' });
  for (let i = 0; i < 20; i++) {
    (await run(app)).forEach(r => {
      assert.equal(r[0], Number(r[0].toFixed(1)), 'one-decimal column stays at one decimal: ' + r[0]);
      assert.ok(r[1] > 0);
    });
  }
  assert.equal(app.roundTo(7.83456, 1, true), 7.8);
  assert.equal(app.roundTo(0.0345, 1, true), 0.0345);
  assert.equal(app.roundTo(0.0345, 1, false), 0);
});

test('DAT-R1-25: the date grouping choice does not carry over to the next dataset', () => {
  const app = withData([['subject', 'visit'], ['a', '2024-01-02']], ['visit'], { settings: { dateGroup: '0' } });
  app.setData([['visit', 'x'], ['2024-01-02', '1']]);
  assert.equal(app.$('dateGroup').value, '');
});

test('DAT-V1-03: the warnings only advise what helps', () => {
  const app = loadApp();
  const column = { name: 'score', values_changed: 1, values_unchanged: 9, rounded_to_zero: 2, mode: 'lite' };
  const messages = decimals => app.runMessages({ columns: [column], columns_not_masked: [], settings: { lite: { decimals } } }).join(' ');
  assert.match(messages('auto'), /set the column to Labels/);
  assert.doesNotMatch(messages('auto'), /use Labels, Replace or Vault|to Auto/);
  assert.match(messages('auto'), /choose a number of decimal places/);
  assert.match(messages(0), /Set decimal places to Auto/);
});

// ── Round 3 ─────────────────────────────────────────────────────────────

/** Cells of one column (header 'A', 'B', ...) of a re-read .xlsx sheet. */
const cellsOf = (ws, c, n) => Array.from({ length: n }, (_, i) => ws[c + (i + 2)]);

test('DAT-V2-01: text IDs from CSV are not turned into numbers, and the page names them', () => {
  const app = loadApp();
  const columns = {
    sample: ['1.1', '1.2', '1.9', '1.10', '1.11', '1.20'],
    passage: ['1.9', '1.10', '1.11', '1.12', '1.13', '1.14'],   // no two are equal as numbers, yet 1.10 would read as 1.1
    clone: ['1E1', '1E2', '2E1', '2E2', '3E5', '4E1'],
    phone: ['+15550100000', '+15550100001', '+15550100002', '+15550100003', '+15550100004', '+15550100005'],
    mixed: ['5', '5.0', '6', '7', '8', '9'],
    limit: ['<0.5', '1', '2', '3', '4', '5'],
  };
  const names = Object.keys(columns);
  const ws = xlsxRoundTrip(app, [names, ...columns.sample.map((_, i) => names.map(n => columns[n][i]))]);
  names.forEach((n, i) => {
    const got = cellsOf(ws, 'ABCDEF'[i], 6);
    assert.ok(got.every(c => c.t === 's'), n + ' is all text');
    assert.deepEqual(got.map(c => c.v), columns[n], n);
  });
  assert.match(app.$('toastContainer').log.join(' '), /Written as text.*sample, passage, clone, phone, mixed, limit\./);
});

test('DAT-V2-01: measurement columns from CSV are still all numbers', () => {
  const app = loadApp();
  const columns = {
    fixed: ['0.50', '0.51', '1.00', '0.50', '-0.00', '0.00'],
    floats: ['5.0', '7.25', '0.125', '10.0', '-0.0', '0.0'],    // as pandas writes them
    pval: ['1e-05', '2.5e-05', '0.05', '0.2', '1.5E-3', '3e-16'],
    code: ['1001', '1002', '1003', '1004', '1005', '1006'],
    r_format: ['0.0500', '0.0510', '1.20e-05', '0.0500', '0.9000', 'NA'],
  };
  const names = Object.keys(columns);
  const ws = xlsxRoundTrip(app, [names, ...columns.fixed.map((_, i) => names.map(n => columns[n][i]))]);
  names.forEach((n, i) => cellsOf(ws, 'ABCDE'[i], 6).forEach((c, r) => {
    if (columns[n][r] === 'NA') { assert.equal(c.v, 'NA'); return; }
    assert.equal(c.t, 'n', n + ' row ' + r);
    assert.equal(c.v + 0, Number(columns[n][r]) + 0);
  }));
  assert.equal(app.$('toastContainer').log.length, 0);
});

test('DAT-V2-01: text cells of an .xlsx source are written back as text', () => {
  const app = loadApp();
  app.state.fromSpreadsheet = true;
  const ws = xlsxRoundTrip(app, [['code', 'stored'], ['1001', 0.5], ['1002', 0.51]]);
  assert.deepEqual([ws.A2.t, ws.A2.v, ws.B2.t, ws.B2.v], ['s', '1001', 'n', 0.5]);
  app.injectParsedData([['code'], ['1001'], ['1002']], 'pasted');   // a paste afterwards is text data again
  assert.equal(app.state.fromSpreadsheet, false);
});

test('DAT-V2-02: full-precision numbers are numbers in .xlsx, long IDs are not', () => {
  const app = loadApp();
  const columns = {
    python: ['2.5876020973895162e-23', '0.13436424411240122', '1e-05', '0.5'],         // repr() in Python
    savetxt: ['2.587602097389516212e-23', '1.343642441124012210e-01', '1.000000000000000000e+00', '5.000000000000000000e-01'],
    barcode: ['1234567890123456', '1234567890123457', '1234567890123458', '12'],
    float_id: ['1234567890123456.0', '1234567890123457.0', '1234567890123458.0', '12.0'],
    long_code: ['1.23456789012345678901', '2.5', '3.5', '4.5'],                         // digits a number cannot hold
  };
  const names = Object.keys(columns);
  const ws = xlsxRoundTrip(app, [names, ...columns.python.map((_, i) => names.map(n => columns[n][i]))]);
  names.forEach((n, i) => {
    const got = cellsOf(ws, 'ABCDE'[i], 4), isNumber = i < 2;
    assert.deepEqual(got.map(c => [c.t, c.v]), columns[n].map(t => isNumber ? ['n', Number(t)] : ['s', t]), n);
  });
});

/** One column of [stored value, number format] cells, written to a real .xlsx and loaded by the page. */
function formattedColumn(app, cells) {
  const ws = app.XLSX.utils.aoa_to_sheet([['v'], ...cells.map(c => [c[0]])]);
  cells.forEach((c, i) => { ws['A' + (i + 2)].z = c[1]; });
  const wb = app.XLSX.utils.book_new();
  app.XLSX.utils.book_append_sheet(wb, ws, 'Data');
  return loadFile(app, 'formats.xlsx', app.XLSX.write(wb, { type: 'array', bookType: 'xlsx' })).slice(1).map(r => r[0]);
}

test('DAT-V1-06: identifiers shown through a number format keep their form, measurements keep their value', () => {
  const app = loadApp();
  const cases = [
    // [stored value, number format, expected cell]
    [42, '"MRN-"0000', 'MRN-0042'], [123456789, '000-00-0000', '123-45-6789'], [12345678, '000\\-00\\-0000', '012-34-5678'],
    [7, '"S"0', 'S7'], [21390001, '00000-0000', '02139-0001'], [5550100, '[<=9999999]###-####;(###) ###-####', '555-0100'],
    [42, '00000', '00042'], [42, '"Plate "000', 'Plate 042'], [42, '"MRN "000', 'MRN 042'], [42, '"No. "000', 'No. 042'], [42, '"Plate "000" A"', 'Plate 042 A'], [42, '"CAD"0000', 'CAD0042'],
    [42042, '000\\ 000', '042 042'],
    [1234.5678, '"$"#,##0.00', 1234.5678], [5.25, '0.0" mg"', 5.25], [12, '0" mg"', 12], [42, '"USD "0', 42],
    [1234567, '#\\ ##0', 1234567], [0.5, '0%', 0.5], [1234567, '#,##0', 1234567], [1234567, '#"."##0', 1234567], [1e-6, '0.00E+00', 1e-6],
    [-5, '0;[Red]\\-0', -5], [7.25, '"MRN-"0000', 7.25], [3, 'General', 3],
  ];
  cases.forEach(([value, format, expected]) => {   // a column each, as the form is decided per column (DAT-V3-02)
    assert.deepEqual(formattedColumn(app, [[value, format]]), [expected], format);
  });
});

test('DAT-V1-05: commas that may separate thousands are not called decimal commas', () => {
  const app = withData([['platelets', 'cells', 'od', 'mixed'],
    ['100,500', '1,234,567', '0,512', '1,250'], ['210,000', '12,000,000', '1,250', '1,2'], ['98,750', '3,450', '0,601', '2,500']], []);
  const note = name => app.state.dataNotes.filter(n => n.startsWith(name + ':')).join(' ');
  for (const name of ['platelets', 'cells']) {
    assert.match(note(name), /thousands separators.*or decimal commas.*Remove thousands separators/);
    assert.doesNotMatch(note(name), /Change the decimal separator to a dot before loading/);
  }
  for (const name of ['od', 'mixed']) assert.match(note(name), /looks like decimal-comma numbers/);
});

test('DAT-V1-07: a dropped time of day is announced, on loading and with the result', async () => {
  const table = [['when', 'day'], ['2024-01-15T13:30:00', '2024-01-15'], ['2024-01-16 00:00', '2024-01-16'], [new Date('2024-01-17T06:00:00Z'), '2024-01-17']];
  const app = withData(table, ['when', 'day']);
  assert.match(app.state.dataNotes.join(' '), /when: has times of day.*only the shifted date is written/);
  assert.doesNotMatch(app.state.dataNotes.join(' '), /day: has times/);
  const out = await run(app);
  out.forEach(r => assert.match(r[0], /^\d{4}-\d{2}-\d{2}$/));
  assert.equal(report(app, 'when').time_of_day_dropped, 2);
  assert.equal(report(app, 'day').time_of_day_dropped, 0);
  assert.match(app.runMessages(app.state.lastRunReport).join(' '), /Time of day dropped.*when \(2\)/);
  assert.match(app.reportToText(app.state.lastRunReport), /time_of_day_dropped=2/);
});

// ── Close-out ───────────────────────────────────────────────────────────

/** Load a file through the page's own file handler; the rows read, header first. */
function loadFile(app, name, content) {
  app.handleFile({ name, bytes: typeof content === 'string' ? new TextEncoder().encode(content) : new Uint8Array(content) });
  return toPlain(app.state.rawData);
}

test('DAT-V3-01: a text or HTML table under a spreadsheet name keeps its IDs as written', () => {
  const rows = [
    ['well', 'sample', 'clone', 'sid', 'od', 'gene', 'range', 'unit'],
    ['A01', '1.1', '1E1', '00042', '0.50', '1234567890123456789', '1-2', 'µg'],
    ['A02', '1.10', '1E2', '00043', '0.61', '1234567890123456788', '3/4', 'µg'],
    ['A03', '1.2', '3E5', '00044', '0.72', '1234567890123456787', '5-6', 'µg'],
  ];
  const lines = sep => rows.map(r => r.join(sep)).join('\n') + '\n';
  const html = `<html><body><table>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
  const files = { 'tab.xls': lines('\t'), 'tab.tab': lines('\t'), 'comma.xlsx': lines(','), 'html.xls': html, 'first.csv': lines(','),
    'pk.xls': 'PK' + lines('\t'),                                               // begins with the letters of a ZIP file
    'utf16.xls': [0xFF, 0xFE, ...Buffer.from(lines('\t'), 'utf16le')] };        // "Unicode text"
  for (const [name, content] of Object.entries(files)) {
    const app = loadApp();
    assert.deepEqual(loadFile(app, name, content).slice(1), rows.slice(1), name);
    assert.equal(app.state.fromSpreadsheet, false, name);
    app.state.maskedData = app.state.rawData.slice(1);
    app.exportAs('csv', 'f');
    assert.equal(app.downloads.at(-1).text.replace(/^\uFEFF/, '').trim().split(/\r?\n/)[2], rows[2].join(','), name);
    // .xlsx: the IDs stay text and are named on screen, the measurements are numbers
    const ws = xlsxRoundTrip(app, toPlain(app.state.rawData));
    ['B', 'C', 'D', 'F'].forEach(c => assert.deepEqual(cellsOf(ws, c, 3).map(x => [x.t, x.v]), rows.slice(1).map(r => ['s', r['ABCDEF'.indexOf(c)]]), name + ' ' + c));
    assert.deepEqual(cellsOf(ws, 'E', 3).map(x => [x.t, x.v]), [['n', 0.5], ['n', 0.61], ['n', 0.72]], name);
    assert.match(app.$('toastContainer').log.join(' '), /Written as text.*sample, clone, sid, gene/);
  }
});

test('DAT-V3-01: real workbooks are read as before, whichever format they are in', () => {
  const table = [['id', 'num', 'code'], ['1.10', 5.5, '1001'], ['1.1', 6, '00042']];
  const { XLSX } = loadApp();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(table), 'Data');
  for (const bookType of ['xlsx', 'xlsb', 'biff8', 'biff5', 'biff4', 'biff2', 'xlml', 'ods', 'fods', 'sylk', 'dif']) {
    const app = loadApp();
    assert.deepEqual(loadFile(app, 'book.xls', XLSX.write(wb, { type: 'array', bookType })), table, bookType);
    assert.equal(app.state.fromSpreadsheet, true, bookType);
  }
});

test('DAT-V3-02: currency, unit and thousands formats give the stored number, for the whole column', () => {
  const prices = [5, 5.5, 7, 8.25], whole = [5, 12, 73192, 8];
  for (const format of ['"US$"0', '"USD"0', '"CHF"0', '"kr"0', '"R$"0', '"A$"0', '"CHF "0', '"€"0', '00" mg"', '000" CFU"', '00"h"', '00\\ \\m\\g', '00" %"',
    '0\\ 000', '0" "000', '#\\ 000', '0\\ 000" CFU"', '"CHF"0\\ 000', '0\\ 000\\ "kr"']) {
    for (const values of [prices, whole]) {
      const app = loadApp();
      assert.deepEqual(formattedColumn(app, values.map(v => [v, format])), values, format);
      assert.deepEqual(toPlain(app.state.colTypes), ['numeric'], format);
    }
  }
  // the .xlsx written back: an average sees every cell
  const app = loadApp();
  const read = formattedColumn(app, prices.map(v => [v, '"US$"0']));
  assert.deepEqual(cellsOf(xlsxRoundTrip(app, [['price'], ...read.map(v => [v])]), 'A', 4).map(c => [c.t, c.v]), prices.map(v => ['n', v]));
});

test('DAT-V3-02: a column is wholly identifiers as shown or wholly stored numbers, never both', () => {
  const app = loadApp();
  const mrn = '"MRN-"0000', cases = [
    [[[42, mrn], [43, mrn]], ['MRN-0042', 'MRN-0043']],
    [[[42, '00000'], [90210, 'General'], [1234, '#,##0']], ['00042', '90210', '1234']],   // whole numbers beside identifiers: nothing lost as text
    [[[42, mrn], [43.5, mrn], [44, mrn]], [42, 43.5, 44]],                                // a fraction: these are measurements
    [[[5, '"D"0'], [5.5, '"D"0'], [7, 'General']], [5, 5.5, 7]],
    [[[42, '00000'], [7.25, 'General']], ['00042', '7.25']],                              // plain padding: leading zeros are never lost
  ];
  cases.forEach(([cells, expected]) => assert.deepEqual(formattedColumn(app, cells), expected));
  // a number in the header row does not decide for the column below it
  const ws = app.XLSX.utils.aoa_to_sheet([[0.5], [42], [43]]);
  ws.A2.z = ws.A3.z = mrn;
  assert.deepEqual(toPlain(app.sheetToRows(app.XLSX.read(app.XLSX.write({ SheetNames: ['s'], Sheets: { s: ws } }, { type: 'array', bookType: 'xlsx' }), { type: 'array', cellNF: true }).Sheets.s)),
    [[0.5], ['MRN-0042'], ['MRN-0043']]);
});
