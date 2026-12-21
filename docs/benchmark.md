# Analytical benchmark methodology

The fixed suite in [eval/plan-cases.mjs](../eval/plan-cases.mjs) defines 15 synthetic cases, covering totals, average, min/max, counts, distinct counts, missing values, filtering, grouped ranking and empty results. Expected result matrices are manually specified; no gold answer is generated from the code under test.

## Offline
Run `npm ci` and `npm run benchmark:plans` with Node 24+. The gold plan is compiled and executed in actual DuckDB-WASM, and independently evaluated in JavaScript. Both must match the expected matrix. This is a **calculation and execution benchmark, not AI accuracy**.

## Live
Run `BENCH_LIMIT=8 BENCH_PROVIDER=groq BENCH_OUTPUT=benchmark-result.json npm run benchmark:ai`. Set the limit to 15 to cover the entire suite. The default endpoint is the public deployment; use BENCH_URL for a compatible local or preview API. Each API request contains only synthetic column names/types and the question, not fixture values. The live API must return a supported plan, either directly emitted by the model or recovered from simple SQL by the strict parser. The report separates native and recovered plans. No free-form model code is executed by this benchmark. The returned plan is validated, executed against the fixed fixture and cross-checked against independent results and the gold matrix.

Accuracy is correct cases divided by attempted cases (including errors, no-plan outputs, and incorrect answers). Requested and attempted counts are separate; the runner stops at HTTP 429. Report records actual answering provider where available, verification status, expected/observed values, and elapsed time. Provider selection is a preference; automatic fallback can change the actual model. Code and data are version-controlled; live responses and free-tier availability are nondeterministic.

## Scope
This suite covers the version-1 single-aggregate plan subset only. It cannot establish performance on arbitrary Python, complex SQL, general conversation, forecasting, or real customer datasets. A numerical check confirms execution of the interpreted plan, not semantic correctness. Gold-answer comparison measures the latter on these specific questions. Never generalize the score to all questions.

## Published runs

- [Initial live run](benchmark-results/2026-12-21-initial.json): 0/8 structured plans; all eight returned non-plan responses. This revealed an instruction-adherence issue rather than establishing wrong numerical answers. The follow-up implementation strengthens the prompt and adds conservative SQL recovery.
- [Retest after the contract fix](benchmark-results/2026-12-21-retest.json): 5/8 (62.5%) correct and independently verified; all five successful plans were native model outputs, while three requests failed with HTTP 502. No retry or answer caption was used. The successful outputs all agreed with the gold answer; API failures remain failures in the denominator. The application subsequently added a one-time compatibility retry for explicitly malformed response formats (not measured in these one-request benchmarks).
