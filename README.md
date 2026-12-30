# JobScout AI

A multi-source job-discovery and screening workflow built with n8n, Gemini, Docker and JavaScript. It collects student job listings, normalizes source-specific data, evaluates eligibility and career alignment, and delivers a readable HTML email with a CSV attachment.

**Status:** v1.2.0 implements three-source retrieval, structured screening, processed-URL history and source-aware reporting. Broader source coverage, independent accuracy measurement and failure isolation remain in development.

[Open the synthetic HTML report preview](assets/report-preview.html) (download and open locally). It is generated from fictional records using the reporting template. No candidate identity, live listing or account data is included.

## 1. Introduction

### Problem

Job listings are distributed across platforms with different data formats, incomplete metadata and inconsistent language. A relevant job title alone does not establish eligibility or career alignment. Repeated manual screening consumes time, and analyzing the same listings repeatedly wastes processing capacity.

### Objective

Develop a reproducible workflow that combines authorized listing sources, reduces redundant processing, extracts structured evidence from advertisements, evaluates practical constraints separately from career fit, and presents useful opportunities for human review.

The system supports application decisions rather than making them autonomously.

## 2. Research questions

| Research question | Status |
| --- | --- |
| RQ1. Can API records, RSS summaries and structured JobPosting metadata be normalized into one shared job-data contract? | Implemented and tested with three sources |
| RQ2. Can URL-based filtering and persisted processing history prevent repeat analyses while retaining listings from other sources when one stream is empty? | Controlled integration tests completed; cross-source semantic matching remains open |
| RQ3. Can structured LLM extraction and deterministic eligibility rules distinguish practical constraints from career relevance, including uncertain or compound language requirements? | Initial qualitative tests and offline regression checks completed; independent accuracy measurement is pending |
| RQ4. Can a source-aware digest present relevant opportunities without losing lower-priority or uncertain records from the complete report? | HTML delivery and CSV reporting verified |
| RQ5. How reliable and resource-efficient is unattended operation under source failures, quota limits and host downtime? | Partially evaluated; longitudinal reliability and cost measurements are pending |

These questions guide engineering verification and future evaluation. The project is not yet a statistically validated job-matching benchmark.

## 3. Data and methodology

### Data sources

| Source | Retrieval | Current scope |
| --- | --- | --- |
| [Arbeitnow](https://www.arbeitnow.com/) | [Job-board API](https://www.arbeitnow.com/blog/job-board-api) | One API response, with title and URL-market filters |
| [RWTH Aachen job portal](https://jobs.rwth-aachen.de/) | Configurable RSS subscription and public HTML detail pages | Up to five previously unprocessed detail-page requests per run |
| [Forschungszentrum Jülich](https://www.fz-juelich.de/de/ueber-uns/kontakt/rss) | Public vacancy RSS and JSON-LD JobPosting metadata from linked recruitment pages | Student/internship title filter, new-URL check, newest-first order and up to five detail-page requests per run |

Use the sources in accordance with their terms and access restrictions, including [Arbeitnow's terms](https://www.arbeitnow.com/terms/). Configure an authorized RSS subscription, fetch relevant detail pages at a modest rate, and retain attribution and links. Public availability of an advertisement does not grant unrestricted redistribution rights.

No raw live advertisements or private subscription addresses are published in this repository.

### Workflow architecture

~~~mermaid
flowchart TD
  A[Manual or scheduled trigger] --> B[Arbeitnow API]
  A --> R[RWTH RSS]
  A --> U[Jülich RSS]
  B --> C[Filter titles and market]
  C --> D[Normalize API records]
  R --> Q{Previously processed URL?}
  Q -->|Yes| X[Skip record]
  Q -->|No| L[Limit and fetch detail HTML]
  L --> S[Extract and normalize RSS records]
  D --> M[Merge sources]
  S --> M
  U --> V[Filter titles and new URLs]
  V --> W[Sort by publication date and limit]
  W --> Y[Fetch and extract JSON-LD]
  Y --> Z[Normalize JobPosting records]
  Z --> M
  M --> N[Deduplicate URLs and check processed history]
  N --> F[Gemini analysis, one listing at a time]
  F --> G[Parse and validate JSON]
  G -->|Invalid| H[Stop and raise error]
  G -->|Valid| I[Deterministic screening]
  I --> J[Collect, sort and shape report]
  J --> K[CSV and HTML email]
  K -->|Accepted by Gmail| P[Restore and upsert records]
  H -. automatic execution .-> E[Error handler]
  K -. failure .-> E
~~~

### Procedure

1. **Collection and enrichment:** retrieve API records and RSS summaries. For previously unprocessed RSS URLs, fetch detail pages with HTTP. RWTH uses CSS selectors for visible content; Jülich uses a CSS selector for embedded JSON-LD and parses the JobPosting object.
2. **Normalization:** map provider-specific records to a shared structure containing source, title, employer, location, remote status, URL and description. Preserve unknown values rather than inventing information.
3. **Deduplication:** remove repeated URLs within a run and consult the persistent processed-job table before model calls.
4. **Structured extraction:** prompt Gemini to extract language requirements, explicitly stated CEFR levels, weekly hours, location suitability, career fit, confirmed skill gaps and supporting evidence.
5. **Deterministic screening:** evaluate language, hours and location using JavaScript. Any incompatible criterion produces `not_suitable`; all passing criteria produce `pass`; uncertainty produces `review`. Career fit is evaluated independently.
6. **Reporting and persistence:** sort the evaluated records, produce a 20-column CSV and a source-aware HTML digest showing up to five pass/review records excluding low career fit. Preserve all evaluated records in the CSV. Upsert processed URLs after successful Gmail submission.
7. **Evaluation:** use an isolated synthetic sandbox, controlled integration scenarios and offline regression tests. The analysis loop includes a wait between model calls; the system supports manual/scheduled execution and an independent error notification workflow.

See [system architecture](docs/architecture.md) for node boundaries, data contracts and rule precedence.

### Technology

| Component | Purpose |
| --- | --- |
| n8n, Docker | Workflow orchestration, scheduling and persistent local runtime |
| Arbeitnow API, RWTH RSS, Jülich RSS | Listing retrieval and source-specific enrichment |
| Google Gemini | LLM-assisted structured extraction and career matching |
| JavaScript, CSS selectors, JSON-LD | Validation, classification, normalization and parsing |
| n8n Data Tables | Processed-job URL history |
| Gmail OAuth 2.0 | HTML reports and error alerts |
| HTML/CSS, CSV | Human-readable and machine-readable reporting |

## 4. Results: development and integration evaluation

| Check | Observed result |
| --- | --- |
| RSS enrichment and per-item normalization | Five distinct input records produced five normalized records in a controlled run |
| Three-source merge | 5 API + 5 RWTH + 5 Jülich records = 15 unique URLs; all required fields present |
| Jülich retrieval and enrichment | 91 RSS entries; 10 retained by the title filter; five newest unprocessed entries normalized |
| Empty Jülich stream | Five API and five RWTH records remained when the third stream was filtered to zero |
| Three-source end-to-end report | 15 CSV rows and matching HTML source counts; 0 pass, 10 review, 5 not suitable |
| Empty RSS stream | The API branch retained its 8 records when the RSS stream was filtered to zero before or after enrichment |
| Processed-URL history | Two successive five-record RSS reports contained different unprocessed listings |
| Compound CEFR matching | A B2/C1 value initially produced review against the example B1 threshold; the corrected rule rejects wholly incompatible levels and reviews ambiguous combinations |
| Source-aware reporting | Source counts and original links were retained in the HTML report and CSV attachment |
| Career-fit presentation | Low-fit records were excluded from opportunity cards; all evaluated records remained in the CSV |
| Offline regression suite | 21/21 checks passed for the v1.2.0 portable templates |

The offline suite uses synthetic inputs and tests graph integrity, normalization, deterministic screening, compound CEFR levels, sorting, source counts, HTML escaping and restoration of processed records. It does not execute n8n, Gemini or Gmail.

The integration findings are controlled development observations. They support functional feasibility, not classifier accuracy, source completeness or guaranteed delivery. See [evaluation notes](docs/evaluation.md) for the scenarios, observed regressions and remaining tests.

## 5. Discussion and limitations

### Interpretation

The three-source normalization approach demonstrates that heterogeneous retrieval methods can share a single screening and reporting pipeline. Early URL checks can avoid unnecessary repeated detail requests, and persisted URL history can avoid repeated model calls for processed records. Separating deterministic eligibility rules from LLM career-fit assessments makes uncertain decisions visible and easier to inspect.

The reporting design preserves detailed evaluations for review while prioritizing higher-relevance opportunities in the email. No measured reduction in time, cost or matching error is claimed until these outcomes are independently evaluated.

### Limitations

- **Coverage:** the API branch receives one response without pagination; each RSS branch limits new detail fetches to five per run. Limited feeds and changing order may leave older listings undiscovered. The limit is a runtime budget, not complete coverage.
- **Source reliability:** outages are not yet isolated from the main run. RSS parsing, HTML selectors and JSON-LD depend on the provider's data format. Do not disable TLS verification.
- **Deduplication:** URL-based checks do not identify equivalent listings with different URLs.
- **Model validity:** basic schema validation is not full semantic validation. Domain and remote metadata are imperfect location signals. Model responses may vary, and uncertain eligibility requires human review. Third-language requirements and general internship eligibility are not yet hard screening criteria; general internship advertisements can receive overly favorable career-fit scores.
- **Additional metadata:** some Jülich records expose a distant placeholder deadline (e.g. 2050); the source date is retained upstream, not presented as a verified application deadline in the report.
- **Delivery:** Gmail acceptance does not guarantee delivery. A failure after submission and before upsert can cause a repeat notification.
- **Scheduling:** no new listings means no email. A sleeping host cannot run on time; automatic missed-run catch-up depends on runtime support and remains unverified.
- **Output security:** CSV output contains external text; treat it as data and do not execute untrusted spreadsheet formulas. CSV formula-injection hardening is pending.
- **Evaluation scope:** a larger labeled benchmark, accuracy and false-negative measurements, cost and latency tracking, and source-failure recovery tests are still required.

## 6. Reproducibility

### Repository structure

~~~text
jobscout-ai/
├── workflows/
│   ├── jobscout-ai.json
│   ├── error-handler.json
│   └── evaluation-sandbox.json
├── docs/
│   ├── setup.md
│   ├── architecture.md
│   └── evaluation.md
├── tests/verify.mjs
└── assets/report-preview.html
~~~

### Getting started

1. Run a compatible n8n instance with persistent storage.
2. Import all three inactive workflow templates.
3. Configure your own source subscription, Gemini and Gmail credentials, recipient and `processed_jobs` Data Table.
4. Replace the fictional profile and align the screening thresholds with your requirements.
5. Test the sandbox and main workflow before publishing.

See the [setup guide](docs/setup.md). The templates omit the private RSS subscription URL, credentials, recipient addresses and instance bindings. They are not a one-click deployment.

Run offline regression checks with Node.js. No API credentials or npm installation are needed:

~~~bash
node tests/verify.mjs
~~~

### Privacy and data handling

- Use synthetic examples in public repositories. Never commit subscription codes, personal profiles, credentials, recipients, execution logs, raw HTML, database snapshots or live listings.
- Listing content and configured candidate criteria are sent to Gemini. Minimize personal and confidential input and review the [Gemini API terms](https://ai.google.dev/gemini-api/terms) and applicable privacy requirements before deployment.
- Keep TLS verification enabled. Treat provider content as untrusted data and validate detail targets before expanding to additional feeds.

## 7. Roadmap

- [x] Three-source collection, source normalization and shared URL history
- [x] Extract and normalize structured JobPosting metadata with a bounded, date-ordered Jülich retrieval branch
- [x] Structured LLM extraction and deterministic eligibility screening
- [x] Synthetic evaluation sandbox, offline regression tests and source-aware reports
- [ ] Additional authorized sources, pagination, cross-source identity matching and broader filters
- [ ] Configurable candidate profile and screening thresholds, request/LLM budgets and source-level recovery
- [ ] Larger labeled evaluation sets, evidence validation and explicit accuracy/cost measurements
- [ ] CSV security hardening, durable delivery state, monitoring, backups and always-on deployment

This is an independent technical portfolio project, not an official product of the listed services. All demo records are fictional and application decisions remain with the user.
