#!/bin/bash
set -euo pipefail
umask 077
cd /opt/peerivo/symphony/corpus-worker
export SYMPHONY_WORKER_STATE=/var/lib/peerivo/symphony-worker
export SYMPHONY_EDITORIAL_FIXTURE=/opt/peerivo/symphony/search-quality-20261214/fixtures/patristic/section-summaries-v1.json
export SYMPHONY_AI_ENABLED=true SYMPHONY_PATRISTIC_SUMMARY_ENABLED=true SYMPHONY_COMPACT_SEARCH_ENABLED=true SYMPHONY_PUBLIC_AI_ENABLED=true
export SYMPHONY_AI_ENDPOINT=https://foundation-models.api.cloud.ru/v1/chat/completions
export SYMPHONY_AI_ALLOWED_ORIGIN=https://foundation-models.api.cloud.ru
export SYMPHONY_AI_MODEL=GigaChat/GigaChat-4-708B-A41
python3 scripts/collect-question-sources.py
/root/.nvm/versions/node/v24.15.0/bin/node --import tsx scripts/corpus-worker.ts
python3 scripts/corpus-worker-notify.py
