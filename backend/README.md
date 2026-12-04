# MedTime Backend

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload
pytest -q
```

Variáveis: veja `.env.example`.

Camadas:

- `models/` — tabelas SQLAlchemy
- `schemas/` — contratos Pydantic
- `routes/` — HTTP
- `services/` — regras de negócio
- `security/` — JWT, hash, permissões
