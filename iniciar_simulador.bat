@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo Verificando si el puerto 8000 esta ocupado...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8000" ^| findstr "LISTENING"') do (
    echo Liberando proceso previo en puerto 8000 ^(PID %%a^)...
    taskkill /F /PID %%a >nul 2>&1
)

set "PYTHON_EXE="
if exist "%~dp0.venv\Scripts\python.exe" (
    "%~dp0.venv\Scripts\python.exe" -c "import uvicorn" >nul 2>&1
    if not errorlevel 1 set "PYTHON_EXE=%~dp0.venv\Scripts\python.exe"
)
if not defined PYTHON_EXE if exist "%~dp0venv\Scripts\python.exe" (
    "%~dp0venv\Scripts\python.exe" -c "import uvicorn" >nul 2>&1
    if not errorlevel 1 set "PYTHON_EXE=%~dp0venv\Scripts\python.exe"
)
if not defined PYTHON_EXE if exist "%~dp0backend\venv\Scripts\python.exe" (
    "%~dp0backend\venv\Scripts\python.exe" -c "import uvicorn" >nul 2>&1
    if not errorlevel 1 set "PYTHON_EXE=%~dp0backend\venv\Scripts\python.exe"
)
if not defined PYTHON_EXE set "PYTHON_EXE=python"

echo Iniciando Backend FastAPI en http://127.0.0.1:8000 ...
start "Backend - FastAPI" /D "%~dp0" cmd /k ""%PYTHON_EXE%" -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"

echo Iniciando Frontend React ^(Vite^) en http://localhost:5173 ...
start "Frontend - React" /D "%~dp0frontend" cmd /k "npm run dev"

timeout /t 4 /nobreak >nul
start "" "http://localhost:5173/"
