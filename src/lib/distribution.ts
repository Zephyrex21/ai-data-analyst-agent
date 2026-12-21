import { chartNumber } from "./chartSelection";
import type { QueryResult } from "./duckdb";

export function numericFields(result: QueryResult) {
  return result.columns.filter(key => result.rows.some(r => chartNumber(r[key]) !== null)
    && result.rows.every(r => r[key] == null || chartNumber(r[key]) !== null));
}

export function histogram(result: QueryResult, field: string) {
  const values = result.rows.flatMap(row => {
    const n = chartNumber(row[field]);
    return n === null ? [] : [n];
  });
  const min = values.reduce((a,b) => Math.min(a,b),Infinity);
  const max = values.reduce((a,b) => Math.max(a,b),-Infinity);
  if (!values.length || !Number.isFinite(max - min)) return [];
  if (max === min) return [{ range:String(min), count:values.length }];
  const n = Math.min(20, Math.ceil(Math.sqrt(values.length)));
  const width = (max-min)/n;
  if (!width) return [];
  const format = (v:number) => String(Number(v.toPrecision(8)));
  const bins = Array.from({length:n},(_,i) => ({
    range:`[${format(min+i*width)}, ${format(i===n-1 ? max : min+(i+1)*width)}${i===n-1 ? "]" : ")"}`, count:0,
  }));
  for (const value of values) bins[Math.min(n-1,Math.floor((value-min)/width))].count++;
  return bins;
}
