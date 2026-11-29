@echo off
title Controles - Servidor
pushd "%~dp0"
if errorlevel 1 (
  echo No se pudo entrar en la carpeta del proyecto.
  pause
  exit /b 1
)
echo Iniciando Controles en http://localhost:3000 ...
node server.js
echo.
echo El servidor se detuvo.
pause
popd
