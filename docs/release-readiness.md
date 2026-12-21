# Release readiness — 21 December 2026

This is a bounded engineering audit, not an enterprise security certification. The application remains an independently built portfolio project.

## Hardening

- CSV result downloads and cleaned-dataset downloads neutralize formula-looking text (including headers and leading whitespace/control characters) by prefixing an apostrophe. Strict numeric literals retain their unrounded values. The analysis input and in-workspace cleaning application remain unmodified. CSV software behaves differently and re-saving a CSV may remove protection; do not treat untrusted CSV as inherently safe. [OWASP background](https://owasp.org/www-community/attacks/CSV_Injection).
- Markdown result tables escape HTML delimiters, pipes and line breaks so data stays inside its intended cells. This is table formatting protection, not a general-purpose Markdown sanitizer.
- Column type inference stops after the first 100 non-empty values instead of allocating an unbounded filtered array; the sampling semantics remain unchanged. Upload and output resource limits remain in force.
- The production dependency check `npm audit --omit=dev --json` returned zero known vulnerabilities at the time of this review. Advisory coverage is incomplete, particularly for non-registry dependencies. No external penetration test was performed.
- The existing SQL/Python validation, input caps, cancellation, provider failover, privacy opt-in, data replacement and numerical verification regression suites remain in CI.

## Measured evidence

| Check | Result |
| --- | --- |
| Unit / integration tests | 397/397 |
| Production build and lint | Pass |
| Release case checks | 17/17 |
| Production dependency audit | 0 reported vulnerabilities |
| Live Groq numeric smoke test | 2/2 expected numeric answers; both independently cross-checked |
| Live conversational smoke | 1 relevant dataset-aware response |

Run `npm run benchmark:release` for the new independent reference comparison. See the [raw release case report](benchmark-results/2026-12-21-release-cases.json) and [live smoke report](benchmark-results/2026-12-21-live-smoke.json). Gold values are computed independently with `python eval/release-gold.py`. The cases are fixed and deliberately scoped to supported capabilities; this is not a blind model evaluation.

### Browser coverage

Live Chrome, deployed commit `a94aef4fc5d6791da96cae6c9787e5636cb210f6`: verified normal and Dev Mode, a synthetic dataset, provider-generated sum/mean, and conversational follow-up. The responsive smoke test passed at all three widths (390, 768, 1440px), with reduced motion, no document horizontal overflow, and a verified local answer plus Dev Mode toggle. The structured-plan, graph, relational and memory/provenance browser tests also passed (including local evidence download and an anomaly insight); reproduce the responsive checks using Playwright Chromium: `npm run build && npm run preview`, then `npm run eval:responsive` in a separate terminal. It checks 390, 768 and 1440px viewports and reduced motion, without external model calls. Browser-specific status is recorded separately from unit tests; no Safari/Firefox, physical device, or Lighthouse certification is claimed.

## Remaining external validation

A larger, genuinely blind model evaluation across diverse unseen files, a consent-based independent user pilot, and full cross-device testing are still required for broad production claims. The small live tests only demonstrate that the current provider path worked for these particular questions. See [case studies](case-studies.md) and [recruiter guide](recruiter-guide.md).
