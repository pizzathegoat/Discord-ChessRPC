@echo off
cd /d "%~dp0"
if not exist "node_modules" (
  echo Dependencies are missing. Run setup.bat first.
  pause
  exit /b 1
)
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js LTS and try again.
  pause
  exit /b 1
)
node --max-old-space-size=128 --optimize-for-size server.js
