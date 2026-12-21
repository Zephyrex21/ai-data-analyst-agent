# Semantic planning and task-graph component ablation

## Research question

Does schema-aware resolution plus a typed dependency graph improve the coverage of a deterministic local analytical pipeline without accepting incorrect numerical results?

## Protocol

- Dataset: UCI Wine chemistry, 178 records, 13 numeric features plus cultivar. Bundled copy from scikit-learn with [attribution](../sample-data/wine-chemistry.LICENSE.md); this dataset was not in the earlier 116-question evaluation.
- Fixed evaluation: 22 numerical cases and four synthetic ambiguity cases. The numerical categories are exact, spacing-normalized, and composite/dependent tasks. Clarification is the expected outcome for ambiguous schema meanings.
- Gold oracle: [Python standard-library CSV/statistics implementation](../eval/ablation-gold.py) writes [the answer sheet](../eval/ablation-gold.json). Neither the SQL compiler nor JavaScript verifier generates gold answers.
- Comparison: [frozen exact-column aggregate parser from the previous release](../eval/baseline-local-planner.ts), semantic aggregate-only parser, and semantic parser plus dependency graph. All numerical variants execute actual DuckDB-WASM and independently verify calculations. Unsupported is counted as failure, not omitted from denominator.
- Reproduce: Node 24+, `npm ci`, `npm run benchmark:ablation`. Set BENCH_OUTPUT to save the full JSON. Regenerate gold with `python eval/ablation-gold.py`.
- No paid API calls, no prompt-based model comparison in this offline study. These developer-authored cases were selected to exercise the supported grammar; not a blind independent-human benchmark.

## Results (21 December 2026)

| Variant | Correct outcome | Unsupported | Incorrect | Errors |
|---|---:|---:|---:|---:|
| Exact aggregate-only baseline | 8/26 (30.77%) | 18 | 0 | 0 |
| Semantic aggregate-only | 17/26 (65.38%) | 9 | 0 | 0 |
| Semantic + verified task graph | 26/26 (100%) | 0 | 0 | 0 |

The full system answered **22/22 numerical cases** and correctly requested clarification in **4/4 ambiguous cases**. Coverage improved by 18 cases compared with the restricted original parser. These baselines intentionally isolate parser/planner components, not the complete previous application or an actual LLM.

### Numerical verifier fault injection

Six actual DuckDB aggregate results were deliberately corrupted by adding one to the first scalar before publication. In every case the unverified result was wrong compared with the independent gold oracle; the verified execution refused to publish **6/6**. This is a controlled fault test, not an estimate of real error frequency. Verification validates computation, not the semantic interpretation of an arbitrary model-generated plan.

[Raw results including each case, outcome, dependency count and latency](benchmark-results/2026-12-21-ablation.json). Times exclude dataset loading/WASM initialization; they are diagnostic and not browser end-to-end latency.

## Live same-model comparison (opt-in, not yet run)

`npm run benchmark:llm-ablation -- --dry-run` checks the request budget without contacting a provider. To run live, set a **personal** GROQ_API_KEY through your shell/secret manager and explicitly set BENCH_LIVE=1, BENCH_LIMIT=1..4 and BENCH_BUDGET between 3× and 4× the case limit. For example:

```bash
BENCH_LIVE=1 BENCH_LIMIT=2 BENCH_BUDGET=8 BENCH_OUTPUT=llm-ablation.json npm run benchmark:llm-ablation
```

This harness compares direct model arithmetic, validated raw SQL, structured plan execution, a bounded correction on technical failure, and publication after independent verification. Uses the same model and complete synthetic dataset context for each configuration; no raw customer files, provider fallback or shared deployment keys. Token and latency metadata are recorded when available. The gold answer never triggers retries. Rate limits stop requests and the explicit budget caps cost. No live scores are claimed for this protocol yet.

The previous published production live retest (2/3 first attempt → 3/3 corrected, four requests) is separate evidence. See [benchmark methodology](benchmark.md).
