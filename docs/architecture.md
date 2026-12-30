# System architecture

## Boundaries

- **Orchestration:** n8n executes manual/scheduled workflows. The template uses 08:00 Europe/Berlin and Schedule Trigger 1.4 single catch-up for the latest missed run, with instance-default grace period. A sleeping host cannot execute on time; recovery requires runtime verification.
- **Arbeitnow:** the API collection is split, title/URL-market filtered and normalized with `source: arbeitnow`. Current coverage is one API response.
- **RWTH RSS:** the subscription returns summaries. `Check New RWTH Jobs` checks RSS `link` values against `processed_jobs.url` before HTTP requests. `Limit` selects up to five new listings per run. HTTP retrieves detail pages with batching; HTML selectors extract title, department, details and description, skipping redundant headings and contact-panel content. Normalization sets `source: rwth`, retains the original link and represents unconfirmed remote availability as `null`.
- **Jülich RSS:** filters student and internship titles while excluding school-pupil listings; checks original RSS links against the shared history; sorts by ISO publication date descending and limits to five unseen listings. The detail request uses the RSS content link; HTML extraction selects JSON-LD scripts and JavaScript locates a JobPosting object. It maps employer and locality from structured metadata, preserves the original RSS link and sets unconfirmed remote availability to null. The raw application deadline is upstream metadata only.
- **Merge:** Append combines the three normalized branches. The shared URL dedupe and processed-job filter precede model calls. Empty-stream behavior was checked interactively; failure isolation is not yet implemented.
- **Persistence:** `processed_jobs` stores reported URLs. Upsert follows successful Gmail submission; mail submission and persistence are not transactional.
- **Model:** Gemini receives the listing and configured candidate criteria, not database or mail access. It returns structured JSON with evidence excerpts. Career fit is independent of practical eligibility.
- **Business logic:** JavaScript checks language, hours and location, then combines eligibility. Compound explicit CEFR levels are evaluated conservatively, with mixed or ambiguous levels returned for review.
- **Reporting:** `Prepare Report` maps 20 columns, including `source`, and sorts by screening status then career fit. The Gmail body counts analyzed sources and shows up to five pass/review records excluding low career fit; the CSV retains every evaluated record. Full descriptions are excluded from the report.
- **Error handling:** invalid AI output stops execution; an independent error workflow can alert on qualifying automatic failures. Model retries and inter-call waiting do not guarantee quota compliance. An upstream failure may prevent a report from other sources.

## Main data contract

| Field group | Examples |
|---|---|
| Source metadata | `source`, `title`, `company_name`, `location`, `remote`, `url`, `description` |
| Additional RSS metadata | `department` (RWTH), `published_at`, `application_deadline` (Jülich; may be a placeholder) before shared analysis |
| Structured LLM output | `german`, `german_wording`, `german_cefr`, `english`, `weekly_hours_min/max`, `country_status`, `location_fit/reason`, `career_fit/reason`, `skill_gaps`, `evidence` |
| Deterministic output | `german_match`, `hours_match`, `location_match`, `screening_status` |
| Reporting output | Selected fields including `source`, `company`, flattened reasons and skill gaps |
| Persistent output | `url`, `title`, `company_name`, `screening_status` |

## Rule precedence

1. Any of the three matches equal to `not_suitable` → overall `not_suitable`.
2. All three are `pass` → overall `pass`.
3. Otherwise → `review`.

For the example B1 threshold, all recognized required CEFR levels above B1 fail; all at or below B1 pass. Mixed, missing or unrecognized levels return review. Optional or explicitly unnecessary German passes. A known weekly minimum above 20 fails; a known maximum at or below 20 passes; otherwise review. High location fit in Germany passes, low fails, other cases review. A low career fit is not a hard eligibility rejection. English is recorded but not separately screened in this example; mandatory third-language requirements and other eligibility constraints are not hard screening rules.

## Security and portability

The public export strips credential bindings, RSS subscription URL, recipients, instance/workflow metadata and live table/error bindings. A fictional example profile replaces any individual profile. The portable copy omits the unused raw CSV branch and makes the sample timezone, catch-up grace setting, HTTP batch interval and HTML mode explicit. The synthetic evaluation sandbox shares the public profile and updated reporting/screening logic. It does not write to the production history.

Job text is untrusted data. Prompt instructions and escaped HTML reduce risk but are not complete defenses. Use only trusted feeds and validate detail targets against the intended provider host before expanding to untrusted feeds. Keep TLS verification enabled. Secure real API keys, OAuth client secrets, private feeds and persistent storage outside version control.
