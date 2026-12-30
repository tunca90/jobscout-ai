# Evaluation notes

## Development observations (original local prototype)

The system was tested interactively in an isolated n8n sandbox and through a controlled reprocessing of a real listing. The tests are qualitative development evidence, not a large labeled benchmark or an accuracy estimate.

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
| Separate scheduled forced-error workflow | Error email delivered | Received with new Personal OAuth; test was intended to be unpublished afterward |
| Manual execution following a missed scheduled run and a catch-up configuration change | Normal report delivery | Report received; automatic catch-up not yet tested |

A real run processed ten distinct URLs (all low location fit) and generated one CSV email. This does not establish classifier accuracy, because positives were absent and only a small sample received manual examination.

## Prompt changes

- Expanded the actual candidate profile and used it to match transferable skills. The public version substitutes an illustrative profile.
- Distinguished mandatory requirements from optional or alternative qualifications.
- Preserved missing values rather than inventing language levels or hours.
- Clarified that career fit must ignore language, work hours and location for the purpose of that score.
- Kept the same output field names to avoid breaking downstream expressions.

## Offline regression tests included here

`node tests/verify.mjs` loads the sanitized JSON and exercises the actual deterministic expressions and report code using fictional records. It checks JSON validity, node references, inactive exports, unset credentials, the configured scheduling policy, positive/negative/review statuses, incomplete output rejection, sorting, report column count, record restoration and HTML escaping. It generates an optional static preview with `--render-demo`. No live model or external APIs are invoked, and no mail is sent.

## Remaining evaluation work

- Annotate a larger set of real examples, including accessible NRW, Germany-wide remote eligibility, unknown and misleading metadata, ambiguous CEFR wording, mixed hour ranges and genuine skill requirements.
- Compare model output with independent labels; measure per-field classification, false-negative rate, evidence accuracy, calibration, retries, cost and latency, including stability across repeated runs.
- Expand schema validation beyond the current subset to enforce all required types, values and evidence consistency; check failure recovery per item.
- Test malformed JSON, timeouts, Gmail submission failure, post-send write failure and persistent state after restart in the deployed environment.
- Verify actual scheduled runs and the new catch-up policy after host sleep or runtime downtime; check that a missed run produces at most one catch-up. Monitor empty-run behavior, token failures and local availability. A successful manual run does not verify the durable scheduler.
- Harden title/location coverage, CSV formula injection, delivery state and secret handling before broad use.
