import type { ProviderAttempt, Usage } from "../../src/lib/telemetry";
import { callGroq, GROQ_LABEL } from "./groq";
import { callGemini, GEMINI_LABEL } from "./gemini";
import { callMistral, MISTRAL_LABEL } from "./mistral";
import { callCerebras, CEREBRAS_LABEL } from "./cerebras";
import { callCohere, COHERE_LABEL } from "./cohere";
import { ProviderError, type ProviderId, type ProviderConfig } from "./types";

export { ProviderError } from "./types";
export type { ProviderId } from "./types";

// Single source of truth for which providers exist server-side. The
// client-side mirror of the id/label/tag triples (for the selector UI)
// lives in src/lib/providers.ts — keep the two in sync if a provider is
// added/removed here.
export const PROVIDERS: Record<ProviderId, ProviderConfig> = {
  groq: { label: GROQ_LABEL, envKey: "GROQ_API_KEY", call: callGroq },
  gemini: { label: GEMINI_LABEL, envKey: "GEMINI_API_KEY", call: callGemini },
  mistral: { label: MISTRAL_LABEL, envKey: "MISTRAL_API_KEY", call: callMistral },
  cerebras: { label: CEREBRAS_LABEL, envKey: "CEREBRAS_API_KEY", call: callCerebras },
  cohere: { label: COHERE_LABEL, envKey: "COHERE_API_KEY", call: callCohere },
};

export const DEFAULT_PROVIDER: ProviderId = "groq";

// Order the automatic failover cascades through when the preferred
// provider fails — roughly by capability/speed/free-tier generosity, with
// Cohere deliberately last given its much lower monthly-call cap (~1,000/mo
// vs. the others' per-minute/per-day windows).
export const FALLBACK_ORDER: ProviderId[] = ["groq", "gemini", "mistral", "cerebras", "cohere"];

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && (FALLBACK_ORDER as string[]).includes(value);
}

const PROVIDER_TIMEOUT_MS = 15_000;

async function withTimeout<T>(call: (signal: AbortSignal) => Promise<T>, ms: number, parent?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  parent?.addEventListener("abort", onAbort, { once: true });
  if (parent?.aborted) controller.abort();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      call(controller.signal),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(new ProviderError("Provider timed out.", 504)); }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    parent?.removeEventListener("abort", onAbort);
  }
}

export interface FallbackResult {
  raw: string;
  /** Which provider actually produced the answer — may differ from what was requested. */
  providerUsed: ProviderId;
  attempted: ProviderId[];
  telemetry: ProviderAttempt[];
}

/**
 * Tries the preferred provider first, then cascades through the rest of
 * FALLBACK_ORDER on ANY failure — a rate limit, a server error, a timeout,
 * an empty/malformed response — skipping any provider whose API key isn't
 * configured on this deployment. Only throws once every configured
 * provider has been tried and failed, so a single busy provider no longer
 * means "server busy" as long as at least one other is available.
 */
export async function callWithFallback(
  preferredProvider: ProviderId,
  systemPrompt: string,
  userPrompt: string,
  log: (event: string, data?: Record<string, unknown>) => void,
  signal?: AbortSignal
): Promise<FallbackResult> {
  const order = [preferredProvider, ...FALLBACK_ORDER.filter((id) => id !== preferredProvider)];
  const configured = order.filter((id) => Boolean(process.env[PROVIDERS[id].envKey]));

  if (configured.length === 0) {
    throw new ProviderError(
      `Server has no AI provider configured. Add at least one of: ${order
        .map((id) => PROVIDERS[id].envKey)
        .join(", ")}.`,
      500
    );
  }

  const attempted: ProviderId[] = [];
  const telemetry:ProviderAttempt[]=[];

  const deadline = Date.now() + 45000;
  for (const id of configured) {
    if (signal?.aborted || Date.now() >= deadline) break;
    attempted.push(id);
    const apiKey = process.env[PROVIDERS[id].envKey] as string;
    const started=Date.now();
    let usage:Usage={inputTokens:null,outputTokens:null};
    try {
      const raw = await withTimeout(attemptSignal => PROVIDERS[id].call(apiKey, systemPrompt, userPrompt, attemptSignal, value=>{usage=value;}), Math.min(PROVIDER_TIMEOUT_MS, deadline-Date.now()), signal);
      if (typeof raw !== "string" || !raw.trim()) throw new ProviderError("Empty response.", 502);
      if (id !== preferredProvider) {
        log("provider_fallback_succeeded", { preferred: preferredProvider, actual: id, attempted });
      }
      telemetry.push({provider:id,ms:Date.now()-started,status:200,...usage});
      return { raw, providerUsed: id, attempted, telemetry };
    } catch (err) {
      telemetry.push({provider:id,ms:Date.now()-started,status:err instanceof ProviderError?err.status:502,...usage});
      log("provider_attempt_failed", {
        provider: id,
        status: err instanceof ProviderError ? err.status : 502,
      });
      // Deliberately no special-casing here — every failure mode (rate
      // limit, 5xx, timeout, empty response) is treated as "try the next
      // provider," since the whole point of this loop is resilience
      // against any single provider being unavailable.
    }
  }

  const triedCount = attempted.length;
  const failure = new ProviderError(
    triedCount > 1
      ? `All ${triedCount} configured AI providers are busy right now — please try again in a moment.`
      : "The demo is popular right now — please try again in a moment.",
    telemetry.length && telemetry.every(t=>t.status===429)?429:telemetry.length && telemetry.every(t=>t.status===504)?504:502
  );
  failure.attempts=telemetry;
  throw failure;
}
