@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Instale Node.js LTS, feche o terminal e tente novamente. & pause & exit /b 1)
if not exist node_modules\vite\bin\vite.js (
  call npm.cmd install
  if errorlevel 1 (echo Falha ao instalar dependencias. & pause & exit /b 1)
)
call npm.cmd run dev -- --open
pause
