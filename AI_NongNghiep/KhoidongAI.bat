@echo off
title AI Server - Quan Ly Cua Hang Vat Tu Nong Nghiep

cd /d "%~dp0"

echo Dang khoi dong AI Server tai http://127.0.0.1:8001 ...
echo (Lan dau load model AI co the mat 10-60 giay, vui long doi...)
echo.

if exist "%~dp0venv\Scripts\python.exe" (
    "%~dp0venv\Scripts\python.exe" -m uvicorn api_ai:app --host 127.0.0.1 --port 8001
) else (
    where python >nul 2>&1
    if not errorlevel 1 (
        python -m uvicorn api_ai:app --host 127.0.0.1 --port 8001
    ) else (
        echo Khong tim thay venv\Scripts\python.exe hoac Python trong PATH.
    )
)

pause
