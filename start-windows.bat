@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Instale Node.js LTS e reabra o terminal. & pause & exit /b 1)
if not exist package.json (echo Pasta incompleta. Extraia o ZIP inteiro. & pause & exit /b 1)
echo Apex Rush V12.2 - Windows
 echo [1] Vite local (recomendado)
 echo [2] CDN (sem instalar dependencias)
choice /C 12 /N /M "Escolha 1 ou 2: "
if errorlevel 2 goto cdn
if not exist node_modules\vite\bin\vite.js (
 call npm.cmd install
 if errorlevel 1 (echo Falha no npm. Use a opcao CDN ao executar novamente. & pause & exit /b 1)
)
call npm.cmd run dev -- --open
pause
exit /b
:cdn
echo Abra http://localhost:4173 no navegador.
call npm.cmd run cdn
pause
