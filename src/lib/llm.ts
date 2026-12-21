import { category, type RequestMetric, type ProviderAttempt } from "./telemetry";
import { PLAN_VERSION, recoverPlanFromSql, type AnalysisPlan } from "./analysisPlan";
import { isProviderId, DEFAULT_PROVIDER, type ProviderId } from "./providers";

export class LlmError extends Error {}
export class DatasetGuidance extends LlmError {}

export type Engine = "sql" | "python" | "insights" | "meta";

export interface PreviousAttempt {
  engine: Engine;
  code: string;
  error: string;
}

export interface HistoryTurn {
  question: string;
  engine: Engine;
  code: string;
  resultSummary: string;
}

export interface GeneratedQuery {
  plan?: AnalysisPlan;
  planSource?: "model" | "sql_recovery";
  engine: Engine;
  code: string;
  /** Which provider actually answered — may differ from what was requested if server-side fallback (Phase 30) kicked in. */
  provider: ProviderId;
}

interface GenerateQueryResponse {
  telemetry?: ProviderAttempt[];
  plan?: AnalysisPlan;
  planSource?: "model" | "sql_recovery";
  reason?: string;
  engine?: string;
  code?: string;
  error?: string;
  provider?: string;
}

export async function generateQuery(
  question: string,
  schemaDescription: string,
  previousAttempt?: PreviousAttempt | null,
  history?: HistoryTurn[],
  provider?: string,
  signal?: AbortSignal,
  allowPlan = true,
  onMetric?: (metric:RequestMetric)=>void
): Promise<GeneratedQuery> {
  let res: Response;
  const started=performance.now();
  const report=(status:number,reason?:string,attempts:ProviderAttempt[]=[])=>onMetric?.({requested:provider??DEFAULT_PROVIDER,ms:Math.round(performance.now()-started),status,category:category(status,reason),attempts});
  try {
    res = await fetch("/api/generate-query", {
      signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        planVersion: allowPlan ? PLAN_VERSION : undefined,
        schemaDescription,
        previousAttempt: previousAttempt ?? null,
        history: history ?? [],
        provider,
      }),
    });
  } catch {
    report(0);
    throw new LlmError(
      "Couldn't reach the server. If you're running locally, make sure you started this with `vercel dev`, not `npm run dev` — plain Vite doesn't run the /api function."
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    report(res.status,"invalid_model_response");
    throw new LlmError(
      "Got a non-JSON response from /api/generate-query — the API route isn't actually running. " +
        "If you're developing locally, this almost always means you started the app with `npm run dev` " +
        "instead of `vercel dev`. Plain Vite doesn't serve the /api function and silently falls back to " +
        "the HTML page instead. Stop the current server and run `vercel dev`."
    );
  }

  let data: GenerateQueryResponse;
  try {
    data = await res.json();
  } catch {
    report(res.status,"invalid_model_response");
    throw new LlmError("Server returned a response that claimed to be JSON but wasn't.");
  }

  report(res.status,data?.reason,Array.isArray(data?.telemetry)?data.telemetry:[]);
  if (!res.ok && data?.reason === "invalid_model_response" && allowPlan && !signal?.aborted) {
    // One compatibility retry for an explicitly malformed model response; no retry for rate limits or outages.
    return generateQuery(question,schemaDescription,previousAttempt,history,provider,signal,false,onMetric);
  }
  if (res.ok && data.error && (data.reason === "off_topic" || data.reason === "unavailable")) {
    throw new DatasetGuidance(data.error);
  }
  if (!res.ok || data.error) {
    throw new LlmError(data.error ?? `Request failed (${res.status}).`);
  }
  if (data.engine !== "sql" && data.engine !== "python" && data.engine !== "insights" && data.engine !== "meta") {
    throw new LlmError(`Server returned an unrecognized engine: ${data.engine}.`);
  }
  // Only sql/python need actual code — insights and meta run no code at all.
  if (data.engine !== "insights" && data.engine !== "meta" && !data.code && !(data.engine === "sql" && data.plan)) {
    throw new LlmError("Server didn't return any code.");
  }
  const recovered = data.engine === "sql" && !data.plan && data.code ? recoverPlanFromSql(data.code) : null;
  return {
    engine: data.engine,
    code: data.code ?? "",
    plan: data.plan ?? recovered ?? undefined, planSource: data.planSource ?? (recovered ? "sql_recovery" : undefined),
    provider: isProviderId(data.provider) ? data.provider : DEFAULT_PROVIDER,
  };
}

interface GenerateInsightResponse {
  narrative?: string;
  error?: string;
  provider?: string;
}

export interface GeneratedInsight {
  narrative: string;
  provider: ProviderId;
}

export async function generateInsight(
  question: string,
  statsSummary: string,
  provider?: string,
  signal?: AbortSignal
): Promise<GeneratedInsight> {
  let res: Response;
  try {
    res = await fetch("/api/generate-insights", {
      signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, statsSummary, provider }),
    });
  } catch {
    throw new LlmError(
      "Couldn't reach the server. If you're running locally, make sure you started this with `vercel dev`, not `npm run dev` — plain Vite doesn't run the /api function."
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new LlmError(
      "Got a non-JSON response from /api/generate-insights — the API route isn't actually running. " +
        "Make sure you started this with `vercel dev`, not `npm run dev`."
    );
  }

  let data: GenerateInsightResponse;
  try {
    data = await res.json();
  } catch {
    throw new LlmError("Server returned a response that claimed to be JSON but wasn't.");
  }

  if (!res.ok || data.error) {
    throw new LlmError(data.error ?? `Request failed (${res.status}).`);
  }
  if (!data.narrative) {
    throw new LlmError("Server didn't return a narrative.");
  }
  return {
    narrative: data.narrative,
    provider: isProviderId(data.provider) ? data.provider : DEFAULT_PROVIDER,
  };
}

interface GenerateAnswerSummaryResponse {
  summary?: string;
  error?: string;
  provider?: string;
}

// Deliberately swallows every failure and returns null instead of throwing.
// This is a cosmetic caption under an already-successful answer — a flaky
// provider, a bad JSON parse, or a network hiccup here should never surface
// as an error to the user or block the real result they already have.
export async function generateAnswerSummary(
  question: string,
  resultSummary: string,
  provider?: string
): Promise<string | null> {
  try {
    const res = await fetch("/api/generate-answer-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, resultSummary, provider }),
    });

    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) return null;

    const data: GenerateAnswerSummaryResponse = await res.json();
    if (!res.ok || data.error || !data.summary) return null;

    return data.summary;
  } catch {
    return null;
  }
}
