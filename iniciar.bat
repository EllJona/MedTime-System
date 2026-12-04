@echo off
cd /d "%~dp0backend"
if not exist .venv (
  python -m venv .venv
  call .venv\Scripts\activate
  pip install -r requirements.txt
) else (
  call .venv\Scripts\activate
)
echo.
echo MedTime em http://localhost:8000/
echo Docs em http://localhost:8000/docs
echo.
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
