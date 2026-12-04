"""Pytest fixtures — file-based SQLite DB shared by app engine and TestClient."""

import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

TEST_DB = ROOT / "test_medtime.db"
if TEST_DB.exists():
    TEST_DB.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["JWT_SECRET"] = "test-secret"
os.environ["INVITE_EXPIRE_HOURS"] = "48"

from app.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.database import Base, SessionLocal, engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app import models  # noqa: F401,E402
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(autouse=True)
def clean_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client():
    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def register(client):
    def _register(email="user@example.com", password="secret123", name="Usuario", limit=3, **extra):
        payload = {
            "name": name,
            "email": email,
            "password": password,
            "max_pills_per_60_minutes": limit,
            **extra,
        }
        res = client.post("/auth/register", json=payload)
        assert res.status_code == 200, res.text
        return res.json()

    return _register


@pytest.fixture()
def auth_header(register):
    data = register()
    return {"Authorization": f"Bearer {data['access_token']}"}, data
