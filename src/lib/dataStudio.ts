import { MAX_ACCEPTED_SIZE_BYTES, type ParsedCsv } from "./csv";
import { createEngineFile } from "./engineFile";
import { chartNumber } from "./chartSelection";
import type { QueryResult } from "./duckdb";

const missing = (v: string | undefined) => !v?.trim();
const rowKey = (row: Record<string,string>, names: string[]) => JSON.stringify(names.map(name => row[name] ?? ""));

export function inspectQuality(data: ParsedCsv) {
  const names = data.columns.map(c => c.name);
  const fields = names.map(name => ({ name, missing: 0, whitespace: 0, invalidNumeric: 0 }));
  const seen = new Set<string>();
  let duplicates = 0;
  let incomplete = 0;
  for (const row of data.rows) {
    const key = rowKey(row, names);
    if (seen.has(key)) duplicates++;
    else seen.add(key);
    let blank = false;
    fields.forEach((field,i) => {
      const v = row[field.name] ?? "";
      if (missing(v)) { field.missing++; blank = true; }
      if (v !== v.trim()) field.whitespace++;
      if (data.columns[i].type === "number" && !missing(v) && chartNumber(v) === null) field.invalidNumeric++;
    });
    if (blank) incomplete++;
  }
  return { duplicates, incomplete, fields };
}

export type CleaningOptions = { trim: boolean; deduplicate: boolean; dropMissing: string | null };

export function planCleaning(data: ParsedCsv, options: CleaningOptions) {
  const names = data.columns.map(c => c.name);
  if (options.dropMissing !== null && !names.includes(options.dropMissing)) throw new Error("Select an existing column.");
  const seen = new Set<string>();
  let trimmedCells = 0, removedMissing = 0, removedDuplicates = 0, removedBlankRows = 0;
  const rows: ParsedCsv["rows"] = [];
  for (const original of data.rows) {
    const row = options.trim ? Object.fromEntries(names.map(name => {
      const value = original[name] ?? "";
      const trimmed = value.trim();
      if (trimmed !== value) trimmedCells++;
      return [name,trimmed];
    })) : original;
    if (options.dropMissing !== null && missing(row[options.dropMissing])) { removedMissing++; continue; }
    // CSV ingestion skips fully blank records. Reflect this in the preview.
    if (names.every(name => missing(row[name]))) { removedBlankRows++; continue; }
    if (options.deduplicate) {
      const key = rowKey(row,names);
      if (seen.has(key)) { removedDuplicates++; continue; }
      seen.add(key);
    }
    rows.push(row);
  }
  return { rows, trimmedCells, removedMissing, removedDuplicates, removedBlankRows, toFile() {
    if (!rows.length) throw new Error("Cleaning would remove all rows. Change your options.");
    const file = createEngineFile({...data,rows,totalRows:rows.length},new File([],data.fileName.replace(/\.[^.]+$/,"")+"-cleaned.csv"));
    if (file.size > MAX_ACCEPTED_SIZE_BYTES) throw new Error("Cleaned file exceeds the 25 MB limit.");
    return file;
  }};
}

export const aggregations = ["count","sum","mean","min","max"] as const;
export type Aggregation = typeof aggregations[number];

export function summarizeGroups(data: ParsedCsv, by: string, operation: Aggregation, metric: string): {result: QueryResult; skipped: number} {
  if (!data.columns.some(c => c.name === by) || (operation !== "count" && !data.columns.some(c => c.name === metric))) throw new Error("Choose valid columns.");
  const groups = new Map<string|null,{count:number; sum:number; min:number; max:number}>();
  let skipped = 0;
  for (const row of data.rows) {
    const key = missing(row[by]) ? null : row[by];
    if (!groups.has(key)) {
      if (groups.size >= 200) throw new Error("This column has more than 200 groups. Choose a lower-cardinality column.");
      groups.set(key,{count:0,sum:0,min:Infinity,max:-Infinity});
    }
    const stats = groups.get(key)!;
    const value = operation === "count" ? 1 : chartNumber(row[metric]);
    if (value === null) { skipped++; continue; }
    stats.count++;
    stats.sum += value;
    stats.min = Math.min(stats.min,value);
    stats.max = Math.max(stats.max,value);
  }
  const name = operation === "count" ? "Row count" : operation === "mean" ? "Mean" : operation === "sum" ? "Sum" : operation === "min" ? "Minimum" : "Maximum";
  const rows: QueryResult["rows"] = [...groups].map(([key,s]) => {
    const value = operation === "count" ? s.count : !s.count ? null : operation === "sum" ? s.sum : operation === "mean" ? s.sum/s.count : operation === "min" ? s.min : s.max;
    if (value !== null && !Number.isFinite(value)) throw new Error("Numeric overflow in this summary.");
    // A quoted label distinguishes literal text such as "(blank)" from a missing group.
    return { Group: key === null ? "(blank)" : key === "(blank)" || key.startsWith('"') ? JSON.stringify(key) : key, [name]: value };
  });
  rows.sort((a,b) => Number(b[name] ?? -Infinity) - Number(a[name] ?? -Infinity));
  return { result:{ columns:["Group",name], rows }, skipped };
}
