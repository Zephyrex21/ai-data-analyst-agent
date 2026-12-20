import { lazy, Suspense, useMemo, useRef, useState } from "react";
import type { AskStage, ConversationTurn } from "../hooks/useAskQuestion";
import type { Engine } from "../lib/llm";
import { PROVIDER_OPTIONS } from "../lib/providers";
import { chooseChartType, isSingleScalar, type ChartSpec } from "../lib/chartSelection";
import { downloadSvgAsPng } from "../lib/downloadChartPng";
import { BigNumberDisplay } from "./BigNumberDisplay";
import { ResultTable } from "./ResultTable";
import { WorkspaceIcon } from "./WorkspaceIcon";

// Recharts is a sizeable dependency only needed once a chart-worthy result
// actually appears — most single-answer/table-only questions never need it,
// so it shouldn't be part of the initial page bundle everyone downloads.
const ResultChart = lazy(() =>
  import("./ResultChart").then((m) => ({ default: m.ResultChart }))
);

interface AnswerCardProps {
  turn: ConversationTurn;
  number: number;
  devMode?: boolean;
  disableActions: boolean;
  onRegenerate: (turnId: number) => void;
}

const STAGE_LABELS: Record<AskStage, string> = {
  "generating-sql": "Thinking about how to answer this…",
  validating: "Checking the code is safe to run…",
  "loading-python": "Starting the Python engine (first time only, ~10-20s)…",
  "computing-stats": "Computing real statistics about your data…",
  "running-query": "Running it…",
  done: "",
  error: "",
};

const ENGINE_BADGE_STYLES: Record<Engine, string> = {
  sql: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  python: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  insights: "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
  meta: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const ENGINE_LABELS: Record<Engine, string> = {
  sql: "SQL",
  python: "Python",
  insights: "Insights",
  meta: "Info",
};

/** Applies a Phase 29 display override on top of the chart chooseChartType() would pick by itself. */
function applyChartOverride(
  base: ChartSpec | null,
  override: ConversationTurn["displayOverride"]
): { spec: ChartSpec | null; forceTable: boolean } {
  if (!base || !override?.chartType) return { spec: base, forceTable: false };
  if (override.chartType === "table") return { spec: base, forceTable: true };
  return { spec: { ...base, type: override.chartType }, forceTable: false };
}

export function AnswerCard({
  turn,
  number,
  devMode = false,
  disableActions,
  onRegenerate,
}: AnswerCardProps) {
  const { stage, question, sql, engine, provider, result, narrative, statsSummary, error, attemptsUsed, summary } = turn;
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const [exportError, setExportError] = useState(false);
  const chartContainerRef = useRef<HTMLDivElement>(null);

  const isBusy =
    stage === "generating-sql" ||
    stage === "validating" ||
    stage === "loading-python" ||
    stage === "computing-stats" ||
    stage === "running-query";

  const rawChartSpec = result ? chooseChartType(result) : null;
  const { spec: chartSpec, forceTable } = applyChartOverride(rawChartSpec, turn.displayOverride);
  const showBigNumber = result ? isSingleScalar(result) : false;
  const providerLabel = PROVIDER_OPTIONS.find((p) => p.id === provider)?.label ?? provider;
  const usedFallback = stage === "done" && Boolean(turn.requestedProvider) && provider !== turn.requestedProvider;

  // Sort tweaks only apply when the result fits the classic "one label +
  // one numeric value" shape chooseChartType already detects — for wider,
  // multi-column results there's no unambiguous "the number" to sort by,
  // so the sort override is silently a no-op rather than guessing a column.
  const displayResult = useMemo(() => {
    if (!result || !turn.displayOverride?.sort || !rawChartSpec) return result;
    const key = rawChartSpec.valueKey;
    const sorted = [...result.rows].sort((a, b) => {
      const av = Number(a[key]);
      const bv = Number(b[key]);
      return turn.displayOverride!.sort === "asc" ? av - bv : bv - av;
    });
    return { ...result, rows: sorted };
  }, [result, turn.displayOverride, rawChartSpec]);

  async function handleCopyCode() {
    if (!sql) return;
    try {
      await navigator.clipboard.writeText(sql);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
  }

  async function handleExportPng() {
    const svg = chartContainerRef.current?.querySelector("svg");
    if (!svg) { setExportError(true); return; }
    setExportError(false);
    try {
      await downloadSvgAsPng(svg, question);
    } catch {
      setExportError(true);
    }
  }

  const displayedResult = displayResult ?? result;

  return (
    <article className="analysis-turn turn-enter" aria-label={`Analysis ${number}`}>
      <div className="analysis-user-row"><div className="analysis-question"><span className="analysis-question-label">You</span><p>{question}</p></div></div>
      <div className="analysis-answer-row">
        <div className="analysis-avatar"><WorkspaceIcon name="spark" width={18} height={18}/></div>
        <div className="analysis-answer min-w-0">
          <header className="analysis-answer-header">
            <div className="min-w-0 flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold">Data Analyst</span>
              {engine && <span className={`analysis-engine-tag ${ENGINE_BADGE_STYLES[engine]}`}>{ENGINE_LABELS[engine]}</span>}
              {engine && <span className="analysis-provider-tag">{providerLabel}</span>}
            </div>
            {stage === "done" && <span className="analysis-complete"><WorkspaceIcon name="check" width={13} height={13}/> Complete</span>}
          </header>
          {usedFallback && <p className="text-xs text-[var(--color-text-muted)] mb-3">Answered by {providerLabel} instead of the requested provider.</p>}
          {stage === "done" && attemptsUsed > 1 && <p className="analysis-retry-note"><WorkspaceIcon name="check" width={13} height={13}/> Completed after {attemptsUsed} attempts</p>}

          {isBusy && <div className="analysis-execution" role="status" aria-live="polite">
            <span className="analysis-spinner" aria-hidden="true"/>
            <div className="min-w-0"><p className="text-sm font-medium">{STAGE_LABELS[stage]}</p><div className="analysis-indeterminate" aria-hidden="true"><span/></div></div>
          </div>}

          {error && <div className="analysis-error" role="alert"><WorkspaceIcon name="warning" width={20} height={20}/><div className="min-w-0"><p className="font-medium text-sm">Analysis could not complete</p><p className="text-sm mt-1 break-words">{error}</p></div></div>}

          {narrative && <div className="analysis-narrative">
            <p className="whitespace-pre-wrap leading-relaxed break-words">{narrative}</p>
            {statsSummary && <details className="analysis-code mt-3"><summary><WorkspaceIcon name="table" width={16} height={16}/> Computed statistics <WorkspaceIcon name="chevron" width={14} height={14} className="ml-auto"/></summary><pre>{statsSummary}</pre></details>}
          </div>}

          {summary && (engine === "sql" || engine === "python") && (
            <div className="analysis-insight"><WorkspaceIcon name="spark" width={16} height={16}/><p>{summary}</p></div>
          )}

          {result && showBigNumber && <BigNumberDisplay result={result}/>}
          {result && !showBigNumber && chartSpec && !forceTable && (
            <div className="analysis-visual">
              <div className="analysis-section-heading"><h3>Visualization</h3><button onClick={handleExportPng} className="analysis-action" title="Download chart as PNG"><WorkspaceIcon name="download" width={14} height={14}/> PNG</button></div>
              {exportError && <p className="text-xs text-[var(--color-text-muted)] mb-2" role="status">Chart download unavailable. Try again after it loads.</p>}
              <div ref={chartContainerRef}><Suspense fallback={<div className="analysis-chart-placeholder" role="status">Loading visualization…</div>}><ResultChart spec={chartSpec} result={displayedResult ?? result}/></Suspense></div>
            </div>
          )}

          {result && <div className="analysis-visual"><div className="analysis-section-heading"><h3>Query result</h3><span className="text-xs text-[var(--color-text-muted)]">{result.rows.length.toLocaleString("en-US")} rows</span></div><ResultTable result={displayedResult ?? result} questionForFilename={question}/></div>}

          {devMode && sql && <details className="analysis-code">
            <summary><WorkspaceIcon name="code" width={16} height={16}/> Generated {engine === "python" ? "Python" : "SQL"} <WorkspaceIcon name="chevron" className="ml-auto" width={14} height={14}/></summary>
            <div className="analysis-code-toolbar"><span>{engine === "python" ? "python" : "sql"}</span><button className="analysis-action" onClick={handleCopyCode}><WorkspaceIcon name="copy" width={14} height={14}/>{copyState === "copied" ? "Copied" : "Copy code"}</button></div>
            <pre>{sql}</pre>
            {copyState === "error" && <p role="status" className="px-3 pb-3 text-xs">Clipboard unavailable. Select and copy the code manually.</p>}
          </details>}

          {(stage === "done" || stage === "error") && <footer className="analysis-answer-footer">
            <button type="button" onClick={() => onRegenerate(turn.id)} disabled={disableActions} className="analysis-action" aria-label={stage === "error" ? "Retry analysis" : "Regenerate this answer"}><WorkspaceIcon name="refresh" width={15} height={15}/>{stage === "error" ? "Retry" : "Regenerate"}</button>
          </footer>}
        </div>
      </div>
    </article>
  );
}
