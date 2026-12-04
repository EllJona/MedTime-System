# Deploy Firebase (medtimes)

## Uma vez

```bash
npm install
npx firebase-tools login --no-localhost
# abra a URL, copie o código e rode:
# npx firebase-tools login <authorizationCode>
```

No Console: Authentication → Sign-in method → **Email/Password** → Enable.

## Build + deploy

```bash
npm run deploy
```

Equivale a build do SPA + Functions e:

```bash
npx firebase-tools deploy --only hosting,firestore:rules,firestore:indexes,functions
```

Só hosting/rules/indexes:

```bash
npm run deploy:hosting
```

## URLs

- App: https://medtimes.web.app
- Functions: https://us-central1-medtimes.cloudfunctions.net/{deviceRegister|deviceSync|deviceEvents|deviceHeartbeat}
