@echo off
title Khoi dong tat ca - Quan Ly Cua Hang Vat Tu Nong Nghiep

cd /d "%~dp0"

echo ============================================================
echo   KHOI DONG HE THONG QUAN LY CUA HANG VAT TU NONG NGHIEP
echo ============================================================
echo.

echo [1/3] Dang mo PHP Server (http://127.0.0.1:8000) ...
start "PHP Server" /D "%~dp0" "%~dp0KhoiDongPHP.bat"

echo [2/3] Dang mo AI Server (http://127.0.0.1:8001) ...
start "AI Server" /D "%~dp0AI_NongNghiep" "%~dp0AI_NongNghiep\KhoidongAI.bat"

echo [3/3] Dang mo Ngrok (port 8000) ...
where ngrok >nul 2>&1
if not errorlevel 1 (
    start "Ngrok Tunnel (8000)" cmd /k "ngrok http 8000"
) else (
    echo [CANH BAO] Khong tim thay ngrok trong PATH. Bo qua buoc mo ngrok.
)

timeout /t 3 /nobreak >nul

echo.
echo Dang mo trinh duyet tai http://127.0.0.1:8000 ...
start "" "http://127.0.0.1:8000"

echo.
echo Da khoi dong xong!
echo   - Website PHP : http://127.0.0.1:8000
echo   - AI API      : http://127.0.0.1:8001
echo   - Ngrok       : xem link Forwarding trong cua so Ngrok Tunnel
echo.
echo Giu 3 cua so PHP Server, AI Server va Ngrok mo trong khi su dung.
timeout /t 5 /nobreak >nul
