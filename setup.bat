@echo off
cd /d "%~dp0"
npm install
if errorlevel 1 pause
