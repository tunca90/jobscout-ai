# JobScout AI

A multi-source job-discovery and screening workflow built with n8n, Gemini, Docker and JavaScript. It collects student job listings, normalizes source-specific data, evaluates eligibility and career alignment, and delivers a readable HTML email with a CSV attachment.

[Open the synthetic HTML report preview](assets/report-preview.html) (download and open locally). It is generated from fictional records using the reporting template. No candidate identity, live listing or account data is included.

## Features

- Manual or scheduled collection from the Arbeitnow API and a configurable RWTH Aachen job-portal RSS feed.
- RSS detail-page enrichment through HTTP and CSS selectors, with early processed-URL checks and a five-record per-run limit for the RSS source.
- Common source records, URL deduplication and one shared Gemini classification pipeline.
- Structured language, working-hours, location and career-fit assessments. Deterministic rules keep eligibility separate from career alignment.
- CEFR range handling, including compound requirements such as B2/C1; uncertain cases remain reviewable.
- Source-aware HTML and 20-column CSV reports. Low career-fit records remain in the CSV but are hidden from the opportunity cards.
- Email submission followed by processed-record upsert; independent error alerts and a synthetic evaluation sandbox.
- Daily scheduling, including a configurable missed-execution recovery policy on compatible n8n runtimes.

## Architecture

```mermaid
flowchart TD
  A[Manual or scheduled trigger] --> B[Arbeitnow API]
  A --> R[RWTH RSS]
  B --> C[Filter titles and market]
  C --> D[Normalize API records]
  R --> Q{Previously processed URL?}
  Q -->|Yes| X[Skip record]
  Q -->|No| L[Limit and fetch detail HTML]
  L --> S[Extract and normalize RSS records]
  D --> M[Merge sources]
  S --> M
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
```

The analysis loop includes a wait between model calls. The actual workflow templates are in `workflows/`.

## Repository structure

```text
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
```

## Getting started

1. Run a compatible n8n instance with persistent storage.
2. Import all three inactive workflow templates.
3. Configure your own source subscription, Gemini and Gmail credentials, recipient and `processed_jobs` Data Table.
4. Replace the fictional profile and align the screening thresholds with your requirements.
5. Test the sandbox and main workflow before publishing.

See the [setup guide](docs/setup.md). The templates omit the private RSS subscription URL, credentials, recipient addresses and instance bindings. They are not a one-click deployment.

## Evaluation and quality

Run offline regression checks with Node.js. No API credentials or npm installation are needed:

```bash
node tests/verify.mjs
```

The tests exercise the portable workflow graph, normalization, deterministic screening, compound CEFR levels, report sorting, source counts, HTML escaping and restoration of processed records using fictional data. They do not execute n8n, Gemini or Gmail. See [evaluation notes](docs/evaluation.md) for development observations and remaining gaps.

## Technology

| Component | Purpose |
|---|---|
| n8n, Docker | Workflow orchestration, scheduling and persistent local runtime |
| Arbeitnow API, RWTH RSS | Listing retrieval and source-specific enrichment |
| Google Gemini | LLM-assisted structured extraction and career matching |
| JavaScript, CSS selectors | Validation, classification, normalization and parsing |
| n8n Data Tables | Processed-job URL history |
| Gmail OAuth 2.0 | HTML reports and error alerts |
| HTML/CSS, CSV | Human-readable and machine-readable reporting |

## Data sources and privacy

- [Arbeitnow](https://www.arbeitnow.com/) provides an [API](https://www.arbeitnow.com/blog/job-board-api); follow its [terms](https://www.arbeitnow.com/terms/) and retain source attribution and links.
- The [RWTH job portal](https://jobs.rwth-aachen.de/) offers job notification subscriptions. Configure a subscription you are authorized to use. Fetch only relevant public detail pages at a modest rate; respect portal terms and access restrictions. Public availability is not permission to redistribute full descriptions.
- Use synthetic examples in public repositories. Never commit subscription codes, personal profiles, credentials, recipients, execution logs, raw HTML, database snapshots or live listings.
- Listing content and configured candidate criteria are sent to Gemini. Minimize personal and confidential input and review the [Gemini API terms](https://ai.google.dev/gemini-api/terms) and applicable privacy requirements before deployment.

## Status and limitations

Version 1.1.0 adds two-source retrieval, source-aware reporting and regression fixes. Interactive development confirmed report delivery, source counts and new-item processing. The anonymized public templates require reconnection and deployment testing.

- The API branch receives one response (no pagination); the RSS branch limits new detail fetches to five per run. A limited feed or changing feed order may leave older listings undiscovered. The limit is a runtime budget, not complete coverage.
- Source outages are not yet isolated from the main run. The RSS parser depends on the provider's page structure. Do not disable TLS verification.
- URL deduplication does not identify equivalent listings with different URLs. Domain and remote metadata are imperfect location signals.
- Basic schema validation is not full semantic validation. Model responses may vary, and uncertain eligibility requires human review.
- Gmail acceptance does not guarantee delivery. A failure after submission and before upsert can cause a repeat notification.
- No new listings means no email. A sleeping host cannot run on time; automatic missed-run catch-up depends on runtime support and remains unverified.
- CSV output contains external text; treat it as data and do not execute untrusted spreadsheet formulas. CSV formula-injection hardening is pending.

## Roadmap

- Additional authorized sources, pagination, cross-source identity matching and broader filters.
- Configurable candidate profile and screening thresholds, request/LLM budgets and source-level recovery.
- Larger labeled evaluation sets, evidence validation and explicit accuracy/cost measurements.
- Durable delivery state, monitoring, backups and always-on deployment.

This is an independent technical portfolio project, not an official product of the listed services. All demo records are fictional and application decisions remain with the user.
