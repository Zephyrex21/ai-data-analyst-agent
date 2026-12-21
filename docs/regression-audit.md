# Context, discovery and provenance regression audit

Release scope: single-dataset contextual plans, automatic insights, evidence JSON, guided multi-dataset example, and homepage showcase. All tests below are offline; no paid/shared LLM requests.

| Check | Result |
|---|---|
| TypeScript and production build | Pass |
| Lint | Pass |
| Automated tests | 391/391 passed; includes real DuckDB-WASM contextual and join integration |
| Numerical execution | 150/150 checks |
| Structured plan benchmark | 15/15 |
| Deterministic language-to-SQL benchmark | 116/116 |
| Semantic/task graph ablation | 26/26 correct outcomes; 6/6 injected numeric faults blocked |
| Contextual integration | 180 → 90 with retained filter; actual DuckDB-WASM and independent check; zero model calls |
| Relation integration | Four matched sales records; grouped lookup totals 180, 80, 45 |
| Proactive insight workload | 25,000 rows × four numeric columns exercised; larger input skipped |

## Risks reviewed and mitigations

- **Stale or ambiguous context:** only the immediately preceding verified aggregate is accepted for explicit follow-up commands. Unknown/ambiguous groups, unsupported changes and unverified prior results fail closed; contextual commands cannot use the answer cache or AI fallback.
- **Filter preservation:** source plan cloned; contextual changes revalidate against the active schema and preserve filters. Results requiring an unavailable independent check are withheld.
- **Privacy:** no new backend endpoint or data transfer; memory lives in the existing session. Dataset replacement resets conversation and local cache. Export is explicit and local, with a warning about analysis details. Existing opt-in external context sharing is unchanged.
- **Provenance:** SHA-256 over ordered parsed records, cached per dataset object on demand; export records the actual engine and verification status, contextual/source turn and bounded preview. Join evidence identifies the two selected sources. It does not cryptographically sign results or establish semantic correctness.
- **Performance:** automatic profiling is capped at 100,000 numeric cells (four columns × 25,000 rows); findings capped at four. Hashing runs only on export and is reused within the dataset object. No model quota required for the supported demo.
- **UI:** responsive showcase and reduced-motion styles retained, semantic buttons and explicit links; no main-hero redesign.

## Scope limitations

No external penetration test, dependency vulnerability service check, independent usability study or fresh live LLM benchmark was performed. The environment's Chromium launcher has no installed browser binary, so the newly added Playwright smoke test could not be run locally. Component tests and actual DuckDB-WASM integrations are separate from browser end-to-end coverage. Build output retains the existing Pyodide browser-externalization warnings. Performance tests exercise bounded work and do not establish browser P95 latency or a Lighthouse score.
