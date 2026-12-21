<div align="center">

<img src="public/og-image.png" alt="AI Data Analyst Agent — ask your data and see the proof" width="100%" />

# AI Data Analyst Agent

**An agentic analytics engine with structured plans, deterministic execution and independent numerical verification.**

[Live application](https://ai-data-analyst-agent-one.vercel.app/) · [Architecture](#architecture) · [Evaluation](#reproducible-benchmarks) · [Local development](#local-development) · [Testing](#testing)

![React](https://img.shields.io/badge/React-19-087ea4)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6)
![DuckDB](https://img.shields.io/badge/DuckDB-WASM-ffe65b)
![Python](https://img.shields.io/badge/Python-Pyodide-3776ab)
[![License: MIT](https://img.shields.io/badge/License-MIT-22a06b)](LICENSE)

</div>

## Overview

Upload CSV, Excel or JSON data, ask questions in plain English, and explore the results as charts, tables and statistical summaries. Rather than relying on a language model to invent an answer from a sample, the agent turns supported questions into structured analytical plans, validates them against the schema, compiles them to SQL and independently cross-checks the result. More complex questions use validated SQL or Python, executed locally in the browser.

The application includes a **bundled sales dataset** (1,440 rows) for a quick demo without creating an account. The interactive sample charts and SQL examples use precomputed totals and consume no AI quota. Choose a suggested question to edit it, or attach your own file. Sending a question opens the workspace and runs the normal analysis pipeline, which can use model quota. Opening a dataset with an empty prompt skips the question. The file and draft pass between routes in memory.

## Engineering highlights

> Engineered an agentic data analysis system featuring structured analytical planning, deterministic SQL compilation, independent numerical verification for supported queries, self-correction, multi-provider LLM failover, and a reproducible evaluation framework with 397 passing automated tests.

| Evidence | Result |
|---|---:|
| Automated tests | **397 / 397 passed** |
| Offline numerical execution checks | **150 / 150 passed** |
| Structured-plan gold-answer cases | **15 / 15 passed** |
| Natural-language local planner → DuckDB → independent check | **116 / 116 first-attempt correct** (108 synthetic + 8 Iris) |
| Live, single-request AI evaluation (after contract fix) | **5 / 8 correct and independently verified** |
| Controlled semantic / graph ablation (22 numeric + 4 clarification cases) | **26 / 26** full graph, 8 / 26 exact baseline |
| Injected incorrect numerical results blocked | **6 / 6** |
| Additional release cases (wine chemistry, retail, customer join, forecast, anomalies) | **17 / 17 passed** |
| Latest browser smoke test (Groq) | **2 / 2 numeric answers + 1 conversational response** |
| Latest small live retest with format correction | **2/3 first attempt → 3/3 corrected** (4 requests) |

The live run includes three HTTP 502 failures in its denominator. The local-language benchmark covers a deliberately constrained grammar, not unconstrained AI understanding. The fixed-plan benchmark measures calculation correctness. See the [published methodology and live runs](docs/benchmark.md), [release readiness](docs/release-readiness.md), and [recruiter guide](docs/recruiter-guide.md).

## Highlights

| Capability | Implementation |
|---|---|
| Natural-language analysis | SQL, Python, computed insights and local schema answers |
| Structured analytical planning | Versioned JSON plan, schema/type validation, deterministic SQL compilation and conservative SQL recovery |
| Independent numerical verification | A separate JavaScript calculation checks supported plans against real DuckDB results; mismatches block publication |
| Reproducible evaluation | Version-controlled synthetic fixtures, gold answers, offline checks and published live-model outcomes |
| Local analytical planner | Strict schema-aware grammar for unambiguous aggregate questions; zero model calls, fallback to AI for unsupported wording |
| Multi-dataset Analysis Lab | Up to five retained files, inferred key candidates, confirmed many-to-one SQL joins and independent row-level verification |
| Semantic intelligence | Exact and spacing-normalized schema binding; ambiguous business terms, units and aliases require clarification, with no API call |
| Dependent workflows | Dynamic bounded task DAG (up to 12 nodes), nested scalar formulas, dependent aggregate thresholds, shared-subtask reuse, topological validation and exportable verified evidence |
| Session observability | Query-generation attempts, provider-reported token counts, latency, error category, per-answer traces and metrics JSON |
| Self-correcting execution | Up to three attempts with validation and execution feedback |
| Provider resilience | Groq, Gemini, Mistral, Cerebras and Cohere; preferred provider then configured fallbacks |
| Interactive workspace | Resizable schema sidebar, result-aware follow-ups, Stop control and a 90-second analysis deadline |
| Data Studio | Full-file quality scan, previewable cleaning, cleaned CSV export and local grouped aggregations |
| Advanced analytics | Automated descriptive statistics, IQR screening, time-series analysis, validated trend forecasts, HTML reports and versioned workflow replay |
| Dashboard | Filter results, change chart colors, expand charts, inspect distributions and pin views for printing |
| Visualizations | Adaptive bar, line, donut and scalar results; manual chart switching, sortable tables and pagination |
| Transparency | Answer-first interface; opt-in Dev Mode reveals engine/provider, execution timeline, analytical plans, generated code, verification and provenance |
| Data formats | CSV, XLSX, XLS and flat JSON objects; shared normalized execution input |
| Exports | Full-precision result CSV, chart PNG and conversation Markdown |
| Performance | Worker-based computation, lazy workspace/history routes, lazy chart and Excel dependencies |
| Design | Responsive light/dark interface, animated sample dashboard, controlled motion and keyboard-accessible controls |

## Analysis Lab: cross-file and multi-step analysis

Open a dataset, then select **Analysis Lab**. Add up to four additional CSV, Excel or JSON files; the primary and lookup stay loaded when switching views. Select two datasets and explicitly confirm a detected candidate or choose the two key columns. A lookup key must be unique and non-blank; the SQL compiler uses a left join and keeps unmatched primary rows. The JavaScript verifier independently constructs the same relationship from raw parsed strings (including leading zeros). Lookup fields get a `lookup_` prefix.

Try with bundled sales and [region-teams.csv](public/region-teams.csv):

- `Total revenue by lookup_team, highest to lowest`
- `Share of total revenue where lookup_team = 'Alpine' versus total revenue`
- `Difference of maximum revenue versus minimum revenue`

The chat and Lab now construct a dependency graph from supported composite questions. Each node executes against DuckDB and an independently computed result; identical subexpressions are deduplicated. Supported arithmetic is add, difference, product, ratio, share (percentage) and percent_change (difference divided by absolute baseline); count_above and count_below use a verified scalar as their threshold. For example:

- `How many rows have revenue above its average?`
- `What percentage of rows have revenue above its average?`
- `share(count_above(revenue, average revenue), count rows)`
- `difference(count_above(revenue, average revenue), count_below(revenue, average revenue))`

The graph uses a maximum of 12 nodes and six dependency levels, rejects cycles, missing dependencies and grouped scalar operands, and runs in topological order. Invalid steps, zero denominators or numerical disagreements stop downstream execution and prevent publishing a final answer. Chat displays the verified graph and exports evidence in Dev Mode; Analysis Lab also retains the cross-file context. The planner is a bounded deterministic grammar, not unrestricted model-generated autonomy or adaptive replanning. Unsupported ordinary questions still use the existing AI path; unsupported explicit graph expressions receive guidance.

Schema resolution normalizes camelCase, underscores, whitespace and letter case. If “revenue” has only a potential unit-specific match or several candidates such as `gross_revenue_usd` and `net_revenue_eur`, the app asks for the exact field instead of assuming meaning or converting units. No model tokens are consumed on supported local requests or clarifications.

Session observability shows per-provider query-generation attempts, HTTP success, elapsed milliseconds, actual reported input/output tokens when available, and failure categories; optional narration/caption calls are outside this view. Metrics stay in memory and can be exported without questions, prompts or data values. The provider's HTTP success is not the same as semantic answer accuracy.

See [case studies and independent-user pilot protocol](docs/case-studies.md) and [performance evaluation](docs/benchmark.md).

## Explore two files without model credits

Open the bundled dataset with an empty prompt. In **Data preview**, expand **Column statistics** to see missing values, numeric ranges, means, date spans and categorical frequencies. Automatic profiling uses up to 32 non-empty columns.

Under **Join a second dataset**, download and select [region-teams.csv](public/region-teams.csv). Use `region` for both keys. The preview should show 1,440 matches. Applying the join starts a fresh conversation and makes `lookup_team` available for SQL and Python. Each original row stays in the table. Unmatched values are blank. Join keys use exact parsed strings. Blank or duplicate lookup keys are rejected. The join allows up to one million additional cells and a 25 MB normalized output.

For a live model demonstration, ask “Which team generated the most revenue?” Expect Alpine to lead with 361,540.22. Expand **Execution timeline** for observed stages, retries and elapsed time through the result. Optional follow-up captions run separately. Live questions can consume model quota.

## Try the application

1. Open the [live application](https://ai-data-analyst-agent-one.vercel.app/).
2. Launch the workspace and upload a file (up to 25 MB), or select the bundled sales dataset.
3. Ask a question such as **Which region generated the most revenue?**
4. Explore the result by switching its visualization or viewing the underlying table.
5. Enable Dev Mode to inspect the generated SQL or Python, execution timeline, analytical plan, verification, and exportable result provenance. Normal mode shows readable results, charts, explanations and key takeaways without technical metadata.

More demonstration ideas: [demo-script.md](demo-script.md).

## Architecture

```mermaid
flowchart TD
    FILE["CSV / Excel / JSON"] --> PARSE["Client-side parsing + schema"]
    PARSE --> NORMAL["Normalized tabular execution input"]
    NORMAL --> DUCK["DuckDB-WASM"]
    NORMAL --> PY["Pyodide / pandas worker"]
    QUESTION["Natural-language question"] --> CACHE{"Local cache / display tweak?"}
    CACHE -->|Hit| RESULT["Interactive result"]
    CACHE -->|Miss| LOCAL{"Local grammar matches?"}
    LOCAL -->|Exact or normalized| PLAN
    LOCAL -->|Ambiguous| CLARIFY["Ask for exact column"]
    LOCAL -->|Composite| DAG["Build and validate dependency graph"]
    DAG --> PLAN
    LOCAL -->|No| API["Vercel query API"]
    PARSE -->|Selected context| API
    API --> PROVIDERS["Preferred LLM + configured fallback chain"]
    PROVIDERS --> ROUTE{"Engine routing"}
    PROVIDERS --> METRICS["Session request telemetry"]
    ROUTE -->|Structured plan| PLAN["Validate plan and compile SQL"]
    PLAN --> DUCK
    PLAN --> CHECK["Independent JavaScript calculation"]
    DUCK -->|Planned result| VERIFY{"Compare results"}
    CHECK --> VERIFY
    VERIFY -->|Agree| RESULT
    VERIFY -->|Mismatch| BLOCK["Block result"]
    VERIFY -->|Check unavailable| UNCHECKED["Result with verification limitation"]
    UNCHECKED --> RESULT
    ROUTE -->|Free-form SQL| VALIDATE["Validate generated code"]
    ROUTE -->|Python| VALIDATE
    VALIDATE -->|SQL| DUCK
    VALIDATE -->|Python| PY
    VALIDATE -->|Rejected| RETRY["Retry with error context"]
    DUCK -->|Error| RETRY
    PY -->|Error| RETRY
    RETRY --> API
    DUCK -->|Free-form result| RESULT
    PY -->|Result| RESULT
    ROUTE -->|Insights| STATS["Computed DuckDB statistics"]
    DUCK --> STATS
    STATS --> INSIGHT["Insights narration API"]
    INSIGHT --> RESULT
    ROUTE -->|Meta| META["Local schema answer"]
    META --> RESULT
    RESULT --> EXPORT["Chart / table / metric / export"]
```

### Execution engines

- **SQL** — DuckDB-WASM executes analytical queries against the in-browser table.
- **Python** — Pyodide and pandas run statistical computation in a Web Worker.
- **Insights** — computes real statistics and passes them to a model for narration.
- **Meta** — answers schema and capability questions from local dataset metadata.

Code validation and retries improve reliability. Independent verification applies only to supported structured plans and confirms the computation, not whether the model understood the question. Neither heuristic validators nor generated narratives guarantee absolute correctness. Inspect the result and generated query when the answer matters.

### Data and privacy

The uploaded file is parsed and queried locally. AI requests include questions and column names/types; prior questions and retry code may also be sent. By default, sample values, result summaries, detailed execution errors and computed statistics are withheld, and AI result captions are skipped. The session checkbox **Share sample values and results with AI** explicitly enables those additional disclosures (including to fallback providers). Account history is separately opt-in for signed-in users. Questions and schema can themselves contain sensitive information; do not submit confidential data without appropriate authorization. Spreadsheet-facing CSV exports prefix formula-like text with an apostrophe to reduce formula-injection risk; internal analysis values are unchanged.

## Technology stack

| Layer | Tools |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Visualization | Recharts, custom CSS and SVG for the sample preview |
| Parsing | Papa Parse, SheetJS, JSON |
| Analytics | DuckDB-WASM, Pyodide/pandas |
| AI | Provider abstraction with five supported providers |
| Backend / hosting | Vercel serverless API routes |
| Optional persistence | Supabase Auth + row-level-security history |
| Optional quota protection | Upstash Redis rate limiting |
| Quality | Vitest, TypeScript, oxlint |

## Repository structure

```text
src/
  components/       Homepage, workspace, charts and interactive UI
  contexts/         Theme and optional authentication
  hooks/            Dataset, execution and conversation state
  lib/              Parsing, validation, orchestration and export utilities
  pages/            Homepage, analysis workspace and history
  pyodideWorker.ts  Python execution worker
api/
  providers/        LLM provider adapters and failover
  _lib/             Shared API utilities and rate limiting
  generate-*.ts     Query, insights and answer-summary endpoints
public/             Sample dataset, branding and social preview
supabase/           Optional history-table migration
eval/               Live model evaluation suite
```

## Local development

Use a recent Node.js version compatible with the installed Vite version and npm.

```bash
git clone https://github.com/Zephyrex21/ai-data-analyst-agent.git
cd ai-data-analyst-agent
npm ci
npm run dev
```

This starts the frontend and its sample preview. To run the AI API endpoints locally, copy the environment template and use Vercel CLI:

```bash
cp .env.local.example .env.local
npx vercel dev
```

On Windows PowerShell, use `Copy-Item .env.local.example .env.local` instead of `cp` if preferred.

### Environment variables

At least one provider key is required for live AI analysis; unconfigured providers are skipped.

| Variable | Purpose |
|---|---|
| `GROQ_API_KEY` | Groq (default preferred provider) |
| `GEMINI_API_KEY` | Gemini |
| `MISTRAL_API_KEY` | Mistral |
| `CEREBRAS_API_KEY` | Cerebras |
| `COHERE_API_KEY` | Cohere |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Optional Google login and history |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional shared API rate limiter |

Keep provider keys and Redis credentials server-side. Never commit real credentials. Provider plans and quotas may change; configure only providers and plans you intend to use.

## Homepage advanced capability showcase

The section directly after the hero highlights five flagship engineering differentiators: **verified task graphs, semantic intelligence, contextual analytical memory, multi-dataset analysis, and result provenance**. Each theme-aware preview launches a relevant synthetic example. Proactive insights, forecasting, anomaly screening, statistics, reports and data preparation remain available inside the workspace; reproducible evaluation is documented in [the public benchmark methodology](docs/ablation.md).

### Contextual analytical memory

After a verified aggregate, try `Same but average`, `Same but by region`, `Same but overall`, or `Same again`. The session-local planner reuses the immediately preceding verified plan, preserves its filters and metric (except explicitly requested operation changes), validates the revised plan and runs DuckDB plus independent verification. It never falls back to a provider for these commands; an incompatible or unverified context asks for clarification. Memory is cleared on dataset replacement or session reset. General conversational questions still use the existing provider path.

### Proactive insights and evidence

On upload, the workspace automatically profiles up to four numeric columns over all parsed records (up to 25,000 rows), surfacing missing/invalid values, IQR flags or observed ranges. These are descriptive findings, not conclusions about causation or errors. Larger datasets can be profiled explicitly in Advanced Analysis.

Every completed calculation offers a local evidence JSON export with the SHA-256 of ordered parsed data, schema, result preview (up to 20 rows), code, plan, verification status, context lineage and execution steps where available. Analysis Lab exports include both participating dataset fingerprints and confirmed relationship. A fingerprint is not a signature or proof of correct interpretation. Exports contain potentially sensitive result data; they are generated locally and are never automatically uploaded.

See the [technical case study and recruiter walkthrough](docs/case-studies.md) and [regression audit](docs/regression-audit.md).

## Data Studio

Open Data Studio from the workspace toolbar after loading a file.

- **Inspect quality** scans the parsed records for missing cells, exact duplicate rows, surrounding whitespace and invalid entries in inferred numeric columns.
- **Prepare data** previews optional whitespace trimming, duplicate removal and missing-value filtering before generating a new CSV. Fully blank rows are excluded for compatibility with CSV ingestion. Download the result or apply it to start a fresh analysis session. The original file is never modified.
- **Grouped analysis** computes row counts, sums, means, minima and maxima across all parsed rows, without contacting an AI provider. Missing or nonnumeric measurements are excluded from numeric aggregations. Empty groups remain visible, and the tool rejects more than 200 groups rather than silently truncating. Export the summary or add its table to the dashboard. Charts are available for up to 25 groups with valid measurements.

All three operations run in the browser. Numeric aggregation uses JavaScript floating-point arithmetic. Quality and cleaning operate on parsed cells, so they do not repair malformed source file syntax. CSV downloads preserve cell contents, including text that spreadsheet software may interpret as formulas.

### Advanced analysis and reproducible workflows

In Data Studio, select **Advanced analysis**. Choose a measurement, optionally select a date column, and run the analysis. The deterministic pipeline executes entirely in the browser and does not consume model quota.

| Capability | Method and limits |
| --- | --- |
| Descriptive statistics | Count, missing and invalid values, mean, sample standard deviation, min/max, Q1/median/Q3. Profiles the selected measurement and up to 32 columns in total; flags omitted numeric columns. |
| Outlier screening | Tukey's 1.5-IQR fences with one-based parsed record positions. A minimum of four valid observations is required. Zero IQR uses the shared quartile as both fences and warns about the degenerate distribution. Reports the full count and first 200 flagged records. |
| Time series | Strict ISO calendar dates (YYYY-MM-DD), UTC daily, Monday-start weekly or monthly buckets; sum or mean; invalid rows and missing periods reported. A limit of 2,000 observed buckets prevents oversized charts. |
| Forecasting | Linear least-squares extrapolation, 1–12 periods ahead, requiring at least five contiguous observations. Compare chronological holdout MAE against a last-value baseline; the displayed forecast is fitted on all available periods. Forecast values are shown separately from observations. |
| Analytical report | Download a standalone printable HTML report containing statistics, flagged records, historical and forecast values, holdout errors, methods and dataset identity. |
| Replay | Export a versioned JSON recipe with measurement, date, aggregation, frequency, horizon and SHA-256 of the ordered parsed schema and records. Import it in Advanced analysis to recompute the same report. A different dataset or unsupported recipe version is rejected. No raw dataset rows or executable code are included in the recipe. |

Forecasts are exploratory point estimates, without prediction intervals, seasonality modeling or causal claims. Compare the reported error before using results. Outlier flags are candidates for inspection; they never automatically delete rows. HTML report downloads include analytical values and should be handled as potentially sensitive data.

For browser regression testing, start the built site with `npm run preview`, install Chromium with `npx playwright install chromium`, and run `node eval/advanced.cjs`. Set `CHROME_BIN` for an existing Chromium or `EVAL_BASE_URL` for another running frontend. This check blocks AI requests and verifies CSV and JSON analysis, forecasts, outlier flags, report download, recipe replay and dashboard integration.

For a quick reproducibility check, select the bundled sales dataset, run daily analysis for revenue, export the workflow, refresh and reopen the sample data, then replay the JSON. Replaying requires the same ordered parsed records; a cleaned or reordered dataset has a different fingerprint.

## Exploring results

Drag the sidebar divider or use the arrow keys while it has focus. Double-click to reset its width. Stop cancels the current browser request. A provider may still bill work it already received.

Filter a result before pinning it to the dashboard. A histogram uses the first numeric field and a scatter plot uses the first two. Pins capture the current result subset and clear when you replace the dataset or refresh. Use the browser print dialog to save the dashboard as a PDF. Use data export for full tables that extend beyond the visible page.

## Testing

```bash
npm test           # offline unit and mocked integration tests
npm run lint       # lint checks
npm run build      # TypeScript + Vite production build
npm run test:watch # iterative test development
```

### Live workspace checks

The [browser evaluation](eval-set.md) uses synthetic CSV, JSON and Excel files. In a 13-question run against the production API, all seven numerical answers matched the fixtures. Four conversational and schema requests received relevant responses. Two unsupported questions were declined but displayed as failures. The revised workspace presents those replies as guidance and passed a replay of all 13 cases.

### Offline numerical benchmark

Run `npm run benchmark` from the repository root. **150 of 150 numerical checks passed** using the 1,440 bundled sales rows. The benchmark executes 25 fixed DuckDB-WASM queries covering every combination of all or individual products and regions. An independent JavaScript calculation checks record count, units sold, total revenue, minimum and maximum transaction revenue in cents, and distinct dates. This measures fixed-query execution on one dataset. Live model accuracy, generated query quality and Python execution remain separate evaluations.

Coverage includes file parsing, schema and code validation, self-correction orchestration, provider failover, chart selection, exports, workspace controls, sample-data accuracy and theme behavior. The separate `npm run eval` suite makes real model calls and may consume API quota; see [eval-set.md](eval-set.md).

## Deployment

Import this repository into Vercel and configure at least one model provider key. Optional authentication requires applying the included Supabase migration and configuring Google OAuth. Optional shared rate limiting requires Upstash credentials. Preview deployments are useful for reviewing UI changes before updating production.

## Structured planning and independent verification

Supported analytical questions now use a versioned JSON plan (one metric, optional groups, AND filters, ranking and explicit result limit) instead of arbitrary generated SQL. The model returns a plan in the same API call; the browser validates column names, operations and types, then deterministically compiles it. If the provider ignores the plan contract, a strict parser recovers simple aggregate SQL into the same typed plan; complex SQL stays on the original unverified path. The workspace labels recovered plans. A separate JavaScript implementation calculates the same operation directly from the parsed rows and compares its labels, shape and numeric values with the real DuckDB result. A mismatch blocks publishing that answer. The workspace exposes the plan, execution timeline, verification status, and compiled SQL in Developer Mode; reports retain the plan and verification evidence.

The check tests arithmetic and grouping **for the interpreted plan**, not whether the model understood the user's intent. Complex SQL/Python questions still work but are explicitly marked not independently verified. Unsupported precision, non-ISO dates and excessive group cardinality also prevent a verified badge. The numerical comparison uses a relative tolerance of 1e-10 and an absolute tolerance of 1e-9 (counts and group labels are exact). No additional AI calls or raw-data sharing are needed for verification.

### Reproducible benchmarks

- `npm run benchmark`: 150 deterministic DuckDB numerical checks on bundled sales data (no model).
- `npm run benchmark:ablation`: controlled component comparison with 22 numerical questions on previously unused Wine chemistry data and four semantic clarification cases; independently generated Python gold answers. See [ablation methodology and results](docs/ablation.md).
- `npm run benchmark:llm-ablation -- --dry-run`: no-cost inspection of the opt-in same-model comparison harness. Live runs require a personal key and explicit request budget; none were performed in this release.
- `npm run benchmark:accuracy`: 116 question-to-answer evaluations across six synthetic domains and the real Iris dataset; 116/116 first attempt, no model calls.
- `npm run benchmark:plans`: 15 fixed, manually specified gold-answer cases across synthetic sales, school and inventory datasets, using the plan compiler, real DuckDB-WASM and independent calculation (no model).
- `BENCH_LIMIT=8 npm run benchmark:ai`: opt-in live test of actual AI-generated structured plans against the same gold answers. One API request per case, synthetic schema only, no captions or retries by default (set `BENCH_CORRECT=1` to measure a single malformed-format compatibility retry); provider failover may use additional upstream calls. Set `BENCH_URL`, `BENCH_PROVIDER`, and `BENCH_OUTPUT` to choose endpoint, provider, and JSON report path. Requires Node 24+. API errors, incorrect plans, and non-plan responses count as failures; rate limiting stops the run. This assesses the supported plan subset, not arbitrary SQL/Python model accuracy.

See [benchmark methodology and published results](docs/benchmark.md) for scope and reproducibility. The initial live run returned no structured plans (0/8); after improving the contract, 5/8 live cases were correct and independently verified, with three HTTP 502 failures. The browser now performs one compatibility retry only for explicitly malformed model responses; this was not included in the one-request benchmark. A later three-case production retest with correction enabled achieved 2/3 first-attempt and 3/3 final correctness (four API requests). This is encouraging but not statistically sufficient to establish a 90% general live-model success rate.

## Security and performance hardening

- Input bounds: 128 KiB maximum API body, 2,000-character question, bounded conversation context and 20,000-character generated code.
- Provider calls abort on timeout; fallback attempts share a 45-second budget. Error logs omit provider response bodies and IP values.
- SQL and Python results are bounded; Python is loaded on demand. Automatic correlations cover the first 12 numeric columns (request a focused analysis for other relationships).
- Regression checks: `npm test`, `npm run benchmark`, `npm audit --omit=dev`, and `python -B eval/python_policy.py` with pandas and NumPy installed.

## Limitations

- Chat uses one active table; Analysis Lab retains up to five datasets and queries one primary/lookup pair at a time with unique lookup keys. Many-to-many joins, composite keys, unrestricted autonomous task graphs and arbitrary cross-file SQL are unsupported.
- Excel uses the first sheet; JSON requires a top-level array of objects. Uploads are limited to 25 MB, 512 columns and 2 million cells. Excel values use stored precision, not display formatting.
- Results depend on the uploaded file's quality, schema inference and generated analysis code.
- The SQL token policy restricts tables and functions, clamps the outer result to 5,000 rows, and disables DuckDB external access after loading. The Python AST policy restricts imports, operations and attributes, and each run uses a clean namespace and copied dataframe. Neither policy is a formally isolated sandbox; hostile code requires stronger isolation.
- Python initializes only when requested. Initial WASM downloads may take time; third-party provider and CDN availability affect live use.
- History is not saved unless signed-in users explicitly enable saving. Optional signed-in history stores questions, code and summaries rather than the full dataset.
- Free-tier availability and hosting costs depend on provider limits and deployment configuration.

## Additional documentation

- [File formats](README_FILE_FORMATS.md)
- [Optional authentication setup](README_AUTH_SETUP.md)
- [Rate limiting](README_RATE_LIMITING.md)
- [Engineering journal](ENGINEERING_JOURNAL.md)
- [Evaluation set](eval-set.md)

## Author

**Saurabh Raj Shekhar** — CSDS undergraduate, NSUT

[GitHub](https://github.com/Zephyrex21) · [Portfolio](https://saurabhraj.is-a.dev/) · [LinkedIn](https://www.linkedin.com/in/saurabh-raj-shekhar/)

Released under the [MIT License](LICENSE).
