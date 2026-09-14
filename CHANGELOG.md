# Changelog

All notable changes to DataMask are documented in this file.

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
