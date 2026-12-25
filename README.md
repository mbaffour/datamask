# DataMask

**A manual, column-level data masking tool for researchers, scientists, and technical users.**

DataMask lets you obfuscate values in a spreadsheet or CSV entirely in your browser — before uploading them to AI tools, cloud scripts, or external collaborators. Nothing is uploaded anywhere; all processing happens locally in the page.

---

## What this tool does — and does not do

DataMask masks **columns you explicitly select**, using the method you choose (noise, shuffling, synthetic values, label substitution, or a per-row date shift). That's it.

**It does NOT:**
- Automatically detect which columns contain identifiers or PII — you have to know your own data and select the right columns
- Provide k-anonymity, l-diversity, or any other formal statistical disclosure-control guarantee
- Protect against re-identification via **quasi-identifiers** — columns that aren't identifying on their own but become identifying in combination. A table with `site + age + sex + visit_date`, for example, can uniquely re-identify a specific person even after every directly-identifying column (name, MRN, email) has been removed or masked. DataMask has no way to know that your `site` and `age` and `sex` columns, taken together, are effectively an identifier — that judgment call is yours, and it usually means masking or generalizing more columns than the "obviously sensitive" ones.
- Constitute HIPAA Safe Harbor de-identification, GDPR anonymization, or compliance with any other regulatory framework, on its own. It's a data-masking utility, not a compliance product — treat its output as *reduced-risk*, not as *legally de-identified*, until someone with the relevant expertise has reviewed your specific dataset and use case.

If you need a formal disclosure-control guarantee, use a purpose-built statistical disclosure control tool (e.g. one implementing k-anonymity/differential privacy) or consult your institution's data governance / privacy office.

---

## Features

### Column types and how each is masked

| Type | Detected when | Masking |
|------|---------------|---------|
| **Numeric** | mostly parses as a number | Lite / Strong / Vault (see below) |
| **Date** | spreadsheet date cells, `YYYY-MM-DD` text, or slash dates whose day/month order is provable | A shift of 1 to 365 days, one per row (or per subject, see below); output is an ISO date |
| **Text** | mostly non-numeric strings | Replaced with a `SAMPLE_xxx` label |
| **Mixed** | a blend of numeric and non-numeric values (e.g. an MRN column, or a sex column coded `M`/`F`/`1`) | Also replaced with a `SAMPLE_xxx` label — mixed columns are **not** silently skipped |

### Three tiers for numeric columns

| Mode | Method | Reversibility |
|------|--------|--------------|
| **Lite** | Random noise, shuffle, replace, or scale & shift | Reversible with effort |
| **Strong** | Normalize → sigmoid distortion → cross-column mixing | Hard to reverse without a reference — but monotonic, so rank order is preserved (re-identifiable by rank) |
| **Vault** | SHA-256 per-cell seeding → PRNG synthetic values matching the column's own mean/spread | **Synthetic noise, not de-identified data.** Cryptographically irreversible, but it does not preserve correlations between columns or relationships within a row — don't run analyses that depend on those relationships holding |

### Text label substitution
Selected text/mixed columns (sample names, strain IDs, sex/group codes, metadata) are replaced with `SAMPLE_xxx` labels. Label assignment order is randomised, so the labels don't leak the original row ordering of your source file. Optionally, supply a passphrase to get *stable* labels instead — the same original value always gets the same label across separate files/runs, useful for longitudinal work. (The passphrase salts a hash for convenience only — it is not a security mechanism, so don't reuse a real password.)

### The mapping file is a re-identification key
If you export the original→label mapping (CSV or JSON), that file is a **complete key back to the real values**. DataMask warns you about this before download, but the responsibility for handling it safely is yours:
- Store it separately from the anonymized dataset — different folder, different transfer, different recipient list
- Treat it with at least the same sensitivity as the original data
- Don't attach it to the same email or shared drive as the masked file

### Export formats
Download masked data as `.xlsx`, `.csv`, `.tsv`, `.txt`, or `.json` — with a custom filename prompt before every download. CSV/TSV/TXT export neutralizes formula-leading characters (`=`, `+`, `-`, `@`) to avoid CSV-injection when the file is opened in Excel, and correctly escapes embedded delimiters/newlines.

In `.xlsx`, cells that were text in a real `.xlsx`/`.xls` workbook stay text. A plain-text or HTML table that only carries an `.xls` or `.xlsx` name is read like CSV. A column from CSV, such a file or pasted data becomes numbers only if no entry loses anything; otherwise the whole column is written as text and named on screen (for example sample IDs `1.1` and `1.10`, clones `1E1`, or a column holding `<0.5`).

### Per-column mode overrides
By default every selected column uses the global mode. Optionally, assign a different tier to individual numeric columns — e.g. keep identifiers in **Vault** while lightly perturbing measurements in **Lite** — from the collapsible "Per-column mode overrides" panel. (Date columns always use the date-shift engine regardless of this setting.)

### Downloadable run report
After each run you can download an audit log (JSON or plain text) with the version, the settings used (never the passphrase or Vault phrase), the unmasked columns, and per column how many values changed, stayed the same, were blank, were kept as missing-value words, were labelled, or were rounded to zero. The page warns when selected values come out unchanged. Random runs cannot be reproduced from the log. It contains **no original values**.

### Additional capabilities
- Drag-and-drop or click-to-browse file upload (`.xlsx`, `.xls`, `.csv`, `.tsv`, `.txt`)
- Paste raw CSV/TSV/semicolon-CSV directly from clipboard, with correct handling of quoted fields, embedded delimiters, and embedded newlines
- Copy masked output to clipboard as CSV
- Re-anonymize output for additional rounds of obfuscation (does not touch the existing text-label mapping)
- Vault mode progress bar for large datasets
- Multi-sheet Excel support
- Keyboard shortcuts (`Enter` to advance, `Escape` to go back)

### Privacy-first architecture
- 100% local — all processing happens in your browser
- No backend, no server, no telemetry, no fonts or scripts loaded from a CDN
- A `Content-Security-Policy` meta tag blocks the page from making any network request at all
- No data retained between sessions
- Vault mode needs a secure context (the file opened directly, HTTPS or localhost)

---

## Usage

DataMask is two files: `data_anonymizer.html` and `vendor/xlsx.full.min.js` (a vendored copy of [SheetJS](https://sheetjs.com), used for spreadsheet/CSV parsing — see [`vendor/README.md`](vendor/README.md)). Both are required; the page will fail to load workbooks without the vendored script sitting next to it at `vendor/xlsx.full.min.js`.

**Option 1 — Clone and open:**
```bash
git clone https://github.com/mbaffour/datamask.git
cd datamask
open data_anonymizer.html   # macOS
start data_anonymizer.html  # Windows
```

**Option 2 — Download both files, keeping the folder structure:**
Download `data_anonymizer.html` *and* the `vendor/` folder (with `xlsx.full.min.js` inside it) into the same directory, then open `data_anonymizer.html`.

**Option 3 — Serve locally:**
```bash
# Python 3, from the repo root
python -m http.server 8080
# Then open: http://localhost:8080/data_anonymizer.html
```

---

## Workflow

1. **Upload** — drag & drop a file or paste CSV/TSV from clipboard
2. **Select columns** — check which columns to mask (numeric, date, text, or mixed)
3. **Choose protection mode** — Lite, Strong, or Vault (date columns are handled automatically)
4. **Download** — export in your preferred format; optionally download the label mapping (store it separately — see above)

---

## Masking Modes in Detail

### Lite
Applies one of four simple transformations per selected numeric column:
- **Random Noise** — adds a ±% delta to each value
- **Shuffle** — randomly reorders values within the column (Fisher-Yates, unbiased)
- **Random Replace** — replaces each value with a random value in the column's min/max range
- **Scale & Shift** — a random factor and offset drawn separately for every cell (so it is noise, not a linear rescaling)

Controls: noise intensity, decimal places, sign preservation (none of them apply to Shuffle, which moves the original values).

Decimal places default to **Auto**: each column keeps its own precision (whole numbers stay whole).

### Strong
Four-step pipeline per numeric column:
1. Normalize to [0, 1]
2. Apply a random sigmoid distortion (`1 / (1 + e^(-k*(v-x0)))`) with random `k` and `x0`
3. Cross-mix with adjacent selected columns at a configurable blend ratio
4. Rescale to a randomized fake output range

All distortion parameters are generated fresh each run and immediately discarded, so recovering the exact original values from the output alone is hard without a reference dataset.

**Important limitation:** the sigmoid is a monotonic transform, so Strong mode largely **preserves the rank order of values within a column**. That means the output remains re-identifiable by rank, or by correlating it against a known reference dataset — it is *not* a substitute for true non-invertible anonymization.

### Vault
For each numeric cell:
1. Compute `SHA-256(userSeed + ":" + colIndex + ":" + rowIndex)`
2. Seed a mulberry32 PRNG with the first 32 bits of the hash
3. Generate a synthetic value: either from a normal distribution matching the column's mean/std (shape-preserving), or uniform within the column range

No key is ever stored, and the originals cannot be recovered from the output. But **this is synthetic noise, not de-identified data** — each column is generated independently, so correlations between columns and relationships within a row (e.g. "this subject's two measurements always move together") are not preserved. Don't run analyses that depend on those relationships surviving.

### Date
Every date column in a row gets the same shift, so intervals within a row (diagnosis to follow-up) are preserved. Rows are independent by default: **if one subject has several rows, the time between those rows is lost** unless you choose the subject column under *Keep dates together by*. Output is an ISO date (`YYYY-MM-DD`): a time of day is not kept, and the page says so when a column has one.

## Cells that do not fit their column

In a selected numeric or date column, any entry that is not a number or date (including `<0.5`) is replaced by a label. `NA`, `N/A`, `NaN`, `null`, `ND`, `.` and `-` are treated as missing values and kept. Both are counted on screen and in the log.

---

## Browser Compatibility

Requires a modern browser (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+).

Vault mode requires `crypto.subtle`, which is available on:
- the file opened directly (`file://`)
- `https://` origins
- `http://localhost` (local development)

---

## License

MIT — see [LICENSE](LICENSE).

---

## Roadmap ideas

- Configurable label prefix (SAMPLE_, ID_, STRAIN_, …)
- Save and reload anonymization configurations
- Undo/redo history
- Batch file processing
- Reproducible anonymization via exportable seed files

---

*Built with passion for science and discovery.*
