import * as XLSX from "xlsx";
import { buildParsedTable, normalizeHeaders, assertTableSize, MAX_ACCEPTED_SIZE_BYTES, CsvValidationError, type ParsedCsv } from "./csv";

export function assertIsXlsxFile(file: File): void {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".xls")) {
    throw new CsvValidationError(
      `"${file.name}" doesn't look like an Excel file. Please upload a .xlsx or .xls file.`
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

export async function parseXlsxFile(file: File): Promise<ParsedCsv> {
  assertIsXlsxFile(file);

  let workbook: XLSX.WorkBook;
  try {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  } catch (err) {
    throw new CsvValidationError(
      `Failed to read "${file.name}": ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (workbook.SheetNames.length === 0) {
    throw new CsvValidationError(`"${file.name}" doesn't contain any sheets.`);
  }

  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  // Preserve stored numeric precision rather than formatted display text.
  if (sheet["!ref"]) {
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    assertTableSize(range.e.c-range.s.c+1, range.e.r-range.s.r+1);
  }
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: true,
    blankrows: false,
  });

  if (grid.length < 2) {
    throw new CsvValidationError(
      `Couldn't find any data in "${file.name}". Check that it has a header row and at least one data row.`
    );
  }

  const [headerRow, ...dataRows] = grid;
  const rawColumns = normalizeHeaders(headerRow);
  assertTableSize(rawColumns.length, dataRows.length);
  const cellText = (value: unknown) => value instanceof Date
    ? value.toISOString().replace(/T00:00:00\.000Z$/, "")
    : String(value ?? "");

  const rows: Record<string, string>[] = dataRows.map((row) =>
    Object.fromEntries(rawColumns.map((col, i) => [col, cellText(row[i])]))
  );

  const extraWarnings: string[] = [];
  if (workbook.SheetNames.length > 1) {
    extraWarnings.push(
      `This file has ${workbook.SheetNames.length} sheets — only "${sheetName}" (the first one) was loaded.`
    );
  }

  return buildParsedTable(file.name, rawColumns, rows, { extraWarnings });
}
