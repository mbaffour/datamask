// DM-1 (P0): 'mixed' columns must actually get masked, not silently left untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, toPlain } from './lib/extract.mjs';

function freshApp() {
  const app = loadApp();
  app.$('liteNoise').value = '25';
  app.$('liteDec').value = '2';
  app.$('liteSign').checked = true;
  app.state.liteMethod = 'noise';
  app.state.selMode = 'lite';
  return app;
}

test('DM-1: a selected mixed-type column is masked (text-label substitution), not left unchanged', async () => {
  const app = freshApp();
  // An MRN-like column: mostly numeric-looking strings, with a few letters mixed in —
  // classic 'mixed' bucket per detectType's num/tot ratio.
  const rows = [
    ['1001', 30], ['1002', 31], ['1003', 32], ['A104', 33], ['1005', 34],
  ];
  app.state.headers = ['mrn', 'age'];
  app.state.colTypes = ['mixed', 'numeric'];
  app.state.selectedCols = new Set([0, 1]);

  const { masked } = await app.runAnonymization(rows, null);

  // Every row's mixed-column value must differ from the original — if even one is
  // unchanged the whole point of DM-1 (mixed columns being silently skipped) regresses.
  rows.forEach((row, i) => {
    assert.notEqual(masked[i][0], row[0], `row ${i} mrn should have been label-substituted`);
  });

  // And the report must not flag it as an unchanged column.
  // (JSON round-trip: arrays built inside the vm sandbox are a different realm's Array,
  // so assert's strict deepEqual would fail on prototype identity alone.)
  app.buildRunReport(rows, masked, ['lite']);
  assert.deepEqual(toPlain(app.state.lastRunReport.unchanged_columns), []);
});

test('DM-1: buildRunReport flags a selected column whose values never change', async () => {
  const app = freshApp();
  const rows = [[5], [6], [7]];
  app.state.headers = ['x'];
  // Force a pathological type the masking engines don't recognize, simulating a
  // regression where some column type falls through every engine unmasked.
  app.state.colTypes = ['numeric'];
  app.state.selectedCols = new Set([0]);
  // masked identical to original — simulate a no-op run
  const masked = rows.map(r => [...r]);
  app.buildRunReport(rows, masked, ['lite']);
  assert.deepEqual(toPlain(app.state.lastRunReport.unchanged_columns), ['x']);
});

test('DM-1: isLabelType treats both text and mixed as label-substituted', () => {
  const app = loadApp();
  assert.equal(app.isLabelType('text'), true);
  assert.equal(app.isLabelType('mixed'), true);
  assert.equal(app.isLabelType('numeric'), false);
  assert.equal(app.isLabelType('date'), false);
});
