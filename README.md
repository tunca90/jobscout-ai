# JobScout AI

An n8n workflow for collecting job advertisements from multiple sources, assessing eligibility and career alignment with structured LLM output, and delivering a daily HTML digest with a mobile-friendly PDF report.

**Version 2.0 | Development and integration tested.** The portable workflow has 50 nodes, five collection branches, eight enabled source families, a per-execution analysis budget and local PDF generation.

[HTML email preview](assets/report-preview.html) · [PDF layout preview](assets/pdf-report-preview.html) · [Setup](docs/setup.md) · [Architecture](docs/architecture.md) · [Evaluation](docs/evaluation.md)

Both previews use fictional records. Download and open them locally. The PDF layout preview is HTML, intended for printing with CSS page sizes; production generates an actual PDF.

## 1. Introduction

### Problem

Job advertisements are spread across platforms with different formats, incomplete metadata and inconsistent language. A relevant title does not necessarily mean a candidate meets the requirements. Repeated manual screening also consumes time.

### Objective

Develop a reproducible workflow that combines authorized listing sources, reduces redundant processing, extracts evidence from advertisements, evaluates practical constraints and career alignment, and presents the results for human review.

The system supports application decisions. It does not submit applications.

## 2. Research questions

| Research question | Current status |
| --- | --- |
| RQ1. Can heterogeneous APIs, RSS, HTML, JSON-LD and XML share one job-data contract? | Implemented across eight enabled source families |
| RQ2. Can deduplication and a bounded analysis budget reduce repeat processing while preserving source diversity? | URL history, heuristic cross-source matching and round-robin selection implemented and tested offline |
| RQ3. Can structured LLM extraction and deterministic rules separate eligibility, uncertainty and career fit? | Initial functional tests; independent accuracy evaluation pending |
| RQ4. Can a source-aware, mobile-readable report communicate decisions while preserving all evaluated listings? | HTML email and paginated PDF delivered in development |
| RQ5. How reliable is unattended operation under source failures, quota limits and host downtime? | Partial diagnostics and recovery settings; longitudinal evaluation pending |

## 3. Data and methodology

### Data sources

| Source | Retrieval | Scope |
| --- | --- | --- |
| Arbeitnow | Job-board REST API | One response, title and market prefilters |
| RWTH Aachen | Authorized RSS, HTML detail extraction | Up to five previously unprocessed detail requests per execution |
| Forschungszentrum Jülich | Public RSS, JSON-LD JobPosting | Title filter, history check, newest-first order, up to five detail requests |
| Jobicy | Remote-job API | Student, internship and part-time candidates |
| Remotive | Remote-job API | Relevant titles/types and geographic metadata |
| Greenhouse | Public job-board API | Configured employer board: Celonis |
| Lever | Public postings API | Configured employer boards: Xentral and Doonails |
| Personio | Public XML job feed | Configured employer board: GESIS |
| Jooble (disabled) | Search API | Optional key and provider approval/terms review required |

Eight families are enabled, including the three existing sources. Several are employer-specific boards rather than platform-wide search. The configured feeds do not represent the entire German job market.

Retrieve only authorized data, follow provider terms and request limits, retain attribution and links, and avoid redistributing live advertisements. No paid job-data subscription is configured; LLM and hosting usage remain subject to provider limits and costs.

### Workflow

~~~mermaid
flowchart TD
    T[Manual or scheduled trigger] --> A[Arbeitnow API]
    T --> R[RWTH RSS and HTML]
    T --> J[Jülich RSS and JSON-LD]
    T --> P[Public JSON APIs]
    T --> X[Personio XML]
    A --> M[Merge five branches]
    R --> M
    J --> M
    P --> M
    X --> M
    M --> V[Validate and deduplicate candidates]
    V --> H[Processed URL history]
    H --> B[Round-robin budget: up to 15 jobs]
    B --> C{Any new candidates?}
    C -->|No| N[No-new-jobs email]
    C -->|Yes| L[Gemini analysis and JSON validation]
    L -->|Valid| S[Deterministic screening]
    L -->|Invalid| E[Stop and notify via error workflow]
    S --> F[Prepare report]
    F --> G[Build HTML and render PDF locally]
    G --> D[HTML email with PDF attachment]
    D -->|Gmail accepted| U[Upsert processed URLs]
~~~

1. Normalize source records into a common data contract. Preserve unknown metadata.
2. Check listing URLs and prior processing history; prefer direct employer records over aggregators when the title, employer and known location match.
3. Apply a geographic prefilter and prioritize student roles within each source. Round-robin selection caps each execution at 15 model analyses.
4. Extract structured language, hours, location, career fit, additional requirements and evidence with Gemini. Validate the response before applying deterministic screening.
5. Produce a concise HTML digest and a complete, A5-style card-based PDF using Gotenberg/Chromium on an internal Docker network. Keep all analyzed records in the PDF, including rejected and uncertain listings.
6. Mark URLs processed only after Gmail accepts the report. When no candidates remain, use the separate no-new-jobs email path.

### Technology

n8n, Docker, JavaScript, Gemini, REST APIs, RSS, CSS selectors, JSON-LD, XML, n8n Data Tables, Gmail OAuth 2.0, HTML/CSS and Gotenberg.

## 4. Results

| Development check | Result |
| --- | --- |
| Multi-source integration | 15 analyzed records from five source families in one run |
| Screening | 0 suitable, 9 review, 6 not suitable in that run |
| New API diagnostics | Successful responses from the configured Jobicy, Remotive, Greenhouse, Lever and Personio boards; zero retained candidates is a valid outcome |
| Persisted history | 15 analyzed records observed after report submission |
| PDF reporting | HTML email with PDF attachment received; final layout checked in the local development run |
| Offline regression suite | 28/28 checks passed |

Results describe development observations, not a representative benchmark or measured matching accuracy. The report examples in this repository are synthetic. See [evaluation](docs/evaluation.md).

## 5. Discussion and limitations

The shared data contract allows different retrieval formats to use one evaluation pipeline. The budget limits model calls per execution, while source-aware ordering avoids letting one large feed consume all available slots. Reports distinguish strong matches, uncertain cases and rejection reasons.

- Coverage is bounded by feed size, configured boards, filters and request caps. The system does not search every employer or follow full pagination.
- Matching across sources is heuristic. Identical title/employer/location can refer to distinct jobs; aliases and persistent cross-source duplicates can escape detection.
- The geographic filter uses known location terms and text signals, not travel-time or comprehensive geocoding. Remote metadata can be misleading.
- The LLM can misinterpret candidate status or ambiguous requirements. Partial schema validation does not establish factual accuracy. Treat recommendations as review aids.
- New API branches emit diagnostics; old RSS/API branch errors are not all surfaced distinctly. Test the no-candidates path and source interruptions in the target n8n runtime before relying on them.
- The budget is per execution, not a daily quota. Repeated runs consume additional calls. Deferred candidates are not marked processed.
- Local Docker and Gotenberg must be available. A sleeping host cannot execute at the scheduled time. Gmail acceptance does not guarantee delivery, and failed history writes may cause repeat notifications.
- Listing text is untrusted model input. Prompt-injection resilience, independent evaluation and long-term reliability remain open.

## 6. Reproducibility

Import the inactive main, error-handler and synthetic sandbox templates under `workflows/`. Configure your own credentials, authorized RWTH RSS subscription, Data Table, candidate criteria, recipient and local PDF service. Follow [the setup guide](docs/setup.md).

Run the offline tests with Node.js:

~~~bash
node tests/verify.mjs
~~~

Regenerate the synthetic HTML previews with:

~~~bash
node tests/verify.mjs --render-demo
~~~

No n8n, API or email calls are made by these tests. The sandbox is a separate synthetic evaluation fixture with legacy CSV output; production uses PDF.

### Privacy

The public templates omit personal profiles, recipient addresses, credentials, private RSS subscription codes, instance IDs, table IDs and pinned execution data. The example candidate is fictional. Do not commit personalized exports, raw listings, reports, backups, logs or secrets. Review model provider data-handling terms before sending listing content or candidate criteria to an LLM.

## 7. Roadmap

- [x] Multi-format collection and common schema
- [x] Source-aware deduplication, bounded model calls and history
- [x] Structured extraction, additional-requirements screening and report templates
- [x] Local PDF rendering and source diagnostics
- [ ] Independently labeled evaluation set and measured false-positive/negative rates
- [ ] More authorized employers, pagination, configurable profiles and thresholds
- [ ] Comprehensive source health, cost/latency tracking and unattended deployment verification
