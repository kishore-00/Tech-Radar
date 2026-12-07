@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24.6 or newer from https://nodejs.org, then run this launcher again.
  pause
  exit /b 1
)
set "HOST=127.0.0.1"
if not defined PORT set "PORT=3000"
echo Open http://127.0.0.1:%PORT% after the server starts. Press Ctrl+C to stop.
node --use-env-proxy server.js
if errorlevel 1 pause
