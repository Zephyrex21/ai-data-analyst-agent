# Reproducible analytical case studies

## 1. Real data: botanical measurements

The [Iris dataset](../sample-data/iris.csv) contains 150 physical observations originally published by R. A. Fisher. Source: [UCI repository](https://archive.ics.uci.edu/dataset/53/iris); [attribution and license](../sample-data/iris.LICENSE.md).

Upload the CSV and ask these questions in the chat workspace. They use the deterministic local planner. Expected answers were computed separately using Python's standard statistics library and the packaged dataset, and checked by actual DuckDB-WASM in the 116-question evaluation.

| Question | Verified answer |
| --- | --- |
| How many rows? | 150 |
| Average petal_length_cm | 3.758 cm |
| Average petal_length_cm by species, highest to lowest | virginica 5.552; versicolor 4.26; setosa 1.462 cm |
| Count rows where petal_length_cm > 5 | 42 |
| Count distinct species | 3 |

**Interpretation:** In this dataset virginica has the longest average petals, while setosa has the shortest. These are descriptive observations on the dataset, not a classifier or population-wide causal claim.

## 2. Retail analytics: bundled synthetic sales + region lookup

Open the 1,440-row bundled sales data and add [region-teams.csv](../public/region-teams.csv) to Analysis Lab. Choose region as both keys, confirm the detected relationship, and run:

- `Total revenue by lookup_team, highest to lowest`
- `Share of total revenue where lookup_team = 'Alpine' versus total revenue`

The independent decimal calculation gives total revenue 1,176,456.37, Alpine revenue 361,540.22 and Alpine share 30.7312901%. All 1,440 sales records match one lookup record. A left join preserves original row cardinality. This is an illustrative synthetic business case, not an actual retailer's business data.

## 3. Independent user pilot (not yet conducted)

Recruit three to five students or analysts who did not develop the system. Ask them to complete the following tasks without guidance, using the public demo or their own non-sensitive dataset:

1. Upload a dataset and obtain a correct aggregate.
2. Explain the difference between numerical verification and semantic correctness.
3. Join the primary and lookup datasets and verify a grouped result.
4. Run a share/ratio workflow, inspect the intermediate results and export evidence.
5. Ask one ambiguous or unsupported question and assess whether the feedback helps them recover.

Record task completion, correctness compared to a separately computed answer, time-to-answer, confusion points, failures and a 1–5 ease-of-use rating. Do not collect private data or personal identifiers. Publish anonymized aggregate results only after consent. No independent users or usability scores have been claimed yet.

## 4. Recruiter demonstration: from contextual question to reproducible evidence

**Scenario:** A small synthetic sales dataset is supplied on the homepage. The analyst needs to explain regional revenue, then change the analytical metric without losing the previous selection.

| Step | Action | Expected observation |
|---|---|---|
| 1 | Homepage → Analytical memory → Try with example data | Total revenue where region = 'North' = 180 |
| 2 | Select “Same but average” | 90, with the same North filter and a new independent numeric check |
| 3 | Enable Dev Mode → Result provenance → Export evidence JSON | Dataset SHA-256, source turn, retained filter, compiled query, check status, result preview |
| 4 | Homepage → Semantic intelligence | “Total revenue” asks whether gross USD or net EUR is intended; no calculation |
| 5 | Homepage → Multi-dataset analysis → confirm region → region | 4/4 exact matches; Alpine 180, Coastal 80, Delta 45 |
| 6 | Homepage → Verified task graphs | Average 76.25, two above-average rows, four total; 50% |
| 7 | Workspace → upload measurements CSV (12,14,15,16,17,18,19,20,72) | One IQR flag in nine measurements; 72 is beyond the upper fence of 25 |
| 8 | Open the public component evaluation | 26/26 controlled outcomes and 6/6 injected incorrect results blocked |

The four sales values (120, 80, 60, 45) and nine measurement values are synthetic, not revenue figures from a company. The contextual 180 → 90 and joined group totals were tested with actual DuckDB-WASM and independent verification. No provider calls are required for these supported examples.

**Suggested 90-second interview walkthrough:** start with the problem (LLMs alone can hallucinate numerical results); demonstrate the contextual filtered calculation; open the plan and evidence; show graph dependencies and confirmed relational keys; finish with the ablation coverage and limitations. Explain how schema clarification handles ambiguity, why verification checks calculations rather than intent, and why context is session scoped. No independent user footage or recorded video is claimed.

Reproduce the new engine integration checks with `npx vitest run src/lib/memoryIntegration.test.ts`. For the optional browser flow, run `npm run build && npm run preview`, then in another terminal `node eval/memory-browser.cjs` with Playwright Chromium installed. The latter is a runnable smoke test; see the [audit](regression-audit.md) for execution status.

## 5. Release case studies — real measurements and controlled business scenarios

The independent [Python gold generator](../eval/release-gold.py) and [17-case report](benchmark-results/2026-12-21-release-cases.json) compare expected values with the actual analytical implementation. Reproduce with `npm run benchmark:release`.

- **Wine chemistry (real public dataset):** [178 UCI observations](../sample-data/wine-chemistry.csv), eight queries covering cultivar grouping, magnesium, alcohol, proline and thresholds. Average magnesium is 99.741573; maximum proline is 1680. See [license](../sample-data/wine-chemistry.LICENSE.md). This is descriptive analysis, not prediction.
- **E-commerce (synthetic):** six queries across 1,440 sales records, including product totals and region means. The total revenue is 1,176,456.37. The generated report contains full grouped gold values.
- **Customer segments (synthetic):** five orders, four matched and one unmatched customer key. Enterprise contributes 220 of 320 total units of revenue (68.75%). The verified task graph retains the unmatched order in the denominator.
- **Forecast (controlled synthetic trend):** ten monthly points rise from 100 to 280 in increments of 20. Next three projections are 300, 320, 340. Chronological 80/20 holdout MAE: trend 0, last-value baseline 30. This proves the controlled linear case only, not real-world forecast accuracy.
- **Anomaly screening:** IQR screen flags 72 in nine measured synthetic values. A flag is an invitation to investigate, not proof of error.

No independent human pilot or actual retailer/customer data is claimed.
