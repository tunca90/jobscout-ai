# System architecture

## Boundaries

- **Orchestration:** n8n executes manual/scheduled workflows from a local Docker container. The schedule is daily at 08:00 Europe/Berlin. Schedule Trigger 1.4 requests a single catch-up for the latest missed run when the durable scheduler is enabled, using the instance-default grace period. A sleeping host cannot execute the workflow on time; automatic recovery requires runtime verification.
- **Data source:** Arbeitnow API returns a collection split into individual listing records. A title regex/string filter and URL-market filter run before the model to reduce API usage.
- **Persistence:** `processed_jobs` remembers previously reported URL values; an in-run URL deduplication node removes duplicate input items.
- **Model:** Gemini receives the current listing and a sample candidate profile; it produces JSON and supporting excerpts. It is not granted access to Gmail or the database.
- **Business logic:** JavaScript expressions implement the B1 German and 20-hour criteria. Location classification is supplied by the LLM and mapped to pass/review/not suitable. Uncertain cases use `review`. Career fit is independent of these eligibility constraints.
- **Reporting:** `Prepare Report` maps each entry into 19 columns and sorts by screening status then career fit. The Gmail HTML body shows counts and up to five pass/review opportunities. The CSV retains all processed listings, not just recommendations. Full raw descriptions are not in the report.
- **Delivery:** Gmail submission precedes `Restore Job Records` and upsert. If submitting email fails, records are not marked as reported through this path; if submission succeeds and persistence fails, a future run can repeat a report. This is not transactional delivery.
- **Error handling:** Invalid AI output stops the execution; the configured error workflow sends alerts for qualifying automatic workflow failures. A 5-second `Wait` and model retry configuration address transient errors but do not guarantee quota compliance.

## Main data contract

| Field group | Examples |
|---|---|
| Source metadata | `title`, `company_name`, `location`, `remote`, `url`, `description` |
| Structured LLM output | `german`, `german_wording`, `german_cefr`, `english`, `weekly_hours_min/max`, `country_status`, `location_fit/reason`, `career_fit/reason`, `skill_gaps`, `evidence` |
| Deterministic output | `german_match`, `hours_match`, `location_match`, `screening_status` |
| Reporting output | Selected fields, `company` for presentation, flattened reasons and skill gaps |
| Persistent output | `url`, `title`, `company_name`, `screening_status` |

## Rule precedence

1. Any of the three matches equal to `not_suitable` → overall `not_suitable`.
2. All three are `pass` → overall `pass`.
3. Otherwise → `review`.

A required explicit German CEFR level above B1 fails; mandatory German with unspecified level is reviewed. Working hours with a known minimum above 20 fail; a known maximum at or below 20 passes; otherwise review. High location fit in Germany passes, low fails, other cases review. A low career fit is not a hard eligibility rejection. English is recorded but not separately screened because the example profile assumes C2 English.

## Security and portability

The public export removes credential bindings, original email recipients, instance/workflow metadata and live table/error bindings. A fictional example candidate replaces the owner's detailed background. The sample prompt asks the model to treat job text as untrusted, but prompt rules are not a complete injection defense. HTML report values are escaped and link buttons only accept HTTPS-style URLs. Protect your real API keys, OAuth client secret, local volume and recipient details; never commit them. The original unused raw CSV branch is omitted from the portable main workflow, and its timezone is explicit. Both prompts have been synchronized in the portable copies. No source-instance settings were modified.
