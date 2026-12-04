# MedTime — Contratos da API

Base URL local: `http://localhost:8000`  
Docs interativas: `/docs`

## Autenticação de usuários

Header: `Authorization: Bearer <jwt>`

| Método | Caminho | Descrição |
|--------|---------|-----------|
| POST | `/auth/register` | Cria user + patient + vínculo self |
| POST | `/auth/login` | Retorna JWT |
| GET/PUT | `/users/me` | Perfil + limite de pílulas |

## Pacientes e vínculos

| Método | Caminho |
|--------|---------|
| CRUD | `/patients`, `/patients/{id}` |
| POST | `/patients/{id}/invitations` |
| GET | `/invitations/{token}` |
| POST | `/invitations/{token}/accept` |
| POST | `/invitations/{token}/approve` |
| GET | `/patients/{id}/caregivers` |
| DELETE | `/patients/{id}/caregivers/{user_id}` |

## Medicamentos e tratamentos

Unidades aceitas: `tablet`, `capsule`.

Criação/atualização de schedule valida janela móvel de 60 minutos. Em conflito retorna **409** com:

```json
{
  "detail": {
    "detail": "Overload within 60-minute sliding window",
    "total_quantity": 4,
    "window_start": "...",
    "window_end": "...",
    "involved_times": ["..."],
    "suggestions": [
      { "kind": "delay_30m", "description": "...", "proposed_first_dose_at": "..." }
    ]
  }
}
```

## Doses

| Método | Caminho |
|--------|---------|
| GET | `/patients/{id}/doses` |
| GET | `/patients/{id}/doses/upcoming` |
| POST | `/doses/{id}/confirm` body `{ "status": "taken"|"not_taken" }` |

## Dispositivos (ESP32)

Auth: header `X-Device-Secret` (não usar JWT de usuário).

Ver [esp32-protocol.md](esp32-protocol.md).
