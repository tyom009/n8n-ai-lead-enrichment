# Airtable setup

Create one Airtable base and import the three CSV files from `airtable-templates/` as three tables:

- `Leads`
- `Error Log`
- `Runs`

Keep the field names exactly as they appear in the CSV files. Airtable can infer most field types. After importing, change these fields if needed:

## Leads

| Field | Type |
|---|---|
| Score | Number, integer |
| Website OK | Checkbox |
| Tokens | Number, integer |
| Estimated Cost USD | Currency or number, 6 decimal places |
| Processed At | Date with time |

`Lead ID` must stay unique in practice. The workflow uses Airtable's `performUpsert` feature and merges on this field.

## Error Log

| Field | Type |
|---|---|
| Timestamp | Date with time |
| Execution URL | URL |

## Runs

| Field | Type |
|---|---|
| Started At | Date with time |
| Finished At | Date with time |
| All count and token fields | Number, integer |
| Estimated Cost USD | Currency or number, 6 decimal places |
| Cost Per Lead USD | Currency or number, 6 decimal places |

## Personal access token

Create an Airtable personal access token with these scopes:

- `data.records:read`
- `data.records:write`
- `schema.bases:read`

Give the token access only to this demo base. In n8n, create a **Header Auth** credential named `Airtable PAT`:

- Header name: `Authorization`
- Header value: `Bearer YOUR_AIRTABLE_TOKEN`

Do not put the token in `.env`, a Code node, a workflow JSON file, or Git.

