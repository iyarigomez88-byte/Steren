@echo off
cd /d "%~dp0"
if "%STEREN_BLE_SUFFIX%"=="" (echo Define STEREN_BLE_SUFFIX de tu dispositivo. & exit /b 2)
Radio.exe "%STEREN_BLE_SUFFIX%" 30
