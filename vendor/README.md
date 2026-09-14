# vendor/

Third-party code bundled with DataMask so the tool works fully offline
(no CDN fetches at runtime — see `data_anonymizer.html`'s privacy claims).

## xlsx.full.min.js — SheetJS Community Edition

- **Version:** 0.20.3
- **Source:** https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz (`package/dist/xlsx.full.min.js`)
- **SHA-256:** `cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41`
- **License:** Apache License 2.0 (https://docs.sheetjs.com/docs/miscellany/license)
- **Fetched:** 2026-09-12

Used for parsing `.xlsx`/`.xls`/`.csv` uploads and pasted CSV/TSV text
(via `XLSX.read(..., {type:'string'})`), and for writing `.xlsx` exports.

### Why this version

Prior to this update the vendored build was 0.18.5, which predates fixes for:

- **CVE-2023-30533** (prototype pollution) — fixed in 0.19.3
- **CVE-2024-22363** (ReDoS via a crafted file) — fixed in 0.20.2

0.20.3 was the latest release on the official SheetJS CDN at the time of
this audit and includes both fixes.

### Verifying the hash

```
shasum -a 256 vendor/xlsx.full.min.js
```

should print the SHA-256 above. If it doesn't, do not trust the file —
re-fetch it from `https://cdn.sheetjs.com/xlsx-<version>/xlsx-<version>.tgz`
and update this file with the new version/hash.
