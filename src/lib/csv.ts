import Papa from "papaparse";

export type ColumnType = "number" | "string" | "boolean" | "date" | "empty";

export interface ParsedColumn {
  name: string;
  type: ColumnType;
}

export interface ParsedCsv {
  fileName: string;
  columns: ParsedColumn[];
  /** All rows, as raw string values keyed by column name. */
  rows: Record<string, string>[];
  totalRows: number;
  /** Non-fatal issues worth surfacing to the user (bad rows, empty columns, etc). */
  warnings: string[];
}

export const MAX_ACCEPTED_SIZE_BYTES = 25 * 1024 * 1024; // 25MB — generous for a client-side demo
const TYPE_SAMPLE_SIZE = 100;

// If a file isn't actually UTF-8 (e.g. saved as Windows-1252/Latin-1 from
// Excel), the browser's decoder swaps undecodable bytes for U+FFFD. That's
// not a crash — parsing still "succeeds" — but the data is silently
// corrupted unless we say something. Sample a bounded number of rows rather
// than scanning everything, so this stays cheap even near the size cap.
const ENCODING_SAMPLE_ROWS = 200;
const REPLACEMENT_CHAR = "\uFFFD";

const BOOLEAN_VALUES = new Set([
  "true",
  "false",
  "yes",
  "no",
  "y",
  "n",
]);

// Matches common unambiguous date shapes: 2024-01-30, 2024/01/30, 01-30-2024, etc.
// Deliberately conservative so we don't misclassify plain numbers or free text as dates.
const DATE_REGEX =
  /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$|^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/;

export class CsvValidationError extends Error {}

export function assertIsCsvFile(file: File): void {
  const nameLooksLikeCsv = file.name.toLowerCase().endsWith(".csv");
  if (!nameLooksLikeCsv) {
    throw new CsvValidationError(
      `"${file.name}" doesn't look like a CSV file. Please upload a .csv file.`
    );
  }
  if (file.size === 0) {
    throw new CsvValidationError(`"${file.name}" is empty.`);
  }
  if (file.size > MAX_ACCEPTED_SIZE_BYTES) {
    throw new CsvValidationError(
      `"${file.name}" is larger than 25MB. Try a smaller file for this demo.`
    );
  }
}

export function inferColumnType(values: string[]): ColumnType {
  // Do not allocate a full filtered column for a bounded type-inference sample.
  const sample: string[] = [];
  for (const v of values) {
    if (v !== undefined && v !== null && v !== "") sample.push(v);
    if (sample.length === TYPE_SAMPLE_SIZE) break;
  }
  if (!sample.length) return "empty";

  if (sample.every((v) => v.trim().length > 0 && Number.isFinite(Number(v)) && !/^[-+]?0\d+$/.test(v.trim()))) {
    return "number";
  }
  if (sample.every((v) => BOOLEAN_VALUES.has(v.trim().toLowerCase()))) {
    return "boolean";
  }
  if (sample.every((v) => DATE_REGEX.test(v.trim()))) {
    return "date";
  }
  return "string";
}

function detectEncodingIssue(rows: Record<string, string>[]): boolean {
  const sample = rows.slice(0, ENCODING_SAMPLE_ROWS);
  return sample.some((row) =>
    Object.values(row).some((v) => typeof v === "string" && v.includes(REPLACEMENT_CHAR))
  );
}

/**
 * Shared by every format's parser (csv/xlsx/json): given a column-name list
 * and normalized string rows, infers types and builds the warnings list the
 * same way regardless of where the rows came from. Each format-specific
 * parser is responsible for its OWN fatal validation (empty file, wrong
 * shape, etc.) before calling this — this only ever produces a valid
 * result, never throws.
 */
export function buildParsedTable(
  fileName: string,
  rawColumns: string[],
  rows: Record<string, string>[],
  options: { checkEncoding?: boolean; extraWarnings?: string[] } = {}
): ParsedCsv {
  const warnings: string[] = [...(options.extraWarnings ?? [])];

  const columns: ParsedColumn[] = rawColumns.map((name) => ({
    name,
    type: inferColumnType(rows.map((row) => row[name])),
  }));

  const emptyColumns = columns.filter((c) => c.type === "empty");
  if (emptyColumns.length > 0) {
    warnings.push(
      `${emptyColumns.length} column(s) appear to be entirely empty: ${emptyColumns
        .map((c) => c.name)
        .join(", ")}.`
    );
  }

  if (options.checkEncoding && detectEncodingIssue(rows)) {
    warnings.push(
      "Some characters couldn't be read correctly and were replaced with \uFFFD — " +
        "this file may not be UTF-8 encoded. Try re-saving it as UTF-8 if the data looks garbled."
    );
  }

  return { fileName, columns, rows, totalRows: rows.length, warnings };
}

/** Bounded rectangular grid; avoids sparse JSON/Excel memory amplification. */
export function assertTableSize(columns: number, rows: number): void {
  if (!columns || columns > 512 || columns * rows > 2_000_000) {
    throw new CsvValidationError("Tables must have 1–512 columns and at most 2 million cells.");
  }
}
export function normalizeHeaders(values: unknown[]): string[] {
  const used = new Set<string>();
  return values.map((v,i) => {
    const base = String(v ?? "").trim() || `column_${i+1}`;
    if (base.length > 200) throw new CsvValidationError("Column names must be at most 200 characters.");
    let name = base, j = 2;
    while (used.has(name.toLowerCase())) name = `${base}_${j++}`;
    used.add(name.toLowerCase());
    return name;
  });
}

export function parseCsvFile(file: File): Promise<ParsedCsv> {
  return new Promise((resolve, reject) => {
    try {
      assertIsCsvFile(file);
    } catch (err) {
      reject(err);
      return;
    }

    Papa.parse<string[]>(file, {
      header: false,
      skipEmptyLines: "greedy",
      complete: (result) => {
        try {
        const [header, ...dataRows] = result.data;
        const rawColumns = normalizeHeaders(header ?? []);
        assertTableSize(rawColumns.length, dataRows.length);

        if (rawColumns.length === 0 || dataRows.length === 0) {
          reject(
            new CsvValidationError(
              `Couldn't find any data in "${file.name}". Check that it has a header row and at least one data row.`
            )
          );
          return;
        }

        // Papa reports row-level issues (mismatched field counts, delimiter guesses, etc)
        // without necessarily failing the whole parse — surface them, don't block on them.
        const extraWarnings: string[] = [];
        const malformed = dataRows.filter(row => row.length !== rawColumns.length).length;
        if (result.errors.length > 0 || malformed) {
          const distinctReasons = new Set(result.errors.map((e) => e.code));
          extraWarnings.push(
            `${Math.max(result.errors.length, malformed)} row(s) had formatting issues (${Array.from(
              distinctReasons
            ).join(", ")}) and may be incomplete.`
          );
        }

        resolve(
          buildParsedTable(file.name, rawColumns, dataRows.map(row => Object.fromEntries(rawColumns.map((col,i) => [col,row[i] ?? ""]))), {
            checkEncoding: true,
            extraWarnings,
          })
        );
        } catch (err) { reject(err); }
      },
      error: (err: Error) => {
        reject(new CsvValidationError(`Failed to parse "${file.name}": ${err.message}`));
      },
    });
  });
}
