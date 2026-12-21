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
