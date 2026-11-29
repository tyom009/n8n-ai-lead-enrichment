const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const main = JSON.parse(fs.readFileSync(path.join(root, 'workflows/Main Workflow.json'), 'utf8'));
const processor = JSON.parse(fs.readFileSync(path.join(root, 'workflows/Processor (Sub-workflow).json'), 'utf8'));

function nodeCode(workflow, name) {
  const node = workflow.nodes.find(candidate => candidate.name === name);
  assert(node, `Missing node: ${name}`);
  return node.parameters.jsCode;
}

async function runCode(code, {items = [], json = {}, references = {}} = {}) {
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const input = {all: () => items};
  const reference = name => ({item: {json: references[name]}});
  return new AsyncFunction('$input', '$json', '$', code)(input, json, reference);
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = lines.shift().split(',');
  return lines.map(line => {
    const values = line.split(',');
    return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
  });
}

(async () => {
  const rows = parseCsv(fs.readFileSync(path.join(root, 'sample-data/leads.csv'), 'utf8'));
  const normalized = await runCode(nodeCode(main, 'Normalize and Deduplicate Leads'), {
    items: rows.map(row => ({json: row})),
  });
  assert.equal(rows.length, 25);
  assert.equal(normalized.length, 22);
  assert.equal(normalized[0].json.duplicates_removed, 3);
  assert.equal(normalized[0].json.source_count, 25);

  const configured = await runCode(nodeCode(processor, 'Project Config and Safe Lead ID'), {
    json: {company_name: 'No Website Ltd', website_url: '', email: 'hello@example.test'},
  });
  assert.equal(configured[0].json.lead_id, 'hello-example-test');
  assert.equal(configured[0].json.config.high_fit_min_score, 7);

  const baseLead = configured[0].json;
  const page = '<html><head><title>Example Co</title><meta name="description" content="Useful automation"></head><body><h1>Work faster</h1><p>We automate reports.</p></body></html>';
  const website = await runCode(nodeCode(processor, 'Extract Website Facts'), {
    json: {statusCode: 200, body: page},
    references: {'Project Config and Safe Lead ID': baseLead},
  });
  assert.equal(website[0].json.website_ok, true);
  assert.equal(website[0].json.website_headline, 'Work faster');
  assert.equal(website[0].json.website_description, 'Useful automation');

  const prepared = {
    ...website[0].json,
    score_started_ms: Date.now() - 10,
  };
  const score = await runCode(nodeCode(processor, 'Validate Score and Calculate Cost'), {
    json: {
      statusCode: 200,
      body: {
        choices: [{message: {content: JSON.stringify({industry: 'Software', size_estimate: '50-100', summary: 'Automation platform', score: 8, reason: 'Strong operational fit'})}}],
        usage: {prompt_tokens: 1000, completion_tokens: 200},
      },
    },
    references: {'Prepare AI Score Request': prepared},
  });
  assert.equal(score[0].json.score, 8);
  assert.equal(score[0].json.tier, 'high');
  assert.equal(score[0].json.total_tokens, 1200);
  assert.equal(score[0].json.estimated_cost_usd, 0);

  const summary = await runCode(nodeCode(main, 'Calculate Run Summary'), {
    items: [
      {json: {...score[0].json, source_count: 25, duplicates_removed: 3, tier: 'high', processing_status: 'completed', total_tokens: 1200, estimated_cost_usd: 0.0002}},
      {json: {...score[0].json, tier: 'medium', website_ok: false, processing_status: 'completed', total_tokens: 800, estimated_cost_usd: 0.0001}},
    ],
  });
  assert.equal(summary[0].json.leads_received, 25);
  assert.equal(summary[0].json.duplicates_removed, 3);
  assert.equal(summary[0].json.processed, 2);
  assert.equal(summary[0].json.website_failures, 1);
  assert.equal(summary[0].json.high_count, 1);
  assert.equal(summary[0].json.medium_count, 1);
  assert.equal(summary[0].json.total_tokens, 2000);

  console.log('Workflow code tests passed.');
})().catch(error => {
  console.error(error);
  process.exit(1);
});

