# Evaluation notes

## Development observations

The system was tested interactively in isolated n8n sandboxes and through controlled runs. The tests are qualitative development evidence, not a large labeled benchmark or an accuracy estimate.

| Scenario | Expected | Observed during development |
|---|---|---|
| Synthetic compatible listing (optional German, 16–20 hours, accessible location) | `pass`, high career fit | Expected result |
| Real hybrid listing outside the example candidate's preferred commuting region | Low location fit, `not_suitable` | Expected eligibility result; earlier prompt incorrectly treated alternative/optional qualifications as confirmed gaps |
| Synthetic C1 mandatory, with otherwise compatible listing | German `not_suitable`; career fit remains high | First run reported low career fit; tightened independence instructions; retest matched expectations |
| Synthetic 25–30 working hours | `not_suitable`, high career fit | Expected result |
| Synthetic unspecified working hours | `review`, high career fit | Expected result |
| Five shuffled mock report rows | Pass/high before pass/medium, then review, then rejected | Expected order |
| Email preview and attachment | HTML metrics/cards and CSV attachment | Received and visually reviewed |
| Controlled reprocessing of one real listing | Successful Gmail output followed by upsert, original URL restored | Developer confirmed both |
| Repeated API response with already processed URLs | No model calls/report when no new rows remain | Data-table filter produced no output |
| Separate scheduled forced-error workflow | Error email delivered | Error alert received during the test |
| Manual execution following a missed scheduled run and a catch-up configuration change | Normal report delivery | Report received; automatic catch-up not yet tested |

## Two-source integration observations (v1.1.0)

| Scenario | Expected | Observed |
|---|---|---|
| RSS detail extraction and normalization | Five distinct input records produce five normalized records | Confirmed after choosing per-item Code mode |
| API + RSS merge | Combined output equals source counts | 8 + 5 = 13 in a sandbox run |
| RSS stream filtered to zero before or after enrichment | API stream still reaches Merge | 8 API records remained in both controlled tests |
| Shared processed-history check | Already processed rows do not reach the model | New records reached the model and a report was received |
| Source-aware HTML and CSV | Source counts and original links retained | Report received with source labels and a CSV attachment |
| Repeat run with history | Different unprocessed RSS records selected | A second five-record report contained new listings |
| Low career fit | Exclude from opportunity cards; keep CSV rows | The subsequent email displayed only three medium-fit cards from five analyzed records |
| Compound CEFR B2/C1 | Fail the example B1 requirement | Initial report returned review; rule revised and verified with offline fixtures |

The public artifacts contain only synthetic records and configuration templates. Manual checks do not establish classifier accuracy or automatic scheduling reliability. Source request failures and provider-side outages are not yet isolated.

## Three-source integration observations (v1.2.0)

| Scenario | Expected | Observed |
|---|---|---|
| Jülich feed format | Valid XML RSS | Encoded API path returned HTML; literal API path returned valid RSS with 91 items |
| Student/internship title filtering | Retain target titles; exclude school pupils | 10 retained, 81 discarded |
| Early URL lookup and newest-first retrieval | Select unprocessed records, sort by date and limit | 10 records passed history lookup; one-record test succeeded; five-record run normalized five distinct original links |
| JSON-LD extraction | Obtain a JobPosting object, description, employer and locality | Required fields present for all five records |
| Three-source sandbox merge | Combined output equals source counts | 15 unique URLs, five per source |
| Empty Jülich stream | Other sources continue | 10 records, five each from the remaining sources |
| Main workflow delivery | HTML and CSV agree by source and status | 15 distinct CSV rows, five per source; 0 pass, 10 review, 5 not suitable |
| Explicit C2 requirement | Hard rejection against example B1 threshold | Two Jülich records rejected; explicit C2 wording verified in the supplied advertisement data |

These are aggregate development-run observations, not live listing data or an accuracy estimate. A general internship received high career fit without specific aligned work, and a role requiring a third language remained reviewable. Both are limitations to address with targeted fixtures and hard eligibility checks. Some structured application deadlines contained a far-future value; treat it as unverified, not an actual deadline. The report does not display this field.

## Prompt changes

- The prompts match configured transferable skills against listing requirements. The public version uses a fictional example profile.
- Distinguished mandatory requirements from optional or alternative qualifications.
- Preserved missing values rather than inventing language levels or hours.
- Clarified that career fit must ignore language, work hours and location for the purpose of that score.
- Kept the same output field names to avoid breaking downstream expressions.

## Offline regression tests included here

`node tests/verify.mjs` loads the sanitized JSON and exercises the actual deterministic expressions and report code using fictional records. It checks JSON validity, node references, inactive exports, unset credentials and subscription placeholder, scheduler settings, normalization of multiple synthetic RSS records and JSON-LD JobPosting objects, title filtering, compound CEFR and eligibility statuses, partial schema validation, sorting, source-aware report columns and counts, low-fit card filtering, record restoration and HTML escaping. It generates an optional static preview with `--render-demo`. No live model or external APIs are invoked, and no mail is sent.

## Remaining evaluation work

- Annotate a larger set of real examples, including accessible NRW, Germany-wide remote eligibility, unknown and misleading metadata, ambiguous CEFR wording, mixed hour ranges and genuine skill requirements.
- Compare model output with independent labels; measure per-field classification, false-negative rate, evidence accuracy, calibration, retries, cost and latency, including stability across repeated runs.
- Evaluate third-language requirements and general internship eligibility independently of task-level career alignment.
- Expand schema validation beyond the current subset to enforce all required types, values and evidence consistency; check failure recovery per item.
- Test malformed JSON, timeouts, Gmail submission failure, post-send write failure and persistent state after restart in the deployed environment.
- Verify actual scheduled runs and the new catch-up policy after host sleep or runtime downtime; check that a missed run produces at most one catch-up. Monitor empty-run behavior, token failures and local availability. A successful manual run does not verify the durable scheduler.
- Harden title/location coverage, CSV formula injection, delivery state and secret handling before broad use.
