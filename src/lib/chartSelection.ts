import type { QueryResult } from "./duckdb";

export type ChartType = "bar" | "line" | "pie";

export interface ChartSpec {
  type: ChartType;
  labelKey: string;
  valueKey: string;
  /** Marks forecast rows for a separate dashed line in time-series results. */
  forecastStatusKey?: string;
}

const DATE_LIKE_REGEX = /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?$/;
const PIE_MAX_CATEGORIES = 6;
export const PIE_COLORS = {
  light: ["#5353c7", "#23867f", "#b98435", "#9764a9", "#c95b70", "#4b85ba"],
  dark: ["#9296f0", "#8ec6a8", "#e8bc7e", "#c199d1", "#e6a099", "#7cc3dd"],
};

/** Keep missing, blank and invalid measurements distinct from a real zero. */
export function chartNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function canUsePie(result: QueryResult, spec: ChartSpec): boolean {
  if (result.rows.length < 2 || result.rows.length > PIE_MAX_CATEGORIES) return false;
  const labels = new Set(result.rows.map(r => String(r[spec.labelKey] ?? "Missing")));
  const values = result.rows.map(r => chartNumber(r[spec.valueKey]));
  return labels.size === result.rows.length && values.every(v => v !== null && v >= 0) && values.some(v => v !== null && v > 0) && Number.isFinite(values.reduce<number>((sum, v) => sum + (v ?? 0), 0));
}

export function isSingleScalar(result: QueryResult): boolean {
  return result.rows.length === 1 && result.columns.length === 1;
}

/** Chart only an unambiguous label + numeric measurement. Never guess wider schemas. */
export function chooseChartType(result: QueryResult): ChartSpec | null {
  if (!result.rows.length || result.columns.length !== 2) return null;
  const [a, b] = result.columns;
  const isNumeric = (key: string) => result.rows.some(r => chartNumber(r[key]) !== null) &&
    result.rows.every(r => r[key] == null || chartNumber(r[key]) !== null);
  const aNumeric = isNumeric(a), bNumeric = isNumeric(b);
  if (aNumeric === bNumeric) return null;
  const spec: ChartSpec = { type: "bar", labelKey: aNumeric ? b : a, valueKey: aNumeric ? a : b };
  const dates = result.rows.every(r => typeof r[spec.labelKey] === "string" && DATE_LIKE_REGEX.test(String(r[spec.labelKey])));
  if (dates) return { ...spec, type: "line" };
  if (canUsePie(result, spec)) return { ...spec, type: "pie" };
  return spec;
}
