# Changelog

All notable changes to DataMask are documented in this file.

## [1.2.2] — 2026-12-24

Fixes to faults in 1.2.0 and 1.2.1, found on review before either was released.

- Numbers change: `.xlsx` downloads no longer turn text IDs into numbers. 1.2.1 made samples `1.1` and `1.10` both 1.1, clones `1E1`, `1E2` and `3E5` 10, 100 and 300000, and phone `+15550100000` 15550100000. Text cells of a real `.xlsx` or `.xls` workbook now stay text (also plain codes such as `1001`, which 1.2.0 made numbers). A column from CSV, TSV, TXT or pasted data is written wholly as text if an entry has a leading `+` or an unsigned exponent (`1E1`; `1e-05` is a number), if two different entries are the same number, or if one ends in a zero that others lack (`1.10` beside `1.9`). Fixed-decimal columns such as `0.50`, `0.51` are still numbers. Side effects: titres typed as `1e8`, and measurements typed with uneven decimals such as `0.50` and `1`, are now text.
- Numbers change: a plain-text or HTML table saved under a spreadsheet name (`.xls`, `.xlsx`, or another name such as `.tab`) is now read as text, like CSV. 1.2.0 and 1.2.1 let the reader guess numbers, so every download, not only `.xlsx`, had samples `1.1` and `1.10` both as 1.1, clones `1E1` and `3E5` as 10 and 300000, ID `00042` as 42, and 19-digit IDs merged into one value; 1.1.0 kept them as written. Entries such as `1-2` or `3/4`, which became dates in 2001 in all versions, also stay as written, and `µ` and accents in such files are no longer garbled. As with CSV, dates such as `1/2/2024` and numbers such as `1,234` in these files are text, with a notice where the page can tell. Real workbooks are read as before.
- The page names mostly-number columns that were written as text in the `.xlsx`.
- Numbers change: full-precision columns, such as p-values written by Python (`2.5876020973895162e-23`), are numbers in `.xlsx`; one such cell made 1.2.1 write the whole column as text (200 of 200 cells in the test file, now 0). Whole numbers longer than 15 digits stay text.
- Numbers change: whole-number `.xlsx` cells whose format builds an identifier keep the form shown: `"MRN-"0000` gives `MRN-0042` (1.2.0: 42) and `000-00-0000` gives `123-45-6789` (1.2.0: 123456789). So does a letter code joined to the number: `"S"0` gives `S7`, and a time-point column shown as `"D"0` gives `D7` and is text. They are masked by labels, so a repeated ID keeps one label. This is decided for the whole column: if any cell has such a format and every other number is whole, all its numbers are written as text, those without the format as plain digits; if one has a fraction, all are stored numbers, unless some are zero-padded as in `00000`, whose leading zeros are always kept. Currency, unit, percent and thousands formats give the stored number, also `"US$"0`, `"CHF"0`, `"kr"0`, `00" mg"`, `00"mg"` and `0\ 000`. Limits: only common currency codes are recognised (`"THB"0` is read as a letter code); an ID code that is also a currency code (`"CAD"0`) gives the plain number, unless it is zero-padded (`"CAD"0000` gives `CAD0042`); a zero-padded number with a capital-letter suffix joined to it (`000"CFU"`, `0000"A"`) is kept as shown, but one with a suffix after a space or in lower case (`0000" A"`, `0000"a"`) counts as having a unit and gives the number.
- Columns such as `100,500` are no longer called decimal commas; the notice says they may be thousands separators.
- A date column with times of day says, on loading, with the result and in the run report, that masking writes only the shifted date. The dates written are unchanged.
- Re-anonymize with only label or date columns selected says there is nothing to mask again and counts no pass.

## [1.2.1] — 2026-12-24

Fixes to faults in 1.2.0, found on review before it was released.

- Numbers change: in `.xlsx` downloads, text becomes numbers for a whole column or not at all. (This version applied it to text cells from `.xlsx` files too, and to IDs such as `1.10` and `1E1`; corrected in 1.2.2.) 1.2.0 wrote `7.0` and `0.50` as text beside numeric `7.1` and `0.51`, so a spreadsheet average skipped them (200 rows: 6.9694 instead of 6.9575 for one column, 1.05564 instead of 1.05435 for another). Written decimals are kept by the cell format. A column that also holds other text (such as `<0.5`, `Infinity`, a leading zero or a 16-digit ID) is written entirely as text; blanks and missing-value words do not count.
- Numbers change: `NaN` and `Infinity` stay as written in `.xlsx` (1.2.0 turned them into `#VALUE!` and `#DIV/0!`).
- Numbers change: CSV, TSV, TXT, clipboard and mapping output no longer put an apostrophe before negative decimal-comma numbers, negative percentages or a lone `+` (`'-0,100` is now `-0,100`).
- The warnings no longer say to set Auto decimals when Auto is already set, or suggest Replace or Vault as a cure for unchanged small whole numbers. The masking defaults are unchanged.

## [1.2.0] — 2026-12-24

### Fixed: privacy and data integrity
- Numbers change: cells that do not fit a selected numeric or date column are now replaced by labels instead of being exported as written, and column types are judged from every row, not the first 200. Example: 30 text MRNs and 50 names in two numeric columns used to come out verbatim; all 80 are now labels. `NA`, `N/A`, `NaN`, `null`, `ND`, `.`, `-` are kept and counted. A column with more than 15% non-numbers is now wholly labelled even if its first 200 rows were numeric.
- Numbers change: negative numbers in CSV, TSV, TXT and clipboard output are no longer prefixed with an apostrophe (`'-0.79` is now `-0.79`). Real formulae, and cells starting with tab or CR, are still neutralised.
- Numbers change: `.xlsx` numeric cells are read and written as their stored value, not their display text (`0.123456789` formatted `0.00` used to export as `0.12`; twelve 13-digit IDs used to merge into `1.23457E+12`). Zero-padded formats such as `00000` stay text. `.tsv` files are now read as text, like CSV.
- Numbers change: blank and whitespace-only cells no longer count as 0 in Shuffle, Replace and Vault (a column of 50 to 59 with a third blank had a shuffled mean of 36.9 instead of 54.5).
- Numbers change: dates in unselected `.xlsx` columns no longer move with the computer's time zone (`2024-01-15` exported as `2024-01-14 18:00` in US Central).
- Numbers change: Shuffle now moves the original values, ignoring noise, decimals and sign (100 signed values summing to -10.0 came out summing to 15.6).
- Numbers change: decimal places default to Auto (Lite and Vault), following each column's own precision (7.4 stays at one decimal; only a value that would round to 0 keeps 3 significant figures). Molar values of 1e-6 to 2e-5 used to become 0. **Whole-number columns stay whole, so ±25% noise often leaves small integers unchanged** (1 and 2 stay 1 and 2; 1.1.0 wrote 0.77 and the like). The page warns when this happens. Set the slider to 2 for the old rounding.
- Numbers change: column types are judged over all rows, ignoring blanks and missing-value words, so some columns are typed differently than in 1.1.0. Only plain decimal notation counts as a number (not `0x1A`, `Infinity` or blanks).
- Numbers change: passphrase labels are 16 characters instead of about 6 (two different IDs could share one label). Files labelled with 1.1.0 and the same passphrase will not match 1.2.0 labels.
- Numbers change: ISO dates (`2024-01-02`) and slash dates whose day/month order is provable are now date-shifted in CSV, TXT and pasted data (they were labelled).
- Numbers change: a date shift is now 1 to 365 days either way, never 0 (about 1 row in 731 kept its real date).
- Numbers change: "values anonymized" counts only values that differ numerically from the original, and blanks are excluded.
- A passphrase typed after a first run is applied; Start over clears both phrases.
- Settings and mapping no longer carry over between sheets, files or column selections.
- `.xlsx` download with a long or unusual name; Latin-1 files; repeated headers in JSON; `__proto__` values; empty and header-only files.

### Added
- "Labels" per column (suggested for ID-like integer columns); "Keep dates together by" a subject column.
- Result notes: not-masked columns, labelled and missing cells, unchanged and rounded-to-zero warnings. The run report records version, settings and per-column counts.
- "Different file" button; notices for ambiguous dates, YYYYMMDD and decimal commas.

### Changed
- Enter on a button or card no longer runs the masking; phone layout fits 390 px; no false "HTTP" warning from a double-clicked file.
- Vault hashes in batches: 50,000 rows by 10 columns went from 7.0 s to 2.0 s, with the same values for the same phrase. Because every cell is now checked and counted, Lite went from about 0.2 s to 0.4 s, Strong from 0.26 s to 0.34 s and loading from 0.44 s to 0.63 s.
- Landing page and blog use system fonts with a CSP (no Google Fonts); README claims corrected.

## [1.1.0] — 2026-09-14

Fixes for the 2026-09 security/correctness audit (`AUDIT-2026-09.md`). Full
disposition of every finding (DM-1 … DM-16) is in that file; summary below.

### Fixed

- **P0 — Mixed-type columns are now actually masked.** Selecting a `mixed`
  column (e.g. an MRN or sex column that's mostly-but-not-all numeric) applies
  text-label substitution instead of silently passing the column through
  unchanged. The run report now flags any selected column whose values come
  out identical to the original, so a masking gap surfaces as a warning
  instead of a quiet "success" (DM-1).
- **P0 — Real RFC 4180 CSV/TSV parsing for `.txt` upload and clipboard
  paste.** `parseDelimitedText` now routes through SheetJS's own CSV engine
  instead of a hand-rolled `split(sep)`, so quoted fields, embedded
  delimiters/newlines inside quotes, doubled-quote escaping, and a UTF-8 BOM
  are all handled correctly. Delimiter sniffing now covers semicolon
  (European CSV) in addition to comma/tab (DM-2).
- Spreadsheet/CSV cells are read as literal display text (leading zeros and
  `=`-prefixed text survive; no formula evaluation) instead of being coerced
  by SheetJS's default numeric parsing (DM-3).
- Date cells are detected as their own column type and shifted by a
  consistent per-row day offset (preserving intra-row intervals), output
  as an ISO date — never as a raw epoch-millisecond number (DM-4).
- Replaced `Math.min(...vals)`/`Math.max(...vals)` spread calls (which throw
  `RangeError` on large columns) with a single-pass `minMax()` helper (DM-5).
- "Re-anonymize" no longer rebuilds the original→label text mapping from
  already-masked placeholder rows — the existing mapping is preserved as-is
  across additional passes (DM-6).
- Vendored SheetJS upgraded from 0.18.5 to **0.20.3**, closing CVE-2023-30533
  (prototype pollution) and CVE-2024-22363 (ReDoS). SHA-256 of the vendored
  file is recorded in `vendor/README.md` (DM-7).

### Changed

- Removed the Google Fonts `<link>` (the tool now uses system font stacks
  only) and added a `Content-Security-Policy` meta tag that blocks all
  network requests from the page (DM-8).
- README rewritten: honest framing as a manual column-masking tool (not an
  identifier-detection or compliance product), explicit non-goals section,
  quasi-identifier re-identification caveat, corrected setup instructions
  that account for the vendored SheetJS file (DM-9).
- Text-label assignment order is now randomized (Fisher–Yates) instead of
  first-appearance order, so labels no longer leak the source row ordering.
  An optional passphrase produces stable labels across separate files/runs
  for longitudinal workflows (salted for convenience only — not a security
  mechanism). The mapping-export UI now warns that the file is a
  re-identification key that must be stored separately (DM-10).
- TSV/TXT export now neutralizes embedded newlines (previously only tabs
  were replaced, corrupting row counts) (DM-11).
- README/UI copy for Vault mode now states plainly that its output is
  synthetic noise matching per-column statistics, not de-identified data —
  correlations between columns and within-row relationships are not
  preserved (DM-12).
- Switching sheets now clears the stale column selection *and* re-disables
  the "Choose protection" button, instead of leaving it enabled with an
  empty selection (DM-13).

### Added

- `tests/` — a Node test-runner suite (`npm test`) that extracts the page's
  inline script into a sandboxed `vm` context and exercises the real shipped
  logic for DM-1 and DM-2.
- `vendor/README.md` — provenance, source URL, and SHA-256 of the vendored
  SheetJS build, with instructions for verifying it.
- Lite mode's "Shuffle" now uses a proper Fisher–Yates shuffle instead of a
  biased `sort(() => Math.random() - 0.5)` comparator (DM-14).
- CSV/TSV/TXT export and clipboard copy now prefix formula-leading characters
  (`=`, `+`, `-`, `@`) with `'` to prevent CSV-injection when the file is
  opened in a spreadsheet application (DM-15).
- `aria-label`s on every interactive control; "Start Over" now clears the
  previous dataset out of the preview/result table DOM instead of only
  resetting in-memory state (DM-16).

## [1.0.1] — prior to this audit

- Vendored SheetJS locally (`vendor/xlsx.full.min.js`) so the tool works
  fully offline, instead of loading it from a CDN.

## [1.0.0] — initial release

- Initial release: Lite/Strong/Vault numeric masking, text label
  substitution, per-column mode overrides, downloadable run report, DOM-XSS
  fix for file-controlled `innerHTML` sinks.
