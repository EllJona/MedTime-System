# MedTime — Diagrama Entidade-Relacionamento

## Visão geral

```
users 1──0..1 patients (user_id)
users N──M patients via patient_users
patients 1──N invitations
patients 1──N medications
patients 1──N schedules
patients 1──N dose_logs
patients 1──N devices
medications 1──N schedules
schedules 1──N dose_logs
devices 1──N device_events
dose_logs 0..1──N device_events
```

## Tabelas

| Tabela | Papel |
|--------|--------|
| `users` | Contas de acesso (e-mail único, hash Argon2) |
| `patients` | Perfil clínico mínimo + limite de pílulas/60 min |
| `patient_users` | Vínculo self/caregiver + permissions JSON + status |
| `invitations` | Convites QR/e-mail com `token_hash`, expiração |
| `medications` | Cadastro (tablet/capsule), soft-delete via `is_active` |
| `schedules` | Tratamento por intervalo (`interval_minutes`) |
| `dose_logs` | Histórico independente com snapshot do medicamento |
| `devices` | Caixa ESP32 + `configuration_version` |
| `device_events` | Eventos brutos idempotentes `(device_id, external_event_id)` |

## Cardinalidades

- Um usuário pode ser paciente (`patients.user_id`) e/ou cuidador de vários pacientes.
- Um paciente pode ter vários cuidadores ativos.
- Uma caixa por paciente no MVP; modelo aceita várias (`devices.patient_id`).
- Exclusão de medicamento **não** apaga `dose_logs` (FK SET NULL + snapshot).

## Integridade

- E-mail único em `users`
- `device_identifier` único
- Evento externo único por dispositivo
- Quantidades e intervalos positivos (validação Pydantic + regras de serviço)
- Timestamps em UTC; apresentação em `America/Sao_Paulo`
