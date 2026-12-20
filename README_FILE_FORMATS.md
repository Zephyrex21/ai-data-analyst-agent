# Supported file formats

The upload component accepts CSV, XLSX, XLS and JSON files up to 25 MB.

- **CSV:** header row and at least one data row. Parsing detects common delimiters and reports row-shape or encoding issues.
- **Excel:** first worksheet only. The parser uses displayed cell values and reports when other sheets are present.
- **JSON:** a top-level array of flat objects. Inconsistent keys become empty cells; nested values are preserved as JSON text with a warning.

Every parser produces the common `ParsedCsv` structure: original filename, columns with inferred types, rows and warnings. The workspace builds a normalized CSV in memory from those exact rows and passes that input to both DuckDB and the Python worker, so the table preview and execution use the same normalized data. The original filename remains visible in the UI.

SheetJS is loaded on demand, only for Excel uploads. Large expanded tables may still be expensive to process on low-memory devices. Formatted numbers and dates are subject to engine type inference.

Run `npm test` for parser and normalized-input regression tests.
