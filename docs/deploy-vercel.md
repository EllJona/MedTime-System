# Deploy grátis — Vercel (API da caixa) + Firebase Spark

O **painel** e a **API do ESP** sobem na Vercel (hobby free).  
**Auth + Firestore** ficam no Firebase **Spark** (sem Blaze).

## 1. Service Account (uma vez)

1. [Firebase Console → medtimes → Project settings → Service accounts](https://console.firebase.google.com/project/medtimes/settings/serviceaccounts/adminsdk)
2. **Generate new private key** → baixa o JSON
3. **Não** commit o arquivo

## 2. Projeto na Vercel

```bash
npx vercel login
npx vercel
```

No dashboard Vercel → Project → Settings → Environment Variables:

| Name | Value |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Conteúdo **inteiro** do JSON da service account (uma linha) |

Production + Preview.

## 3. Deploy

```bash
npx vercel --prod
```

URL típica: `https://medtime-xxx.vercel.app`

Endpoints:

- `GET/POST https://SEU-APP.vercel.app/api/deviceSync`
- `/api/deviceEvents`, `/api/deviceHeartbeat`, `/api/deviceRegister`, `/api/supplySession`

## 4. Firmware

Em `firmware/esp8266/secrets.h`:

```c
#define FUNCTIONS_BASE "https://SEU-APP.vercel.app/api"
```

(O sketch chama `FUNCTIONS_BASE + "/deviceSync"` etc.)

## 5. Front

Com deploy na mesma Vercel, o app usa `/api` no mesmo domínio (já configurado).

Opcional: Firebase Hosting pode continuar só como espelho; a fonte da API da caixa é a Vercel.

## Custo

- Vercel Hobby: grátis (limites generosos para demo/TCC)
- Firebase Spark: Auth + Firestore + (opcional) Hosting
- **Sem Blaze / sem cartão Firebase para Functions**
