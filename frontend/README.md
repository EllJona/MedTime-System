# MedTime Frontend (React + TypeScript)

SPA modular com Vite, Tailwind CSS v4, Zustand e lucide-react.

## Estrutura

```text
src/
├── components/          # UI isolada
│   └── modals/          # Medication, Profile, Delete
├── store/useMedStore.ts # Estado global + localStorage
├── types/index.ts       # Interfaces TypeScript
├── utils/schedule.ts    # Timeline, sobrecarga e sugestões
└── App.tsx
```

## Rodar

```bash
cd frontend
npm install
npm run dev
```

Abra http://127.0.0.1:5173/

Persistência: `localStorage` via Zustand (`medtime-storage-v1`).
