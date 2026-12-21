import { useEffect, useState } from "react";
import type { ParsedCsv } from "../lib/csv";
import { type DatasetSummary, computeDatasetSummary, formatDatasetSummaryForWelcome } from "../lib/datasetSummary";
import { buildWelcomeSummary } from "../lib/metaAnswer";
import { runQuery } from "../lib/duckdb";

// Phase 29 fix: the original welcome message was structural-only (file name,
// row/column count) — genuinely thin. This computes the same real batched
// stats query the insights engine uses (Phase 26) and folds a couple of
// real highlights (numeric ranges, date span, top category, a strong
// correlation) into the message. Needs DuckDB to actually be ready, so this
// resolves a beat after upload rather than being available instantly the
// way the structural-only version was.
export function useWelcomeSummary(csv: ParsedCsv | null, isTableReady: boolean) {
  const [result, setResult] = useState<{
    source: ParsedCsv["columns"]; text: string; profile: DatasetSummary | null;
  } | null>(null);

  useEffect(() => {
    if (!csv || !isTableReady) return;
    let cancelled = false;
    // Bound pairwise correlations on wide files.
    const onlyColumns = csv.columns.filter(c => c.type !== "empty").slice(0, 32).map(c => c.name);
    void computeDatasetSummary(csv, runQuery, { onlyColumns }).catch(() => null).then(profile => {
      if (cancelled) return;
      const facts = profile ? formatDatasetSummaryForWelcome(profile) : null;
      setResult({ source: csv.columns, text: buildWelcomeSummary(csv, facts), profile });
    });
    return () => { cancelled = true; };
  }, [csv, isTableReady]);

  const current = isTableReady && result?.source === csv?.columns ? result : null;
  return { text: current?.text ?? null, profile: current?.profile ?? null,
    loading: Boolean(csv && isTableReady && !current) };
}
