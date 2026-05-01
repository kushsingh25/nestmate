@echo off

echo Starting backend...
start cmd /k "cd backend && npm run dev"

echo Starting ML server...
start cmd /k "cd ml && venv\Scripts\activate && uvicorn main:app --reload --port 8000"

echo Starting frontend...
start cmd /k "cd frontend && npm run dev"

pause