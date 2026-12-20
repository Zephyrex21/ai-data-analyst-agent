import Papa from "papaparse";
import type { ParsedCsv } from "./csv";

/** SQL and Python consume the exact same parsed rows and columns as the preview. */
export function createEngineFile(data: ParsedCsv, original: File): File {
  const csv = Papa.unparse({
    fields: data.columns.map(col => col.name),
    data: data.rows.map(row => data.columns.map(col => row[col.name] ?? "")),
  }, { newline: "\n" });
  return new File([csv], original.name.replace(/\.[^.]+$/, "") + ".csv", {
    type: "text/csv;charset=utf-8", lastModified: original.lastModified,
  });
}
