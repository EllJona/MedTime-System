# MedTime — Setup Firebase / Firestore

Arquivos prontos nesta pasta:

| Arquivo | Uso |
|---------|-----|
| [`firebase-firestore-schema.json`](firebase-firestore-schema.json) | Campos e collections |
| [`firestore.rules`](firestore.rules) | Regras de segurança |
| [`firestore.indexes.json`](firestore.indexes.json) | Índices compostos |
| [`firebase-seed-example.json`](firebase-seed-example.json) | Exemplo de dados iniciais |

## 1. Collections para criar no Console

Crie estas collections (vazias no início):

1. `users`
2. `patients`
3. `patient_users`
4. `invitations`
5. `medications`
6. `schedules`
7. `dose_logs`
8. `devices`
9. `device_events`

## 2. Convenção de IDs (importante para as rules)

- `users/{uid}` → `uid` = Firebase Auth UID
- `patient_users/{patientId}_{uid}` → ID determinístico para as rules funcionarem
- `dose_logs/{uuid}` → UUID string
- demais → ID automático do Firestore

## 3. Fluxo mínimo ao cadastrar

1. Firebase Auth cria usuário → `uid`
2. Grava `users/{uid}`
3. Cria `patients/{patientId}`
4. Cria `patient_users/{patientId}_{uid}` com:
   - `relationship_type: "self"`
   - `status: "active"`
   - permissions todas `true`

## 4. Queries que o app precisa

```text
medications where patient_id == X and is_active == true
schedules   where patient_id == X and status in ['active','paused']
dose_logs   where patient_id == X order by scheduled_at
patient_users where user_id == uid and status == 'active'
```

## 5. Deploy das rules/indexes (CLI)

```bash
firebase init firestore
# copie firestore.rules e firestore.indexes.json para a raiz do projeto Firebase
firebase deploy --only firestore:rules,firestore:indexes
```

## 6. Auth

Use **Email/Password** no Firebase Authentication.  
Não salve senha no Firestore.

## 7. Observações

- Timestamps em UTC
- Soft-delete: `medications.is_active = false` / `schedules.status = "deleted"`
- Nunca apague `dose_logs` (histórico)
- ESP32: preferir escrever `device_events` via Cloud Functions (Admin SDK), não pelo client
