# Evaluation and verification

## Objective

Verify source normalization, schema checks, decision precedence, deduplication, reporting and persistence without confusing functional tests with model accuracy measurements. Keep all published fixtures synthetic.

## Methods

- Offline regression tests execute selected JavaScript expressions and Code node snippets using synthetic inputs and mocked n8n references.
- The isolated evaluation sandbox uses a fictional application profile; it does not write to the processed-jobs table. Its legacy CSV/mocked card path tests presentation, not production PDF generation.
- Manual integration tests use locally configured credentials and permitted live sources. Only aggregate observations are reported here.

## Results (v2.0)

The offline suite passed 28 of 28 checks. It covers graph integrity, disconnected credentials, RSS normalization, compound CEFR decisions, required additional criteria, malformed model output, Personio XML, public API error/empty diagnostics, cross-source deduplication, location prefilter, fair 15-job budget, sorting, HTML escaping, PDF markup and graph wiring, and the no-candidates branch. The preview generation uses fictional fixtures only.

In an integration run, 15 records from five families were analyzed (0 suitable, 9 review, 6 not suitable); matching report and history counts were observed. Configured Jobicy, Remotive, Greenhouse, Lever and Personio boards responded successfully, including valid zero-candidate responses. A later manual test confirmed delivery of the new PDF attachment, with a mobile-readable summary and individual job cards. The PDF service passed its internal HTTP health check. These observations do not establish precision, recall or exhaustive coverage.

## Remaining verification

- Full no-new-jobs and all-sources-failed scenarios on the published runtime; not all legacy source errors have distinct diagnostics.
- Repeat model evaluation after candidate-status clarification, against independently labeled examples including mandatory qualifications, mixed locations, internships and ambiguous language levels.
- Actual PDF layout across different devices and unusually long listings. Offline tests verify HTML and routing, not Chromium rendering.
- Longitudinal scheduler catch-up, OAuth expiry/revocation, source outages, quotas, time and model usage.
- Deduplication false positives, false negatives, prompt-injection resilience, location accuracy and provider pagination.

Do not infer model accuracy or time savings from the functional tests. Keep personal profiles, real report files and live job content out of the repository.

Run:

~~~bash
node tests/verify.mjs
node tests/verify.mjs --render-demo
~~~
