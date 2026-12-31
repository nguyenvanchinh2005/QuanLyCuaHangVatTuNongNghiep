@echo off
title PHP Server - Quan Ly Cua Hang Vat Tu Nong Nghiep

cd /d "%~dp0"

echo Dang khoi dong PHP Server tai http://127.0.0.1:8000 ...
echo.

where php >nul 2>&1
if %errorlevel%==0 (
    php -S 127.0.0.1:8000 -t public server/router.php
) else if exist "C:\PHP\PHP\php.exe" (
    "C:\PHP\PHP\php.exe" -S 127.0.0.1:8000 -t public server/router.php
) else (
    echo Khong tim thay PHP. Hay cai dat PHP hoac them php.exe vao PATH.
)

pause
