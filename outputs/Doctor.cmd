@echo off
setlocal
cd /d "%~dp0"
set "NODE_EXE=node.exe"
where node.exe >nul 2>&1
if errorlevel 1 (echo Instala Node.js y agregalo al PATH. & exit /b 2)
"%NODE_EXE%" steren.cjs doctor
set "status=%errorlevel%"
if /i not "%~1"=="--sin-pausa" pause
exit /b %status%
