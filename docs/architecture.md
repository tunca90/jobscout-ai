# Architecture and data contract

## Collection

Both manual and daily schedule triggers start five branches. Arbeitnow returns JSON and is split into individual records. RWTH RSS links receive CSS-based detail extraction, while Jülich RSS links receive JSON-LD JobPosting extraction. These enrichment branches check processed URLs before fetching details and cap requests at five. Jülich sorts by publication date first.

The public-API configuration node emits individual provider requests for Jobicy, Remotive, Greenhouse and Lever. The normalizer maps each provider's fields, validates response shapes, and records board-level diagnostics. Personio has a separate HTTP/XML branch; its normalizer supports the workzag-jobs and positions roots. Jooble is configured as optional and disabled by default.

All branches feed Merge Job Sources in append mode with five inputs. Diagnostic items carry source, board, state, fetched and retained counts. They are never screened as listings. Some legacy branches return empty or skipped items on failure; complete source-health accounting is not implemented.

## Canonical record

| Field | Meaning |
| --- | --- |
| source | Provider family |
| title, company_name, location | Advertised title, employer and location |
| remote | true, false or null if unknown |
| url | Original listing URL |
| description | Source text (untrusted model input) |
| published_at | Publication date when known |
| description_quality | full or snippet; full is the normalization default |

The shared validation node removes malformed candidates and known geographically incompatible on-site listings. Deduplication strips common tracking parameters and ranks direct employer sources before aggregators. A secondary normalized title/employer/location fingerprint applies across sources only. Then Remove Duplicates and the processed_jobs table filter previously processed URLs. A sentinel carries the no-candidates state through the pipeline.

Fair Analysis Budget groups by source, prioritizes student roles and sorts by recency within each bucket, then selects in round-robin order up to 15 records. This is a per-execution budget; unselected records are not persisted. A separate no-candidates email path bypasses Gemini.

## Screening

Gemini extracts German and English requirements, explicit CEFR wording, working hours, country and location fit, career fit, additional requirements, skill gaps and evidence. The response is parsed and partially schema-validated; invalid output stops the workflow. Deterministic conditions evaluate language, hours and location. The example thresholds are B1 German and 20 hours/week. Unknown or compound levels are reviewed instead of being assigned an invented CEFR level.

Final precedence:
1. Any incompatible criterion, additional mandatory requirement or low career fit => not_suitable.
2. All four criteria pass and career fit is high/medium with a non-snippet description => pass.
3. Otherwise => review.

This is decision support, not a validated classifier. A model's interpretation of education or mandatory skills can still be wrong.

## Reporting and persistence

Prepare Report sorts by screening status then career fit and maps 24 report fields, with basic formula-prefix escaping retained for tabular safety. Build PDF Report produces a summary and individual listing cards using HTML/CSS, including requirements, reasons, source and links; all analyzed jobs remain included. Convert to File1 creates index.html. Generate PDF sends the binary to the private Gotenberg Chromium endpoint; the response is attached by Gmail. The email displays up to five priority opportunities and board-level API diagnostics.

After Gmail accepts the report, Restore Job Records recovers original report rows and Upsert row(s) persists URL, title, company name and screening status. A failed PDF request or send therefore does not mark the batch processed. A failure after mail submission and before upsert can cause repeat notifications.

Workflow settings use Europe/Berlin at 08:03 with most-recent missed-run policy. This requires a compatible n8n scheduler and an available Docker host. See setup for local network, credentials and error-workflow linking.
