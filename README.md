# MedTime

Sistema inteligente de gerenciamento e dispensação de medicamentos (API + SPA + contratos ESP32).

## Stack

- **Backend:** Python 3.11+, FastAPI, SQLAlchemy 2, Pydantic v2, JWT, Argon2
- **Banco:** MySQL 8 (produção) ou SQLite (dev/testes locais)
- **Frontend:** React + TypeScript + Vite + Tailwind + Zustand (`frontend/`)

## Setup rápido

### Backend (API)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Docs: `http://localhost:8000/docs`

### Frontend (React SPA)

```bash
cd frontend
npm install
npm run dev
```

App: `http://127.0.0.1:5173/` (estado em localStorage via Zustand)

### MySQL

No `.env`:

```env
DATABASE_URL=mysql+pymysql://usuario:senha@localhost:3306/medtime
```

Crie o schema no MySQL Workbench; as tabelas são criadas no startup.

## Estrutura

```text
MedTime System/
├── backend/app/     # API (models, schemas, routes, services, security)
├── backend/tests/   # 18 cenários obrigatórios
├── frontend/        # React + TS + Zustand (SPA modular)
└── docs/            # ER, contratos API, protocolo ESP32, política offline
```

## Fluxo MVP

1. Cadastro → user + patient + vínculo `self`
2. Cadastro de medicamentos (tablet/cápsula) e tratamentos por intervalo
3. Validação de sobrecarga (janela móvel 60 min)
4. Confirmação Tomar/Pular na agenda
5. Convite de cuidador (token/QR + aprovação)
6. Device ESP32: sync versionada + eventos idempotentes

## Testes

```bash
cd backend
pytest -q
```

## Aviso

O MedTime organiza e registra administração de medicamentos. **Não** substitui orientação médica nem altera automaticamente doses ou intervalos prescritos.
