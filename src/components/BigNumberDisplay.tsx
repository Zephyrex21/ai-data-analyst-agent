import type { QueryResult } from "../lib/duckdb";
import { formatDisplayValue } from "../lib/formatValue";

export function BigNumberDisplay({ result, displayLabel }: { result: QueryResult; displayLabel?:string }) {
  const label = result.columns[0];
  const value = result.rows[0]?.[label];
  return <div className="result-metric"><p>{displayLabel??label}</p><strong title={String(value ?? "Missing")}>{formatDisplayValue(value)}</strong></div>;
}
