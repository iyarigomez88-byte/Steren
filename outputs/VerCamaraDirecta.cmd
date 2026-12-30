@echo off
setlocal
if exist "%~dp0..\.venv\Scripts\python.exe" (
  "%~dp0..\.venv\Scripts\python.exe" "%~dp0camera_direct.py" %*
  goto done
)
where py >nul 2>nul
if errorlevel 1 (
  python "%~dp0camera_direct.py" %*
) else (
  py -3 "%~dp0camera_direct.py" %*
)
:done
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" pause
exit /b %RC%
