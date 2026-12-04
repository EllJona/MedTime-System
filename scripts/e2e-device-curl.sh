#!/usr/bin/env bash
# Simula sync + evento da caixa MedTime (Cloud Functions).
# Uso:
#   export DEVICE_ID=box-001 DEVICE_SECRET=demo-secret DOSE_ID=xxx
#   ./scripts/e2e-device-curl.sh

set -euo pipefail
BASE="${FUNCTIONS_BASE:-https://us-central1-medtimes.cloudfunctions.net}"
DEVICE_ID="${DEVICE_ID:-box-001}"
DEVICE_SECRET="${DEVICE_SECRET:-demo-secret}"
DOSE_ID="${DOSE_ID:?set DOSE_ID}"

echo "== sync =="
curl -sS "${BASE}/deviceSync?known_version=0" \
  -H "X-Device-Id: ${DEVICE_ID}" \
  -H "X-Device-Secret: ${DEVICE_SECRET}" | head -c 2000
echo
echo

echo "== event dose_released =="
curl -sS -X POST "${BASE}/deviceEvents" \
  -H "X-Device-Id: ${DEVICE_ID}" \
  -H "X-Device-Secret: ${DEVICE_SECRET}" \
  -H "Content-Type: application/json" \
  -d "{\"event_id\":\"e2e-$(date +%s)\",\"dose_id\":\"${DOSE_ID}\",\"event_type\":\"dose_released\",\"occurred_at\":\"$(date -u +%Y-%m-%dT%H:%M:%S.000Z)\"}"
echo
echo

echo "== heartbeat =="
curl -sS -X POST "${BASE}/deviceHeartbeat" \
  -H "X-Device-Id: ${DEVICE_ID}" \
  -H "X-Device-Secret: ${DEVICE_SECRET}" \
  -H "Content-Type: application/json" \
  -d "{}"
echo
