# Local setup and import

The three JSON files are portable, anonymized n8n workflow exports. They are inactive and contain recipient placeholders, no credential objects, no source-instance ID, no data table IDs and no linked error-workflow ID. The original owner’s running instance is not changed by these copies.

## 1. Runtime

Use an n8n version compatible with the included node types (Data Tables, Code, Gemini and Gmail). For missed-execution recovery, Schedule Trigger 1.4 requires the durable scheduler (available from n8n 2.36 and enabled by default from 2.45). See the [Schedule Trigger documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.scheduletrigger/) for version and instance configuration requirements. The original was self-hosted through Docker. A sample Docker command for a new local instance is:

```bash
docker volume create n8n_data
docker run -d --name n8n --restart unless-stopped \
  -p 127.0.0.1:5678:5678 \
  -e GENERIC_TIMEZONE=Europe/Berlin -e TZ=Europe/Berlin \
  -v n8n_data:/home/node/.n8n \
  n8nio/n8n
```

Do not run this command if you already have an instance named `n8n`. For a repeatable deployment, pin a tested image tag or digest; the command uses the available default image for demonstration only. Docker and the computer must be running for scheduled work. Keep access local unless you have a deliberate secured deployment. Back up the volume securely and separately.

Open `http://localhost:5678` and complete the initial local account setup.

## 2. Import templates

Use the n8n editor workflow menu to import `workflows/jobscout-ai.json`, `workflows/error-handler.json` and `workflows/evaluation-sandbox.json`. Import the main workflow as inactive. Do not mix the sandbox with live processing or attach a production data table to it.

## 3. Gemini credential

Create a Google Gemini API credential in n8n with your own API key. Select it in the main `Message a model` node and sandbox `Gemini - Prompt v2` node. The original workflow selected `models/gemini-3.5-flash-lite`; use the model available to your account and re-run evaluation if you change the model or model parameters. Never add keys to exported JSON, this repository, screenshots or shell history.

## 4. Gmail send-only OAuth

Set up your own Google Cloud OAuth client and enable Gmail API in the same project. For a self-only application, Personal mode can be used if available; the original local deployment migrated from External/Testing to Personal mode. Follow Google's current onboarding and review its terms. The redirect URI must match the one displayed by your n8n credential. For the original localhost setup:

```text
http://localhost:5678/rest/oauth2-credential/callback
```

In n8n, create a Gmail OAuth credential with the custom scope:

```text
https://www.googleapis.com/auth/gmail.send
```

Authorize your own account, then assign that credential to the Gmail nodes in all imported workflows. Replace `your-email@example.invalid` with a recipient you control in all three nodes; the placeholder is intentionally not deliverable. Use HTML email type for main and sandbox; text for the error handler. Retain the CSV binary attachment configuration in the report nodes. Authorization can still be revoked or expire for other reasons; monitor errors.

## 5. Data table

Create an n8n Data Table called `processed_jobs` with these string columns:

| Column | Meaning |
|---|---|
| `url` | Canonical listing URL used as lookup and upsert key |
| `title` | Listing title |
| `company_name` | Employer |
| `screening_status` | `pass`, `review`, `not_suitable` |

Select this same table in main `If row does not exist` and `Upsert row(s)` nodes. The exported table selectors are intentionally blank and must be rebound. Verify both conditions compare `url` with the original item URL (`{{ $json.url }}`). The upsert should execute only after successful Gmail submission and `Restore Job Records`.

## 6. Personalize the profile and rules

The main and sandbox Gemini nodes share a generalized example profile based in Aachen: German B1, max 20h/week, accessible NRW or Germany-wide remote. Replace it with your own accurate profile. If language or hours limits differ, update the deterministic expressions in `Check Suitability` in both workflows as well; editing the LLM prompt alone does not change those thresholds. Keep the output schema in sync with `Validate AI Response`, `Initial Screening` and `Prepare Report`.

## 7. End-to-end test and publish

- Run the sandbox manually. Its input is synthetic and `Mock Report Items` deliberately overwrites statuses to test sorting and cards. It has no production upsert node. Set the test recipient and expect a test email with CSV; do not treat test cards as real opportunities.
- Link `AI Job Search - Error Handler` as the main workflow's error workflow in Settings. Publish the handler and verify a deliberate automated failure using a small separate disposable workflow (never inject a failure into live processing). Unpublish that disposable workflow after receipt.
- Test the main workflow manually. If there are no new listings, it stops at the data-table filter and sends no email. Do not clear the processed history to force a test.
- Verify the schedule is daily at 08:00, workflow timezone is `Europe/Berlin`, and the error handler is selected. In Schedule Trigger > Settings, verify **If Execution Is Missed** is **Run the Most Recent Missed Execution** and **Missed Execution Grace Period (Seconds)** is `0` (use the instance default). Confirm the durable scheduler is active. Test recovery in a safe test workflow by missing a scheduled time and observing one catch-up execution after the runtime resumes. An ordinary manual execution verifies the reporting path, not missed-run recovery. Verify batch size 1, Gemini retry enabled, and 5-second wait between calls in the target n8n version. Publish only after checking the data, email and upsert output.

The main API URL is `https://www.arbeitnow.com/api/job-board-api`. The current template does not follow pagination; its country pre-filter is based on the URL domain and can omit relevant listings. Check provider terms/limits and the returned response before adapting the crawler.
