# MedTime Firmware — Mega+WiFi R3 (1 roda / 3 servos)

## Hardware MVP

| Peça | Modelo | Função |
| --- | --- | --- |
| Roda | 30 cunhas (1 impressa) | Estoque sequencial |
| Servo roda | **MG996R 360°** (contínuo) | Avança 1 cunha por passo |
| Servo tampa | **SG90 180°** | Abre/fecha carga (cima) |
| Servo despejo | **SG90 180°** | Libera por baixo após hold 3s |
| Botão | digital INPUT_PULLUP | Abastecer = clique; dose = hold 3s |
| Alto-falante | futuro | Pino reservado; MVP usa notificação web |

### Pinout Mega (ajustar na bancada)

| Sinal | Pino |
| --- | --- |
| MG996R (roda) | D2 |
| SG90 tampa | D3 |
| SG90 despejo | D4 |
| Botão | D8 (GND no outro terminal) |
| Speaker (futuro) | D7 |
| Serial3 ↔ ESP | 14 / 15 |

### MG996R contínuo

Calibre `WHEEL_STEP_MS` em `mega2560.ino` até 1 passo = exatamente 1 cunha (1/30 volta).  
Teste: `write(90)` — se girar sem parar, é contínuo.

### DIP (Mega+WiFi)

1. Grave Mega com USB→Mega; ESP com USB→ESP.  
2. Runtime: ponte Mega↔ESP ligada.  
3. Copie `esp8266/secrets.h.example` → `secrets.h`.
4. `FUNCTIONS_BASE` = URL Vercel + `/api` (sem Blaze). Ver [`docs/deploy-vercel.md`](../docs/deploy-vercel.md).

## Modos do botão

| Estado | Botão | Efeito |
| --- | --- | --- |
| `SUPPLY` | clique curto | Confirma cunha + avança roda |
| `DOSE_WAIT` | hold ≥ 3 s | Abre despejo + envia `dose_released` |

## Protocolo Serial

Ver [`docs/device-protocol.md`](../docs/device-protocol.md).
