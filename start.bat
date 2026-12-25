@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto dependencies
where py >nul 2>&1
if errorlevel 1 (
  python -m venv .venv
) else (
  py -3 -m venv .venv
)
if errorlevel 1 goto failed
:dependencies
if exist ".venv\installed" goto serve
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
echo ready>".venv\installed"
:serve
if exist "out\index.html" goto run
call npm ci
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
:run
".venv\Scripts\python.exe" server.py --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup failed. Check that Python 3.11 or newer is installed and port 8000 is free.
pause
exit /b 1
