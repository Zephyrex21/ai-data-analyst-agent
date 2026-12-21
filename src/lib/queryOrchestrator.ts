import { isGraphQuestion,planAnalysisGraph,executeAnalysisGraph,type GraphExecution } from "./analysisGraph";
import { interpretLocalQuestion } from "./localPlanner";
import { validatePlan, compilePlan, verifyPlanResult, type AnalysisPlan, type Verification } from "./analysisPlan";
import { DatasetGuidance } from "./llm";
import type { ParsedCsv } from "./csv";
import { buildSchemaDescription } from "./schema";
import { validateSql } from "./sqlValidator";
import { validatePythonCode } from "./pythonValidator";
import type { Engine, HistoryTurn, PreviousAttempt } from "./llm";
import type { QueryResult } from "./duckdb";
import type { ProviderId } from "./providers";

export type OrchestratorStage =
  | "generating-sql"
  | "validating"
  | "loading-python"
  | "computing-stats"
  | "running-query"
  | "verifying"
  | "done"
  | "error";

export interface OrchestratorUpdate {
  stage: OrchestratorStage;
  workflow?: GraphExecution | null;
  plan?: AnalysisPlan | null;
  planSource?: "model" | "sql_recovery" | "local" | null;
  verification?: Verification | null;
  sql?: string;
  engine?: Engine;
  /** Which provider actually answered this step — may change between the routing call and (for insights) the narration call if server-side fallback (Phase 30) kicked in on either. */
  provider?: ProviderId;
  result?: QueryResult;
  narrative?: string;
  statsSummary?: string;
  error?: string;
  attemptsUsed?: number;
}

export interface OrchestratorDeps {
  generateQuery: (
    question: string,
    schemaDescription: string,
    previousAttempt: PreviousAttempt | null,
    history: HistoryTurn[]
  ) => Promise<{ engine: Engine; code: string; provider: ProviderId; plan?: AnalysisPlan; planSource?: "model" | "sql_recovery" | "local" }>;
  runSql: (sql: string) => Promise<QueryResult>;
  runPython: (code: string) => Promise<QueryResult>;
  isDataFrameLoaded: () => boolean;
  loadDataFrame: () => Promise<void>;
  /** Runs the fixed battery of real DuckDB stat queries and formats them for the narration prompt. */
  computeStatsSummary: () => Promise<string>;
  /** Narrates a question against an already-computed stats summary — never invents numbers. */
  narrate: (question: string, statsSummary: string) => Promise<{ narrative: string; provider: ProviderId }>;
  /** Purely local/synchronous — no network call, no model, just templated real schema facts. */
  buildMetaAnswer: () => string;
}

// 1 initial attempt + 2 self-correction retries, per the build blueprint.
export const MAX_ATTEMPTS = 3;

/**
 * Pure orchestration of one question's full lifecycle: generate code, route
 * to the right validator, execute, and retry with error context on failure.
 * Takes its side effects (LLM call, SQL/Python execution) as injected
 * dependencies specifically so this can be unit-tested with mocks instead
 * of needing a real browser, DuckDB-WASM, Pyodide, or network access.
 *
 * Yields incremental updates as an async generator so callers (like the
 * useAskQuestion hook) can map each step directly onto UI state without
 * this function knowing anything about React.
 */
export async function* runQueryWithRetries(
  question: string,
  csvData: ParsedCsv,
  history: HistoryTurn[],
  deps: OrchestratorDeps,
  includeSamples = true,
  enableLocalPlanner = false,
  memoryPlan?: AnalysisPlan
): AsyncGenerator<OrchestratorUpdate> {
  if(!memoryPlan&&enableLocalPlanner&&isGraphQuestion(question)){
    yield {stage:"generating-sql"};
    const planned=planAnalysisGraph(question,csvData);
    if(planned.kind!=="graph"){yield {stage:"done",engine:"meta",planSource:"local",sql:"",narrative:planned.message,attemptsUsed:0};return;}
    yield {stage:"validating",engine:"sql",planSource:"local"};
    yield {stage:"running-query"};
    try{
      const workflow=await executeAnalysisGraph(planned.graph,csvData,deps.runSql);
      yield {stage:"done",engine:"sql",planSource:"local",workflow,result:workflow.result,narrative:workflow.conclusion,verification:{status:"verified",detail:"Every dependency and final calculation was independently checked.",rowsChecked:workflow.result.rows.length},attemptsUsed:1};
    }catch(e){yield {stage:"error",engine:"sql",planSource:"local",error:e instanceof Error?e.message:"Verified graph failed.",attemptsUsed:1};}
    return;
  }
  const schemaDescription = buildSchemaDescription(csvData, includeSamples);
  let previousAttempt: PreviousAttempt | null = null;

  const maxAttempts = memoryPlan ? 1 : MAX_ATTEMPTS;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    yield { stage: "generating-sql" };

    let engine: Engine;
    let code: string;
    let routingProvider: ProviderId | undefined;
    let plan: AnalysisPlan | undefined;
    let planSource: "model" | "sql_recovery" | "local" | undefined;
    try {
      const interpretation = enableLocalPlanner && attempt === 1 ? interpretLocalQuestion(question,csvData) : null;
      if(interpretation?.kind==="clarify"){
        yield {stage:"done",engine:"meta",planSource:"local",sql:"",narrative:interpretation.message,attemptsUsed:0};
        return;
      }
      const local=memoryPlan ?? (interpretation?.kind==="plan"?interpretation.plan:null);
      const generated: {engine:Engine;code:string;provider?:ProviderId;plan?:AnalysisPlan;planSource?:"model"|"sql_recovery"|"local"} = local ? {engine:"sql" as const,code:"",plan:local,planSource:"local" as const,provider:undefined} : await deps.generateQuery(question, schemaDescription, previousAttempt, history);
      engine = generated.engine;
      code = generated.code;
      routingProvider = generated.provider;
      plan = generated.plan; planSource = generated.planSource;
    } catch (err) {
      if (err instanceof DatasetGuidance) {
        yield { stage: "done", engine: "meta", sql: "", narrative: err.message, attemptsUsed: attempt };
        return;
      }
      // A failure to even reach the LLM isn't something retrying will fix —
      // fail immediately rather than burning more calls on a problem that
      // won't self-correct.
      yield { stage: "error", error: err instanceof Error ? err.message : "Failed to reach the LLM." };
      return;
    }

    yield { stage: "validating", sql: code, engine, ...(routingProvider ? {provider:routingProvider}:{}), plan: null, planSource: null, verification: null };

    if (plan && engine === "sql") {
      try {
        plan = validatePlan(plan, csvData);
        code = compilePlan(plan,csvData);
        yield { stage: "validating", plan, planSource: planSource ?? "model", sql: code };
      } catch (err) {
        if (planSource === "sql_recovery" && code) {
          // A recovered plan may not support the actual schema; preserve the safe SQL path.
          plan = undefined;
        } else {
        const reason = err instanceof Error ? err.message : "Invalid plan";
        previousAttempt = {engine,code: JSON.stringify(plan).slice(0,20000),error:reason};
        if (attempt < maxAttempts) continue;
        yield {stage:"error",error:reason}; return;
        }
      }
    }

    if (engine === "meta") {
      // Fully synchronous and local — nothing to await, nothing that can fail.
      const narrative = deps.buildMetaAnswer();
      yield { stage: "done", narrative, attemptsUsed: attempt };
      return;
    }

    if (engine === "insights") {
      yield { stage: "computing-stats", engine };
      let statsSummary: string;
      try {
        statsSummary = await deps.computeStatsSummary();
      } catch (err) {
        yield {
          stage: "error",
          error: `Couldn't compute dataset statistics: ${err instanceof Error ? err.message : String(err)}`,
        };
        return;
      }

      yield { stage: "running-query" };
      try {
        const narrated = await deps.narrate(question, statsSummary);
        // The narration call is a SEPARATE LLM call from routing — it may
        // have landed on a different provider if fallback kicked in on
        // this step specifically, so this deliberately overwrites the
        // routing provider with whichever one actually wrote the visible text.
        yield {
          stage: "done",
          narrative: narrated.narrative,
          statsSummary,
          provider: narrated.provider,
          attemptsUsed: attempt,
        };
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Narration failed.";
        if (attempt < maxAttempts) {
          previousAttempt = { engine, code: "", error: message };
          continue;
        }
        yield {
          stage: "error",
          error: `Couldn't generate an insight after ${maxAttempts} attempts. Last error: ${message}`,
        };
        return;
      }
    }

    if (engine === "sql") {
      const validation = validateSql(code, csvData);
      if (!validation.valid) {
        const reason = validation.reason ?? "Query was rejected for safety reasons.";
        if (attempt < maxAttempts) {
          previousAttempt = { engine, code, error: reason };
          continue;
        }
        yield {
          stage: "error",
          error: `Couldn't find a safe, working query after ${maxAttempts} attempts. Last issue: ${reason}`,
        };
        return;
      }

      yield { stage: "running-query", sql: validation.sql };
      try {
        const result = await deps.runSql(validation.sql);
        if (plan) {
          yield {stage:"verifying"};
          const verification = verifyPlanResult(plan,csvData,result);
          if (verification.status === "mismatch" || (memoryPlan && verification.status !== "verified")) {
            // Do not display a disagreeing calculation as a successful answer.
            // Do not send source values or the independently computed result in retry feedback.
            yield {stage:"error",verification,error:verification.status==="mismatch"?"The independent calculation disagreed with SQL. No result was published. Try a narrower question or check column types.":"The contextual result could not be independently verified. No result was published.",attemptsUsed:attempt};
            return;
          }
          yield {stage:"done",result,verification,attemptsUsed:attempt};
        } else {
          yield {stage:"done",result,verification:{status:"not_checked",detail:"Free-form SQL was executed but has no independent plan check."},attemptsUsed:attempt};
        }
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Query execution failed.";
        if (attempt < maxAttempts) {
          previousAttempt = { engine, code, error: message };
          continue;
        }
        yield {
          stage: "error",
          error: `Couldn't find a working query after ${maxAttempts} attempts. Last error: ${message}`,
        };
        return;
      }
    } else {
      const validation = validatePythonCode(code);
      if (!validation.valid) {
        const reason = validation.reason ?? "Code was rejected for safety reasons.";
        if (attempt < maxAttempts) {
          previousAttempt = { engine, code, error: reason };
          continue;
        }
        yield {
          stage: "error",
          error: `Couldn't find safe, working Python code after ${maxAttempts} attempts. Last issue: ${reason}`,
        };
        return;
      }

      try {
        if (!deps.isDataFrameLoaded()) {
          yield { stage: "loading-python" };
          await deps.loadDataFrame();
        }
        yield { stage: "running-query" };
        const result = await deps.runPython(code);
        yield { stage: "done", result, verification:{status:"not_checked",detail:"Free-form Python was executed but has no independent plan check."}, attemptsUsed: attempt };
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Python execution failed.";
        if (attempt < maxAttempts) {
          previousAttempt = { engine, code, error: message };
          continue;
        }
        yield {
          stage: "error",
          error: `Couldn't get working Python code after ${maxAttempts} attempts. Last error: ${message}`,
        };
        return;
      }
    }
  }
}
