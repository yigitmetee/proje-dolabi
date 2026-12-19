@echo off
chcp 65001 >nul
title PAKETAT
cd /d "%~dp0"
set "PATH=%PATH%;%USERPROFILE%\tools\node"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden kurup tekrar dene.
  pause
  exit /b 1
)
start "" http://localhost:8765/
node tools\serve.mjs . 8765
