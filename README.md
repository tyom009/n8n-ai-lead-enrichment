# AI Lead Enrichment Workflow in n8n

This project turns a CSV or webhook payload into researched and scored B2B leads. It removes duplicates, reads company websites, asks Groq for a structured fit score, creates two personalized opening lines for high-fit leads, and stores the results and run metrics in Airtable.

The demo uses fictional contacts and fictional company websites hosted locally in Docker. It does not find or send emails.

## Architecture

```text
Browser / webhook
       |
       v
  n8n main  ------> PostgreSQL (workflows and execution data)
       |
       v
     Redis  ------> n8n worker (runs workflow jobs)
                         |
          +--------------+--------------+
          |              |              |
          v              v              v
   local demo sites     Groq API    Airtable API
```

Business flow:

```text
CSV or webhook
  -> normalize fields
  -> deduplicate by email or root domain
  -> process each lead
       -> fetch website
       -> log broken website and continue
       -> score against the ideal customer
       -> if score >= 7, write two openers
       -> upsert the lead in Airtable
  -> calculate run totals, tokens, cost, and cost per lead
  -> save the run in Airtable
```

PostgreSQL stores n8n's permanent application data. Redis is the queue. The worker executes jobs. Airtable stores the business results.

## What is included

- `workflows/Main Workflow.json`: CSV/webhook intake, normalization, deduplication, processing, and run summary.
- `workflows/Processor (Sub-workflow).json`: website enrichment, Groq scoring, opener generation, token tracking, and Airtable upsert.
- `workflows/Error Logger.json`: website, AI, and workflow error records.
- `sample-data/leads.csv`: 25 fictional leads, including 3 duplicates and 2 broken websites.
- `demo-sites/`: 20 local fictional company websites for reliable scraping.
- `airtable-templates/`: table headers for Airtable.

Apollo and Clearbit are intentionally not used. The demo completes with website data, Groq, and Airtable only.

## Run locally

### 1. Prepare the environment

You need Docker Desktop, a Groq API key, and an Airtable account.

```sh
cp .env.example .env
```

Replace the two `CHANGE_ME` values in `.env`. Generate strong values, for example:

```sh
openssl rand -base64 32
```

### 2. Start the infrastructure

```sh
docker compose up -d
```

Open [http://localhost:5678](http://localhost:5678), create the local n8n owner account, and wait until the worker is ready.

The project pins the n8n stable version used during development. Review the n8n release notes before changing `N8N_VERSION`.

### 3. Prepare Airtable

Follow [docs/airtable-setup.md](docs/airtable-setup.md). Copy the Airtable base ID from its URL. It begins with `app`.

### 4. Create two n8n credentials

Create **Header Auth** credentials in n8n:

1. `Groq API`
   - Name: `Authorization`
   - Value: `Bearer YOUR_GROQ_API_KEY`
2. `Airtable PAT`
   - Name: `Authorization`
   - Value: `Bearer YOUR_AIRTABLE_TOKEN`

The workflows contain only credential names and placeholder IDs, never secret values. After import, open each HTTP node with a warning and select the matching credential.

### 5. Import and configure workflows

Import the JSON files in this order:

1. `Error Logger.json`
2. `Processor (Sub-workflow).json`
3. `Main Workflow.json`

In `Processor (Sub-workflow)`, open **Project Config and Safe Lead ID** and replace `appCHANGE_ME` with your Airtable base ID. This is also the single place to change:

- `product_value`
- `ideal_customer`
- `tone`
- model and token prices
- score boundary

In `Error Logger`, replace the fallback `appCHANGE_ME` in **Normalize Error Details**. This fallback is used only for unexpected workflow-level failures that do not include processor configuration.

Then connect the imported sub-workflows in the editor:

1. In the Main workflow, open **Process Each Lead** and select `Lead Enrichment - Processor`.
2. In the Processor workflow, open **Log Website Error**, **Log Scoring Error**, and **Log Opener Error**; select `Lead Enrichment - Error Logger` in each node.

Select `Lead Enrichment - Error Logger` as the error workflow in the Main and Processor workflow settings if n8n did not keep the imported link. Publish the Error Logger, Processor, and Main workflows.

### 6. Run the sample CSV

Open `Lead Enrichment - Main` and select **Execute Workflow**. The manual branch reads `/files/leads.csv` from the mounted `sample-data` directory.

Expected input checks:

- 25 received
- 3 duplicates removed
- 22 unique leads processed
- 2 website failures logged without stopping the run

The exact high/medium/low counts depend on the model response.

The Main workflow processes leads sequentially with a 15-second delay. The Groq HTTP nodes also retry temporary failures, which keeps the full sample batch within common free-plan rate limits.

### 7. Test the webhook

Publish the Main workflow, then run:

```sh
curl -X POST http://localhost:5678/webhook/lead-enrichment \
  -H 'Content-Type: application/json' \
  --data @sample-data/webhook-payload.json
```

## Scoring rules

- 1–3: low fit
- 4–6: medium fit
- 7–10: high fit

Only high-fit leads receive openers. Normal code applies the tier boundary, so the result does not depend on the model spelling a tier correctly.

## Cost and latency

Each Groq call records input tokens, output tokens, estimated cost, and latency. The demo uses `openai/gpt-oss-20b` and currently records estimated cost as zero. Check Groq's current pricing and update the project config before using a paid plan.

The Runs table stores total cost and cost per processed lead. Website failures use no extra LLM call beyond normal scoring and are still visible in Error Log.

## Validate the repository

```sh
./scripts/validate.sh
```

The script checks workflow JSON, the sample counts, possible committed secrets, and the Docker Compose configuration.

## Results to capture

After a successful run, prepare these portfolio screenshots at 1600×1000 or larger:

1. Main n8n workflow with named nodes.
2. Airtable Leads view showing scores, tiers, and high-fit openers.
3. Airtable Runs and Error Log views showing totals and two broken websites.

For the 60–90 second video, show the business problem, start one run, show the three use cases, and finish on the run metrics.

## Limitations

- The included websites are local fixtures, so the demo is stable but it does not prove difficult real-world scraping.
- JavaScript-rendered sites, bot protection, and robots policies need a production scraping design.
- The included sequential loop is intentionally conservative for Groq's free plan. Production throughput should be tuned to the active model's current rate limits.
- Airtable field names must match the templates exactly.
- The error workflow must be published; n8n does not run Error Trigger during manual tests.
- No email sending, personal-data discovery, CRM integration, or custom frontend is included.

## Later

- Add a dead-letter review flow for failures that remain after retries.
- Add an optional Telegram run notification.
- Replace local fixtures with an approved production scraping service.
- Add automated evaluation for score quality and opener grounding.

