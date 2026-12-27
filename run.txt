
@echo off
title DalaShift

cd /d "%~dp0web"

echo.
echo Starting DalaShift server...
echo.

call npx vite --host 127.0.0.1 --port 5173 --strictPort

pause
