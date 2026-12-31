# Local setup and import

The three JSON files are portable, anonymized n8n workflow exports. They are inactive and contain recipient placeholders, no credential objects, no source-instance ID, no data table IDs, no linked error-workflow ID and a nonfunctional RSS placeholder.

## 1. Runtime

Use an n8n version compatible with the included node types (Data Tables, Code, Gemini and Gmail). For missed-execution recovery, Schedule Trigger 1.4 requires the durable scheduler (available from n8n 2.36 and enabled by default from 2.45). See the [Schedule Trigger documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.scheduletrigger/) for version and instance configuration requirements. A sample Docker command for a new local instance is:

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

Create a Google Gemini API credential in n8n with your own API key. Select it in the main `Message a model` node and sandbox `Gemini - Prompt v2` node. The template selects `models/gemini-3.5-flash-lite`; use the model available to your account and re-run evaluation if you change the model or model parameters. Never add keys to exported JSON, this repository, screenshots or shell history.

## 4. Gmail send-only OAuth

Set up your own Google Cloud OAuth client and enable Gmail API in the same project. For a self-only application, Personal mode can be used if available. Follow Google's current onboarding and review its terms. The redirect URI must match the one displayed by your n8n credential. For the example localhost setup:

```text
http://localhost:5678/rest/oauth2-credential/callback
```

In n8n, create a Gmail OAuth credential with the custom scope:

```text
https://www.googleapis.com/auth/gmail.send
```

Authorize your own account, then assign that credential to the Gmail nodes in all imported workflows. Replace `your-email@example.invalid` with a recipient you control in every Gmail node; the placeholder is intentionally not deliverable. Use HTML email type for main and sandbox; text for the error handler. Retain the PDF binary attachment configuration in the main report node and the CSV attachment in the synthetic sandbox. Configure the separate no-new-jobs Gmail node as well. Authorization can still be revoked or expire for other reasons; monitor errors.

## 5. Configure RSS sources

### RWTH Aachen

Create a job notification subscription using the official [RWTH job portal](https://jobs.rwth-aachen.de/) and replace the `https://example.invalid/rwth-feed.xml` placeholder in `RSS Read` with your own RSS URL. Keep the subscription address private. Check the portal terms, access conditions and permitted request rates.

`Fetch RWTH Job Details` requests one item per batch; `Limit` processes at most five new RSS items per run. The downstream HTML node depends on the portal's current CSS structure. Test a single record first and confirm title, details, description, original URL and `source` before increasing the limit. Set the limit in accordance with your model quota and provider terms; the shared fair budget limits model calls to 15 per execution, not per day.

If a TLS certificate-chain error occurs in a container, diagnose the chain and consult the service's official CA information. Only after authenticating the appropriate intermediate certificate (including its published fingerprint), mount the PEM read-only in the container and set `NODE_EXTRA_CA_CERTS` to its container path. Preserve and back up the existing n8n data volume before recreating any container. Never disable TLS verification or add unverified certificates. If the service corrects its chain, remove an unnecessary custom certificate after testing. No certificate, subscription code or local backup is included in this repository.

### Forschungszentrum Jülich

The public vacancy feed is listed on the [official RSS page](https://www.fz-juelich.de/de/ueber-uns/kontakt/rss). `Juelich RSS Read` uses the public feed URL with literal `++api++` in the path. In development, the percent-encoded path returned HTML rather than RSS; verify that the response is XML before troubleshooting extraction.

The Jülich branch filters titles, checks previous URLs, sorts by `isoDate` descending, and fetches at most five new linked recruitment pages. Confirm `Fetch Juelich Job Details` uses batch size 1 in the portable template. The HTML node extracts `script[type="application/ld+json"]` as an array; the Code node selects a JobPosting object and normalizes it per item. Start with a limit of 1, check the original RSS URL, employer, location and non-empty description, then raise the limit if the source terms and model quota permit. Treat unexpected/missing metadata as a failure to inspect, not as proof of ineligibility.

Use the official public feed and follow provider terms. Inspect and validate linked recruitment hosts before enabling unattended requests; URL checks are not yet enforced in code. Keep TLS verification enabled.

## 6. Additional public sources

`Configure Public APIs` defines Jobicy, Remotive, Greenhouse (Celonis) and Lever (Xentral, Doonails) boards. `Fetch Personio XML` reads the public GESIS feed; `Parse Personio XML` parses the response into JSON, including the `workzag-jobs` root. Add boards only after verifying their public endpoints and terms. Jooble is disabled. If enabling it, obtain an authorized key and keep it in local protected configuration; never publish the personalized workflow. Verify the source diagnostics after a test run.

## 7. Local PDF renderer

The main workflow expects Gotenberg at `http://jobscout-pdf:3000`. Use a private Docker network with no published Gotenberg port. With an existing running container named `n8n`, run:

~~~bash
docker network create --internal jobscout-pdf-net
docker network connect jobscout-pdf-net n8n
docker run -d --name jobscout-pdf --network jobscout-pdf-net \
  --restart unless-stopped gotenberg/gotenberg:9-chromium
docker exec n8n node -e "fetch('http://jobscout-pdf:3000/health').then(async r=>console.log(r.status,await r.text())).catch(console.error)"
~~~

If the network or container already exists, inspect it rather than recreating it; connect n8n only if not already attached. The health endpoint should return HTTP 200. If n8n is recreated, reattach it to this network. Pin a tested Gotenberg image digest for reproducibility. Keep n8n connected to its original network for public API access.

The main workflow builds the HTML in `Build PDF Report`, converts it to binary `index.html` in `Convert to File1`, then posts it as multipart form data in `Generate PDF`. The Chromium response is binary `data`. Gmail attaches that PDF. The workflow does not require exposing the renderer to the internet. Use the synthetic HTML preview for visual inspection before sending real reports.

## 8. Data table

Create an n8n Data Table called `processed_jobs` with these string columns:

| Column | Meaning |
|---|---|
| `url` | Canonical listing URL used as lookup and upsert key |
| `title` | Listing title |
| `company_name` | Employer |
| `screening_status` | `pass`, `review`, `not_suitable` |

Select this same table in main `Check New RWTH Jobs`, `Check New Juelich Jobs`, `If row does not exist` and `Upsert row(s)` nodes. The exported table selectors are intentionally blank and must be rebound. Verify the shared lookup and upsert compare `url` with `{{ $json.url }}`, while both early RSS lookups use `{{ $json.link }}`. The upsert should execute only after successful Gmail submission and `Restore Job Records`.

## 9. Personalize the profile and rules

The main and sandbox Gemini nodes share a fictional information-systems student example with commuting locations and B1 German / 20h per week as illustrative thresholds. Replace the profile with criteria appropriate to your use case. If language or hours limits differ, update the deterministic expressions in `Check Suitability` in both workflows as well; editing the LLM prompt alone does not change those thresholds. Keep the output schema in sync with `Validate AI Response`, `Initial Screening` and `Prepare Report`.

## 10. End-to-end test and publish

- Run the sandbox manually. Its input is synthetic and `Mock Report Items` deliberately overwrites statuses to test sorting and cards. It has no production upsert node. Set the test recipient and expect a test email with CSV; do not treat test cards as real opportunities.
- Link `AI Job Search - Error Handler` as the main workflow's error workflow in Settings. Publish the handler and verify a deliberate automated failure using a small separate disposable workflow (never inject a failure into live processing). Unpublish that disposable workflow after receipt.
- Test all five collection branches in isolation and with one branch returning zero items; verify the Merge inputs and counts.
- Test the main workflow manually. If there are no new listings, the no-new-jobs branch should send a separate status email without an attachment. Verify this in a safe test run; source failures may also leave no candidates. Do not clear the processed history to force a test.
- Verify the schedule is daily at 08:03, workflow timezone is `Europe/Berlin`, and the error handler is selected. In Schedule Trigger > Settings, verify **If Execution Is Missed** is **Run the Most Recent Missed Execution** and **Missed Execution Grace Period (Seconds)** is `0` (use the instance default). Confirm the durable scheduler is active. Test recovery in a safe test workflow by missing a scheduled time and observing one catch-up execution after the runtime resumes. An ordinary manual execution verifies the reporting path, not missed-run recovery. Verify loop batch size 1, Gemini retry enabled, the inter-call wait, and RSS request batch settings in the target n8n version. Publish only after checking the data, PDF attachment, links and upsert output. Unpublish an older main workflow if it would otherwise run on the same schedule.

The Arbeitnow API URL is `https://www.arbeitnow.com/api/job-board-api`. The current template does not follow pagination; its country pre-filter is based on the URL domain and can omit relevant listings. Check provider terms/limits and the returned response before adapting the crawler.
