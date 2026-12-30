@echo off
setlocal
node "%~dp0control-windows.cjs" %*
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" (
  echo.
  echo No se pudo iniciar o completar la sesion. Revisa el mensaje anterior.
  pause
)
exit /b %RC%
