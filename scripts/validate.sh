#!/bin/sh
set -eu

root_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root_dir"

for file in workflows/*.json sample-data/webhook-payload.json; do
  jq empty "$file"
done

lead_count=$(awk 'END {print NR - 1}' sample-data/leads.csv)
if [ "$lead_count" -ne 25 ]; then
  echo "Expected 25 sample leads, found $lead_count" >&2
  exit 1
fi

duplicate_count=$(awk -F, 'NR > 1 {if (email[$4] || domain[$2]) duplicates++; else {email[$4]=1; domain[$2]=1}} END {print duplicates+0}' sample-data/leads.csv)
if [ "$duplicate_count" -ne 3 ]; then
  echo "Expected 3 duplicates, found $duplicate_count" >&2
  exit 1
fi

broken_count=$(awk -F, 'NR > 1 && $2 ~ /broken-beacon.test|missing-metric.test/ {count++} END {print count+0}' sample-data/leads.csv)
if [ "$broken_count" -ne 2 ]; then
  echo "Expected 2 broken websites, found $broken_count" >&2
  exit 1
fi

if rg -n --hidden -g '!.git/**' -g '!.env' '(sk-[A-Za-z0-9_-]{20,}|pat[A-Za-z0-9]{20,}|Bearer[[:space:]]+[A-Za-z0-9_-]{20,})' .; then
  echo "Possible secret found" >&2
  exit 1
fi

docker compose --env-file .env.example config --quiet
node tests/workflow-code.test.js
echo "Validation passed: JSON, sample data, secret scan, and Docker Compose configuration."

