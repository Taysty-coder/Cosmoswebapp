@echo off
title COSMIC COMMAND
cd /d "%~dp0"

if not exist "backend\.venv\Scripts\python.exe" (
  echo Sanal ortam olusturuluyor...
  python -m venv "backend\.venv"
)

echo Backend paketleri kontrol ediliyor...
"backend\.venv\Scripts\python.exe" -m pip install -q -r "backend\requirements.txt"
if errorlevel 1 (
  echo.
  echo HATA: Backend paketleri kurulamadi. Internet baglantini kontrol et.
  pause
  exit /b 1
)

if not exist "frontend\node_modules" (
  echo Frontend paketleri kuruluyor...
  pushd frontend
  call npm install
  popd
)

rem Onceki calistirmadan kalan backend (8000) ve frontend (5173) sureclerini kapat.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat-yardimci.ps1" -Kapat
if errorlevel 1 (
  pause
  exit /b 1
)

echo Backend baslatiliyor...
start "ASTRA Backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"

echo Frontend baslatiliyor...
start "COSMIC Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo Sunucular bekleniyor...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baslat-yardimci.ps1" -Denetle

echo Tarayici aciliyor...
start http://localhost:5173

echo.
echo Site: http://localhost:5173
echo Kapatmak icin acilan iki terminal penceresini kapat.
