@echo off
title PHP Server - Quan Ly Cua Hang Vat Tu Nong Nghiep

cd /d "%~dp0"

echo Dang khoi dong PHP Server...
echo Mo trinh duyet: http://127.0.0.1:8000
echo.

php -S 127.0.0.1:8000 -t public server/router.php

pause