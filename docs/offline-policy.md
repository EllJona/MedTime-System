# MedTime — Política offline e recuperação

## Funcionamento local (firmware)

O ESP32 deve persistir:

- Programação vigente + `configuration_version`
- Fila de eventos não confirmados
- Relógio via NTP; RTC quando possível

Sem internet, o device **continua** liberando doses no horário programado.

## Doses atrasadas

**Não** liberar automaticamente doses cujo horário já passou após reboot/perda de energia.

Ao reconectar, o firmware pode enviar `missed_offline` para doses vencidas não liberadas. O servidor marca `not_taken` com anotação `[missed_offline]`.

## Sync ao voltar a rede

1. `GET /sync?known_version=...`
2. Se `needs_update`, substituir programação local
3. Reenviar eventos pendentes (FIFO)
4. Só remover da fila local após `accepted: true`
5. Eventos duplicados são seguros (idempotência)

## Alteração de programação offline

Se o servidor alterou tratamentos enquanto o device estava offline, a nova `configuration_version` prevalece no próximo sync. Doses futuras antigas são substituídas; histórico já confirmado no servidor não é alterado.

## Confirmação de ingestão

Liberação mecânica ≠ ingestão. Apenas cuidador/paciente autorizado confirma `taken` / `not_taken` na API.
