import { planMetricLabel, planScope } from "../lib/resultPresentation";
import { EvidencePanel } from "./EvidencePanel";
import type { ParsedCsv } from "../lib/csv";
import { useMemo, useState } from "react";
import type { AskStage, ConversationTurn } from "../hooks/useAskQuestion";
import type { Engine } from "../lib/llm";
import { PROVIDER_OPTIONS } from "../lib/providers";
import { chartNumber, chooseChartType, type ChartSpec } from "../lib/chartSelection";
import { ResultPanel, type Snapshot } from "./ResultPanel";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface AnswerCardProps {
  data?: ParsedCsv;
  turn: ConversationTurn;
  pinned?: boolean;
  onPin?: (item: Omit<Snapshot,"id">) => void;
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
  verifying: "Independently checking the result…",
  done: "",
  error: "",
};

const eventNames: Record<AskStage, string> = {
  "generating-sql": "Requesting analysis", validating: "Checking response",
  "loading-python": "Loading Python", "computing-stats": "Computing statistics",
  "running-query": "Running calculation", verifying: "Independent numerical check", done: "Result ready", error: "Stopped",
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

/** Preserve the model's wording while giving multiline answers readable paragraph and list structure. */
function AnswerText({text}:{text:string}) {
  const lines=text.split("\n");
  return <div className="answer-text">{lines.filter(line=>line.trim()).map((line,i)=>{
    const list=line.match(/^\s*([-*•]|\d+[.)])\s+(.+)$/);
    const heading=line.match(/^#{1,4}\s+(.+)$/);
    const content=(list?.[2]??heading?.[1]??line).split(/(\*\*[^*]+\*\*)/g).map((part,j)=>part.startsWith("**")&&part.endsWith("**")?<strong key={j}>{part.slice(2,-2)}</strong>:part);
    return heading?<h4 key={i}>{content}</h4>:list?<div key={i} className="answer-text-item"><span aria-hidden="true">{list[1].match(/^\d/)?list[1]:"•"}</span><p>{content}</p></div>:<p key={i}>{content}</p>;
  })}</div>;
}

export function AnswerCard({
  turn, data,
  number,
  devMode = false, pinned, onPin,
  disableActions,
  onRegenerate,
}: AnswerCardProps) {
  const { stage, question, sql, engine, provider, result, narrative, statsSummary, error, attemptsUsed, summary } = turn;
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const [explanationCopied, setExplanationCopied] = useState("");
  const [explanationError, setExplanationError] = useState(false);
  const explanation = [narrative, summary].filter(Boolean).join("\n\n");
  async function copyExplanation() {
    try {
      await navigator.clipboard.writeText(explanation);
      setExplanationCopied(explanation);
      setExplanationError(false);
    } catch {
      setExplanationCopied("");
      setExplanationError(true);
    }
  }

  const isBusy =
    stage === "generating-sql" ||
    stage === "validating" ||
    stage === "loading-python" ||
    stage === "computing-stats" ||
    stage === "running-query" || stage === "verifying";

  const rawChartSpec = useMemo(() => result ? chooseChartType(result) : null, [result]);
  const { spec: chartSpec, forceTable } = applyChartOverride(rawChartSpec, turn.displayOverride);
  const providerLabel = PROVIDER_OPTIONS.find((p) => p.id === provider)?.label ?? provider;
  const usedFallback = turn.planSource !== "local" && stage === "done" && Boolean(turn.requestedProvider) && provider !== turn.requestedProvider;

  // Sort tweaks only apply when the result fits the classic "one label +
  // one numeric value" shape chooseChartType already detects — for wider,
  // multi-column results there's no unambiguous "the number" to sort by,
  // so the sort override is silently a no-op rather than guessing a column.
  const displayResult = useMemo(() => {
    if (!result || !turn.displayOverride?.sort || !rawChartSpec) return result;
    const key = rawChartSpec.valueKey;
    const sorted = [...result.rows].sort((a, b) => {
      const av = chartNumber(a[key]);
      const bv = chartNumber(b[key]);
      if (av === null) return bv === null ? 0 : 1;
      if (bv === null) return -1;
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

  const displayedResult = displayResult ?? result;

  return (
    <article className="analysis-turn turn-enter" data-stage={stage} data-dev-mode={devMode} aria-label={`Analysis ${number}`}>
      <div className="analysis-user-row"><div className="analysis-question"><span className="analysis-question-label">You</span><p>{question}</p></div></div>
      <div className="analysis-answer-row">
        <div className="analysis-avatar"><WorkspaceIcon name="spark" width={18} height={18}/></div>
        <div className="analysis-answer min-w-0">
          <header className="analysis-answer-header">
            <div className="min-w-0 flex items-center gap-2 flex-wrap">
              <span className="analysis-agent-name">Data Analyst</span>
              {devMode && engine && <span className={`analysis-engine-tag ${ENGINE_BADGE_STYLES[engine]}`}>{ENGINE_LABELS[engine]}</span>}
              {devMode && engine && <span className="analysis-provider-tag">{turn.planSource === "local" ? "Local planner" : providerLabel}</span>}
            </div>
            {devMode && stage === "done" && <span className="analysis-complete"><WorkspaceIcon name="check" width={13} height={13}/> Complete</span>}
          </header>
          {devMode && usedFallback && <p className="text-xs text-[var(--color-text-muted)] mb-3">Answered by {providerLabel} instead of the requested provider.</p>}
          {devMode && !turn.reuse && stage === "done" && attemptsUsed > 1 && <p className="analysis-retry-note"><WorkspaceIcon name="check" width={13} height={13}/> Completed after {attemptsUsed} attempts</p>}

          {devMode && turn.reuse && <p className="analysis-retry-note">{turn.reuse === "cache" ? "Reused a cached result" : "Updated the previous visualization locally"}</p>}
          {devMode && !!turn.trace?.length && <details className="run-trace">
            <summary>Execution timeline · {turn.trace.at(-1)?.elapsed} ms</summary>
            <ol>{turn.trace.map((event,i) => <li key={i}>
              <span>{event.stage === "generating-sql" && i > 0 ? "Retrying with error feedback" :
                event.stage === "running-query" && event.engine === "insights" ? "Requesting explanation" : eventNames[event.stage]}</span>
              <small>+{event.elapsed} ms</small>
            </li>)}</ol>
          </details>}
          {isBusy && <div className="analysis-execution" role="status" aria-live="polite">
            <span className="analysis-execution-orb" aria-hidden="true"><WorkspaceIcon name={stage === "validating" ? "shield" : stage === "running-query" || stage === "loading-python" ? "cpu" : stage === "computing-stats" ? "bar" : "spark"} width={22} height={22}/></span>
            <div className="min-w-0"><p className="analysis-stage-text" key={stage}>{devMode ? STAGE_LABELS[stage] : "Analyzing your data…"}</p><div className="analysis-indeterminate" aria-hidden="true"><span/></div></div>
          </div>}

          {error && <div className="analysis-error" role="alert"><WorkspaceIcon name="warning" width={20} height={20}/><div className="min-w-0"><p className="font-medium text-sm">Analysis could not complete</p><p className="text-sm mt-1 break-words">{error}</p></div></div>}

          {displayedResult && <ResultPanel pinned={pinned} onPin={onPin} key={`${turn.id}:${turn.displayOverride?.chartType ?? "auto"}:${turn.displayOverride?.sort ?? "auto"}`} result={displayedResult} spec={chartSpec} forceTable={forceTable} question={question} answerMode={!devMode} metricLabel={planMetricLabel(turn.plan)} scope={planScope(turn.plan)} showFinding={!narrative&&!summary}/>}
          {displayedResult?.truncated && <p className="analysis-result-notice">Result limited to the first 5,000 rows. Narrow your question for a complete result.</p>}
          {!devMode && stage==="done" && result && turn.verification?.status==="not_checked" && <p className="analysis-result-notice">This calculation has not been independently cross-checked.</p>}
          {narrative && <div className="analysis-narrative">
            {result&&<h3 className="analysis-answer-subheading">Explanation</h3>}<AnswerText text={narrative}/>
            {statsSummary && devMode && <details className="analysis-code mt-3"><summary><WorkspaceIcon name="table" width={16} height={16}/> Computed statistics <WorkspaceIcon name="chevron" width={14} height={14} className="ml-auto"/></summary><pre>{statsSummary}</pre></details>}
          </div>}

          {statsSummary && !devMode && <section className="answer-statistics"><h3 className="analysis-answer-subheading">Data summary</h3><AnswerText text={statsSummary}/></section>}
          {summary && (engine === "sql" || engine === "python") && (
            <div className="analysis-insight"><WorkspaceIcon name="spark" width={16} height={16}/><div><h3 className="analysis-answer-subheading">Key takeaway</h3><AnswerText text={summary}/></div></div>
          )}

          {devMode && turn.memory && <div className="analysis-retry-note"><WorkspaceIcon name="layers" width={15}/><span>Context from “{turn.memory.sourceQuestion}” · prior filters retained · recalculated locally.</span></div>}
          {devMode && stage==="done" && result && data && <EvidencePanel key={turn.id+":"+turn.sql} data={data} turn={turn}/>}
          {devMode && turn.workflow && <details className="analysis-code mb-3"><summary>Verified task graph · {turn.workflow.evidence.length} steps</summary>{turn.workflow.evidence.map(step=><div className="p-3 border-b border-[var(--color-border)]" key={step.id}><p className="font-medium text-sm">{step.id} · {step.question}</p><p className="text-xs">Dependencies: {step.dependencies.join(", ")||"source data"} · verified · {step.ms} ms</p><pre>{step.sql}</pre><ResultPanel result={step.result} spec={null} forceTable={true} question={step.question}/></div>)}</details>}
          {devMode && turn.plan && <details className="analysis-code mb-3"><summary><WorkspaceIcon name="code" width={16} height={16}/> Analytical plan {turn.planSource === "local" && "(local, no API call)"} {turn.planSource === "sql_recovery" && "(recovered from SQL)"} <WorkspaceIcon name="chevron" className="ml-auto" width={14} height={14}/></summary><pre>{JSON.stringify(turn.plan,null,2)}</pre></details>}
          {devMode && turn.verification && (stage === "done" || stage === "error") && <div className="analysis-retry-note" role="status"><WorkspaceIcon name={turn.verification.status === "verified" ? "shield" : "warning"} width={15} height={15}/><span><strong>{turn.verification.status === "verified" ? "Numerically cross-checked" : turn.verification.status === "mismatch" ? "Verification failed" : "Not independently verified"}</strong> · {turn.verification.detail}{turn.verification.status === "verified" && " This checks the calculation, not the interpretation of your question."}</span></div>}


          {devMode && sql && <details className="analysis-code">
            <summary><WorkspaceIcon name="code" width={16} height={16}/> {turn.plan ? "Compiled SQL" : `Generated ${engine === "python" ? "Python" : "SQL"}`} <WorkspaceIcon name="chevron" className="ml-auto" width={14} height={14}/></summary>
            <div className="analysis-code-toolbar"><span>{engine === "python" ? "python" : "sql"}</span><button className="analysis-action" onClick={handleCopyCode}><WorkspaceIcon name="copy" width={14} height={14}/>{copyState === "copied" ? "Copied" : "Copy code"}</button></div>
            <pre>{sql}</pre>
            {copyState === "error" && <p role="status" className="px-3 pb-3 text-xs">Clipboard unavailable. Select and copy the code manually.</p>}
          </details>}

          {(stage === "done" || stage === "error") && <footer className="analysis-answer-footer">
            {stage === "done" && explanation && <button type="button" className="analysis-action" onClick={copyExplanation} aria-label="Copy explanation"><WorkspaceIcon name={explanationCopied === explanation ? "check" : "copy"} width={15} height={15}/>{explanationCopied === explanation ? "Copied" : "Copy explanation"}</button>}
            {explanationError && <span role="status" className="analysis-copy-error">Clipboard unavailable.</span>}
            <button type="button" onClick={() => onRegenerate(turn.id)} disabled={disableActions} className="analysis-action" aria-label={stage === "error" ? "Retry analysis" : "Regenerate this answer"}><WorkspaceIcon name="refresh" width={15} height={15}/>{stage === "error" ? "Retry" : "Regenerate"}</button>
          </footer>}
        </div>
      </div>
    </article>
  );
}
