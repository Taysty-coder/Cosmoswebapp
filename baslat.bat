@echo off
title COSMIC COMMAND
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo HATA: Python bulunamadi. https://www.python.org/downloads/ adresinden kur,
  echo       kurulumda "Add python.exe to PATH" kutusunu isaretle ve tekrar dene.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo HATA: Node.js bulunamadi. https://nodejs.org/ adresinden LTS surumunu kur ve tekrar dene.
  pause
  exit /b 1
)

if not exist "backend\.venv\Scripts\python.exe" (
  echo Sanal ortam olusturuluyor...
  python -m venv "backend\.venv"
)
if not exist "backend\.venv\Scripts\python.exe" (
  echo HATA: Python sanal ortami olusturulamadi. Python kurulumunu kontrol et.
  pause
  exit /b 1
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
if not exist "frontend\node_modules" (
  echo HATA: Frontend paketleri kurulamadi. Internet baglantini kontrol et.
  pause
  exit /b 1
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
