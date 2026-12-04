# MedTime — Protocolo Device (1 roda / 30 cunhas)

Projeto Firebase: `medtimes`.

## Autenticação

| Quem | Como |
| --- | --- |
| App | `Authorization: Bearer <ID token>` |
| Caixa ESP | `X-Device-Id` + `X-Device-Secret` |

Base API (Vercel): `https://SEU-APP.vercel.app/api`

## Sync — `GET /deviceSync?known_version=N`

Doses com `slot_index` (0..29). `pending_command` em `schedule` ou raiz.

## Eventos — `POST /deviceEvents`

`dose_released` (hold 3s) marca dose como **taken**.

## Supply — `POST /supplySession` (app logado)

`action`: start | ack_slot | end

## Serial Mega ↔ ESP

SUPPLY_START, SUPPLY_END, SCHEDULE, TIME, ACK_SLOT, EVENT, ALERT

