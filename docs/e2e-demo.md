# Demo ponta a ponta — App → Firestore → Device → Confirmação

## Pré-requisitos

1. Firebase Console (`medtimes`): Auth **Email/Password** ligado.
2. Deploy: rules, indexes, hosting, functions (ver abaixo).
3. Conta demo ou cadastro no SPA.

## Deploy

```bash
cd frontend && npm ci && npm run build && cd ..
cd functions && npm ci && npm run build && cd ..
firebase deploy --only hosting,firestore:rules,firestore:indexes,functions
```

URL: https://medtimes.web.app

## Checklist do fluxo

1. Abrir o SPA → **Entrar com demo** (ou cadastrar).
2. Criar / editar um remédio na aba tratamentos → gera `dose_logs` `scheduled`.
3. Registrar device (uma vez):

```bash
# Obtenha ID token no DevTools após login:
# await firebase.auth().currentUser.getIdToken()
curl -X POST "https://us-central1-medtimes.cloudfunctions.net/deviceRegister" \
  -H "Authorization: Bearer <ID_TOKEN>" \
  -H "Content-Type: application/json" \
  -d "{\"patient_id\":\"<PATIENT_ID>\",\"device_identifier\":\"box-001\",\"device_secret\":\"demo-secret\"}"
```

4. Sync da caixa:

```bash
curl "https://us-central1-medtimes.cloudfunctions.net/deviceSync?known_version=0" \
  -H "X-Device-Id: box-001" \
  -H "X-Device-Secret: demo-secret"
```

5. Simular liberação:

```bash
curl -X POST "https://us-central1-medtimes.cloudfunctions.net/deviceEvents" \
  -H "X-Device-Id: box-001" \
  -H "X-Device-Secret: demo-secret" \
  -H "Content-Type: application/json" \
  -d "{\"event_id\":\"evt-1\",\"dose_id\":\"<DOSE_ID>\",\"event_type\":\"dose_released\",\"occurred_at\":\"2026-11-12T15:00:00.000Z\"}"
```

6. No app, confirmar dose na agenda → status `taken` / `not_taken`.
7. Heartbeat opcional:

```bash
curl -X POST "https://us-central1-medtimes.cloudfunctions.net/deviceHeartbeat" \
  -H "X-Device-Id: box-001" \
  -H "X-Device-Secret: demo-secret" \
  -H "Content-Type: application/json" \
  -d "{}"
```

Script auxiliar: [`scripts/e2e-device-curl.sh`](../scripts/e2e-device-curl.sh).
