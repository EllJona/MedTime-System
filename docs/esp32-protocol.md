# MedTime — Protocolo ESP32

## Autenticação

- Registro (via app autenticada): `POST /devices/register`
- Chamadas do hardware: header `X-Device-Secret: <secret>`
- O QR Code de convite de cuidador **não** autentica o device.

## Sync de programação

`GET /devices/{device_id}/sync?known_version=N`

Resposta:

```json
{
  "configuration_version": 12,
  "needs_update": true,
  "schedule": {
    "device_id": "box-001",
    "configuration_version": 12,
    "generated_at": "2026-11-09T12:00:00Z",
    "doses": [
      {
        "dose_id": "uuid",
        "medication_id": 15,
        "medication_name": "Paracetamol",
        "scheduled_at": "2026-11-09T11:00:00Z",
        "quantity": 1,
        "unit": "tablet",
        "schedule_id": 3
      }
    ]
  }
}
```

Se `known_version` == versão atual, `needs_update=false` e `schedule=null`.

Também disponível: `GET /devices/{device_id}/schedule`.

## Eventos

`POST /devices/{device_id}/events`

```json
{
  "event_id": "uuid-unico-local",
  "dose_id": "uuid-da-dose",
  "event_type": "dose_released",
  "occurred_at": "2026-11-09T11:00:03Z"
}
```

Tipos: `dose_released`, `actuation_failed`, `missed_offline`, `heartbeat_detail`.

Idempotência: mesmo `(device_id, event_id)` → `duplicate: true`, sem novo efeito.

## Heartbeat

`POST /devices/{device_id}/heartbeat` atualiza `last_seen_at`.
