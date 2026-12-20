import type { QueryResult } from "../lib/duckdb";
import { formatDisplayValue } from "../lib/formatValue";

export function BigNumberDisplay({ result }: { result: QueryResult }) {
  const label = result.columns[0];
  const value = result.rows[0]?.[label];
  return <div className="result-metric"><p>{label}</p><strong title={String(value ?? "Missing")}>{formatDisplayValue(value)}</strong></div>;
}
