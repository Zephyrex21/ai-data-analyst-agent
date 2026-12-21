# Recruiter demonstration & engineering interview guide

**Project:** AI Data Analyst Agent · Saurabh Raj Shekhar · NSUT CSDS

[Try the public application](https://ai-data-analyst-agent-one.vercel.app/) · [Source](https://github.com/Zephyrex21/ai-data-analyst-agent)

## Resume bullet

Engineered an agentic data analysis system with schema-aware analytical planning, deterministic SQL compilation, independent numerical verification, context-preserving follow-up queries, verified multi-step task graphs and multi-provider LLM failover; validated execution using 397 automated tests and reproducible offline and live benchmarks.

## Architecture to explain

```mermaid
flowchart TD
    A[Upload CSV / Excel / JSON] --> B[Client-side parsing and schema]
    B --> C[Question and session context]
    C --> D{Supported local grammar?}
    D -->|Ambiguous| E[Ask for clarification]
    D -->|Yes| F[Typed plan or dependency graph]
    D -->|No| G[Provider routing and fallback]
    G --> H[Validate structured plan or code]
    H --> F
    H --> I[Validated free-form SQL or Python]
    F --> J[Deterministic SQL compiler]
    J --> K[DuckDB-WASM execution]
    F --> L[Independent JS calculation]
    K --> M{Numerical agreement?}
    L --> M
    M -->|No| N[Withhold result]
    M -->|Yes| O[Answer and optional evidence]
    I --> P[Browser execution with limits]
    P --> Q[Result with verification status]
```

## 90-second screen recording guide

Record the actual live product at 1920×1080. Disable personal notifications and use only the provided synthetic datasets. Do not simulate a provider result.

| Time | On-screen action | Narration |
| --- | --- | --- |
| 0–12s | Homepage hero and flagship showcase | “LLMs can produce plausible but incorrect numbers. I built an analyst that executes calculations rather than merely guessing.” |
| 12–32s | Analytical memory → example; total 180, then Same but average → 90 | “A supported follow-up retains the region filter and recomputes the answer locally.” |
| 32–48s | Enable Dev Mode; expand plan, verification, provenance | “Typed plans compile to SQL; a separate calculation independently checks the result. Evidence can be exported.” |
| 48–65s | Verified task graphs example | “Dependent calculations are executed in order. This example verifies the average, count and percentage.” |
| 65–78s | Multi-dataset example; confirm relationship | “The system requires a confirmed, unique lookup key and preserves unmatched primary rows.” |
| 78–90s | README evidence table and project links | “The project ships with reproducible offline benchmarks and separately reported live-model results. Numerical verification does not guarantee semantic correctness.” |

**Recording status:** Video production service unavailable during this release; the storyboard and actual verified demo flow are ready, but no completed video is claimed.

## Questions to prepare for

| Question | Core answer |
| --- | --- |
| Why not only prompt an LLM? | Numerical execution is deterministic; separating interpretation from calculation reduces hallucination risk. |
| Why independent verification? | Agreement between separate implementations detects supported calculation discrepancies, not every misunderstanding of intent. |
| Why local grammar and LLM fallback? | Predictable cost and privacy for covered tasks; flexible wording through models at the cost of possible failure. |
| How do joins avoid inflating totals? | Confirm keys, require uniqueness on the lookup side and retain unmatched primary rows. |
| Why bounded task graphs? | Explicit dependencies and verification are easier to audit than unrestricted autonomous actions. |
| What data leaves the browser? | By default, questions and schema may be sent on AI routes; sample values/results are opt-in, and signed-in history has its own persistence. |
| What limits remain? | Model accuracy, browser memory, grammar coverage, no large independent user study, forecast model assumptions and dependency/CDN reliance. |

Use [case studies](case-studies.md), [benchmark methodology](benchmark.md) and [release readiness](release-readiness.md) as supporting evidence; do not claim independent user validation, a 90% universal LLM success rate, or production certification.
