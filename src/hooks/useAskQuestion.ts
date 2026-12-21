import { isMemoryQuestion, resolveMemory, type MemoryContext } from "../lib/analyticalMemory";
import type { GraphExecution } from "../lib/analysisGraph";
import type { RequestMetric } from "../lib/telemetry";
import type { AnalysisPlan, Verification } from "../lib/analysisPlan";
import { runControl } from "../lib/runControl";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ParsedCsv } from "../lib/csv";
import { summarizeResultForHistory } from "../lib/schema";
import { generateQuery, generateInsight, generateAnswerSummary, type Engine, type HistoryTurn } from "../lib/llm";
import { useAuth } from "../contexts/AuthContext";
import { saveHistoryEntry } from "../lib/history";
import { interruptDatabase, runQuery, type QueryResult } from "../lib/duckdb";
import {
  computeDatasetSummary,
  formatDatasetSummaryForPrompt,
  findMentionedColumns,
} from "../lib/datasetSummary";
import { buildMetaAnswer } from "../lib/metaAnswer";
import {
  loadCsvIntoDataframe,
  runPythonCode,
  isDataFrameLoaded,
  resetPythonState,
} from "../lib/pyodide";
import { runQueryWithRetries, type OrchestratorStage } from "../lib/queryOrchestrator";
import { DEFAULT_PROVIDER, isProviderId, type ProviderId } from "../lib/providers";
import { createAnswerCache } from "../lib/answerCache";
import { parseChartTweak, type ChartTypeOverride, type SortOverride } from "../lib/chartTweaks";

export type AskStage = OrchestratorStage;

// How many prior turns get sent to the model as conversation context.
const MAX_HISTORY_TURNS = 5;

// Minimum gap enforced between two asks, client-side. This isn't about
// making the LLM faster — it's so one person mashing the Ask button (or
// hitting Enter repeatedly) can't burn through the shared free-tier Groq
// quota that every visitor to the live demo draws from.
const COOLDOWN_MS = 3000;

const PROVIDER_STORAGE_KEY = "ai-data-analyst:provider";

function loadStoredProvider(): ProviderId {
  if (typeof window === "undefined") return DEFAULT_PROVIDER;
  try {
    const stored = window.localStorage.getItem(PROVIDER_STORAGE_KEY);
    return isProviderId(stored) ? stored : DEFAULT_PROVIDER;
  } catch {
    // localStorage can throw in locked-down/private-browsing contexts —
    // falling back to the default is safe, this is just a remembered preference.
    return DEFAULT_PROVIDER;
  }
}

let nextTurnId = 1;

export interface DisplayOverride {
  chartType?: ChartTypeOverride;
  sort?: SortOverride;
}

export interface ConversationTurn {
  id: number;
  stage: AskStage;
  workflow?: GraphExecution | null;
  plan?: AnalysisPlan | null;
  planSource?: "model" | "sql_recovery" | "local" | null;
  verification?: Verification | null;
  trace?: { stage: AskStage; elapsed: number; engine?: Engine }[];
  reuse?: "cache" | "display";
  memory?: MemoryContext;
  sourceTurnId?: number;
  question: string;
  sql: string | null;
  engine: Engine | null;
  provider: ProviderId;
  requestedProvider?: ProviderId;
  result: QueryResult | null;
  narrative: string | null;
  statsSummary: string | null;
  error: string | null;
  attemptsUsed: number;
  /** Phase 29 — a pure display tweak ("make it a bar chart") layered on top of this turn's real result. */
  displayOverride: DisplayOverride | null;
  /** 1-2 sentence caption generated AFTER the real result exists, from the real numbers only.
   *  null while pending/unavailable — never blocks rendering the main answer above it. */
  summary: string | null;
}

function updateTurn(
  turns: ConversationTurn[],
  id: number,
  patch: Partial<ConversationTurn>
): ConversationTurn[] {
  return turns.map((t) => (t.id === id ? { ...t, ...patch } : t));
}

export function useAskQuestion(csvData: ParsedCsv | null, file: File | null, reload: (file: File) => Promise<void>) {
  const [metrics,setMetrics]=useState<RequestMetric[]>([]);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [provider, setProviderState] = useState<ProviderId>(loadStoredProvider);
  const [cache] = useState(createAnswerCache);
  const { user } = useAuth();
  const [shareDataContext, setShareDataContext] = useState(false);
  const [saveHistory, setSaveHistory] = useState(false);
  useEffect(() => { cache.clear(); }, [cache, shareDataContext]);

  const setProvider = useCallback((next: ProviderId) => {
    setProviderState(next);
    try {
      window.localStorage.setItem(PROVIDER_STORAGE_KEY, next);
    } catch {
      // Best-effort persistence only — not fatal if storage is unavailable.
    }
  }, []);

  const active = useRef<ReturnType<typeof runControl> | null>(null);
  const isBusy = turns.some(turn => turn.stage !== "done" && turn.stage !== "error");
  const stop = useCallback(() => active.current?.stop(), []);
  useEffect(() => () => active.current?.stop("Session closed"), []);

  // Shared by ask() and regenerate() — the only real differences between
  // "ask something new" and "regenerate this answer" are (1) whether a turn
  // gets appended vs. reset in place, and (2) whether the turn being
  // regenerated should exclude itself from its own conversation history.
  // Everything else (building history, running the retry loop, updating
  // state, populating the cache) is identical, so it lives here once.
  const executeTurn = useCallback(
    async (startTurn: ConversationTurn, pushNew: boolean, excludeFromHistoryId: number | null) => {
      if (!csvData || !file || active.current) return;
      let computing: "sql" | "python" | null = null;
      const run = runControl(error => {
        active.current = null;
        if (computing === "python") resetPythonState();
        if (computing === "sql") {
          interruptDatabase();
          if (error !== "Session closed") void reload(file);
        }
        setTurns(prev => updateTurn(prev, startTurn.id, { stage: "error", error }));
        setCooldownUntil(0);
      });
      active.current = run;

      setTurns((prev) => (pushNew ? [...prev, startTurn] : updateTurn(prev, startTurn.id, startTurn)));

      const history: HistoryTurn[] = turns
        .filter(t => excludeFromHistoryId === null || t.id < excludeFromHistoryId)
        .filter(
          (t) =>
            t.id !== excludeFromHistoryId && t.stage === "done" && t.engine && (t.result || t.narrative)
        )
        .slice(-MAX_HISTORY_TURNS)
        .map((t) => ({
          question: t.question,
          engine: t.engine as Engine,
          code: shareDataContext ? (t.sql ?? "").slice(0, 4000) : "",
          resultSummary:
            !shareDataContext ? "Result context withheld by privacy setting." : t.result ? summarizeResultForHistory(t.result).slice(0, 2000) : (t.narrative ?? "").slice(0, 2000),
        }));

      const question = startTurn.question;
      const memory = resolveMemory(question,csvData,turns.filter(t=>excludeFromHistoryId===null || t.id<excludeFromHistoryId));
      if (memory.kind==="clarify") {
        setTurns(prev=>updateTurn(prev,startTurn.id,{stage:"done",engine:"meta",planSource:"local",narrative:memory.message}));
        run.finish(); active.current=null; return;
      }
      if (memory.kind==="plan") {
        startTurn={...startTurn,memory:memory.context};
        setTurns(prev=>updateTurn(prev,startTurn.id,{memory:memory.context}));
      }

      const generator = runQueryWithRetries(question, csvData, history, {
        generateQuery: (q, s, p, h) => generateQuery(q, s, !shareDataContext && p ? { ...p, error: "Execution or validation failed. Revise using the schema and safe operations." } : p, h, provider, run.signal,true, metric=>{if(!run.signal.aborted)setMetrics(prev=>[...prev.slice(-199),metric]);}),
        runSql: runQuery,
        runPython: runPythonCode,
        isDataFrameLoaded: () => isDataFrameLoaded(file),
        loadDataFrame: () => loadCsvIntoDataframe(file),
        computeStatsSummary: async () => {
          const onlyColumns = findMentionedColumns(question, csvData);
          const summary = await computeDatasetSummary(csvData, runQuery, { onlyColumns });
          return formatDatasetSummaryForPrompt(summary);
        },
        narrate: (q, statsSummary) => shareDataContext ? generateInsight(q, statsSummary, provider, run.signal) : Promise.resolve({ narrative: "Statistics computed locally. Review the numerical summary below.", provider }),
        buildMetaAnswer: () => buildMetaAnswer(csvData, question),
      }, shareDataContext, true, memory.kind==="plan"?memory.context.plan:undefined);

      const started = performance.now();
      const trace: NonNullable<ConversationTurn["trace"]> = [];
      let merged: ConversationTurn = startTurn;
      try {
        for await (const update of generator) {
          if (run.signal.aborted) return;
          computing = update.stage === "loading-python" ? "python" :
            update.stage === "computing-stats" ? "sql" :
            update.stage === "running-query" && merged.engine !== "insights" ?
              (merged.engine === "python" ? "python" : "sql") : null;
          trace.push({ stage: update.stage, elapsed: Math.round(performance.now() - started),
            engine: update.engine ?? merged.engine ?? undefined });
          merged = { ...merged, ...update };
          setTurns((prev) => updateTurn(prev, startTurn.id, { ...update, trace: [...trace] }));
          if (update.stage === "done" && merged.engine) {
            if (!isMemoryQuestion(question)) cache.set(question, provider, {
              sourceTurnId:startTurn.id,
              workflow: merged.workflow, plan: merged.plan, planSource: merged.planSource, verification: merged.verification,
              engine: merged.engine as Engine,
              sql: merged.sql,
              result: merged.result,
              narrative: merged.narrative,
              statsSummary: merged.statsSummary,
              attemptsUsed: merged.attemptsUsed,
              actualProvider: merged.provider ?? provider,
            });

            // Fired and forgotten deliberately: this is a cosmetic 1-2 line
            // caption, not the answer itself. It runs AFTER the real result is
            // already on screen (never blocks it) and updates the turn in
            // place whenever it resolves — including never, if it fails,
            // since generateAnswerSummary swallows its own errors to null.
            const engineForSummary = merged.engine;
            const resultText =
              engineForSummary === "insights" || engineForSummary === "meta"
                ? merged.narrative
                : merged.result
                  ? summarizeResultForHistory(merged.result)
                  : null;
            if (engineForSummary && resultText && !merged.error) {
              const caption = shareDataContext && merged.result && merged.planSource !== "local" ? generateAnswerSummary(question, resultText, merged.provider ?? provider) : Promise.resolve(null);
              caption.then((summary) => {
                if (summary) setTurns(prev => prev.map(t => t.id === startTurn.id && t.result === merged.result ? { ...t, summary } : t));

                // History save waits for the caption on purpose — one write
                // with the final summary already attached beats two writes
                // (one immediate, one to patch the summary in afterward).
                // Silently does nothing if the user isn't logged in or
                // Supabase isn't configured — same fail-soft shape as the
                // summary call right above it.
                if (user && saveHistory && !run.signal.aborted) {
                  saveHistoryEntry({
                    userId: user.id,
                    datasetName: file?.name ?? "unknown dataset",
                    question,
                    engine: engineForSummary,
                    code: merged.sql,
                    resultSummary: resultText,
                    answerSummary: summary,
                  });
                }
              });
            }
          }
        }
      } catch (err) {
        if (!run.signal.aborted) setTurns(prev => updateTurn(prev, startTurn.id, {
          stage: "error", error: err instanceof Error ? err.message : "Execution failed",
        }));
      } finally {
        run.finish();
        if (active.current === run) active.current = null;
      }
    },
    [csvData, file, turns, provider, cache, user, reload, shareDataContext, saveHistory]
  );

  const ask = useCallback(
    async (question: string) => {
      if (!csvData || !file || !question.trim() || question.length > 2000 || isBusy) return;

      // Fastest path of all: a pure display tweak on the last real answer
      // ("make it a bar chart", "sort descending"). Never touches the LLM,
      // the cache, or the cooldown — there's no new data being fetched,
      // just a different way to show data that's already sitting right
      // there, so gating it behind any of those would make no sense.
      const lastAnswerTurn = [...turns].reverse().find((t) => t.stage === "done" && t.result);
      if (lastAnswerTurn) {
        const tweak = parseChartTweak(question);
        if (tweak) {
          const id = nextTurnId++;
          setTurns((prev) => [
            ...prev,
            {
              ...lastAnswerTurn,
              trace: undefined, reuse: "display", sourceTurnId: lastAnswerTurn.sourceTurnId ?? lastAnswerTurn.id,
              id,
              question,
              displayOverride: { ...lastAnswerTurn.displayOverride, ...tweak },
            },
          ]);
          return;
        }
      }

      // A cache hit touches no API and does no real work, so it deliberately
      // bypasses the cooldown gate entirely (and never sets one) — the
      // cooldown exists to protect the shared LLM quota, and a cache hit
      // never touches that quota in the first place.
      // Identical follow-ups can refer to different preceding results.
      const contextual = isMemoryQuestion(question) || /^(and|then|also|now|what about|how about|just|only)\b|\b(it|this|that|these|those|same|previous|last result|them)\b/i.test(question.trim());
      const cached = contextual ? undefined : cache.get(question, provider);
      if (cached) {
        const id = nextTurnId++;
        setTurns((prev) => [
          ...prev,
          {
            id,
            stage: "done",
            question,
            error: null,
            displayOverride: null,
            summary: null,
            workflow: cached.workflow, plan: cached.plan, planSource: cached.planSource, verification: cached.verification,
            engine: cached.engine,
            sql: cached.sql,
            result: cached.result,
            narrative: cached.narrative,
            statsSummary: cached.statsSummary,
            attemptsUsed: cached.attemptsUsed,
            reuse: "cache", sourceTurnId: cached.sourceTurnId,
            // The truth of who actually answered, not necessarily who was
            // requested — see CachedAnswer.actualProvider's doc comment.
            provider: cached.actualProvider,
            requestedProvider: provider,
          },
        ]);
        const resultText =
          cached.engine === "insights" || cached.engine === "meta"
            ? cached.narrative
            : cached.result
              ? summarizeResultForHistory(cached.result)
              : null;
        if (resultText && user && saveHistory) {
          void saveHistoryEntry({
            userId: user.id, datasetName: file.name, question, engine: cached.engine,
            code: cached.sql, resultSummary: resultText, answerSummary: null,
          });
        }
        return;
      }

      if (Date.now() < cooldownUntil) return; // still cooling down — ignore silently
      setCooldownUntil(Date.now() + COOLDOWN_MS);

      const id = nextTurnId++;
      const newTurn: ConversationTurn = {
        id,
        stage: "generating-sql",
        question,
        sql: null,
        engine: null,
        provider,
        requestedProvider: provider,
        result: null,
        narrative: null,
        statsSummary: null,
        error: null,
        attemptsUsed: 0,
        displayOverride: null,
        summary: null,
      };

      await executeTurn(newTurn, true, null);
    },
    [csvData, file, isBusy, turns, cooldownUntil, provider, cache, executeTurn, user, saveHistory]
  );

  // Regenerate: replaces the existing card's contents in place with a fresh
  // attempt, rather than appending a new answer below it — deliberately
  // does NOT touch the cache lookup (always makes a real call) and DOES
  // respect the cooldown (it's a genuine fresh LLM call, unlike a chart
  // tweak or a cache hit, so it needs the same shared-quota protection).
  const regenerate = useCallback(
    async (turnId: number) => {
      if (!csvData || !file || isBusy) return;
      const target = turns.find((t) => t.id === turnId);
      if (!target) return;

      if (Date.now() < cooldownUntil) return;
      setCooldownUntil(Date.now() + COOLDOWN_MS);

      const resetTurn: ConversationTurn = {
        ...target,
        workflow: null, plan: null, planSource: null, verification: null,
        trace: undefined, reuse: undefined, memory: undefined, sourceTurnId: undefined,
        provider,
        requestedProvider: provider,
        stage: "generating-sql",
        sql: null,
        engine: null,
        result: null,
        narrative: null,
        statsSummary: null,
        error: null,
        attemptsUsed: 0,
        displayOverride: null,
        summary: null,
      };

      await executeTurn(resetTurn, false, turnId);
    },
    [csvData, file, isBusy, turns, cooldownUntil, executeTurn, provider]
  );

  const reset = useCallback(() => {
    active.current?.stop("Session closed");
    setTurns([]);
    setMetrics([]);
    setCooldownUntil(0);
    setShareDataContext(false);
    setSaveHistory(false);
    resetPythonState();
    cache.clear();
  }, [cache]);

  return { metrics, turns, isBusy, stop, ask, regenerate, reset, cooldownUntil, provider, setProvider, shareDataContext, setShareDataContext, saveHistory, setSaveHistory, canSaveHistory: Boolean(user) };
}
