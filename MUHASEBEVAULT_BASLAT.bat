@echo off
title MuhasebeVault - Kuantum-Direncli Mali Arsiv Kasasi
cd /d "%~dp0"
echo ============================================================
echo   MuhasebeVault  -  http://localhost:3600
echo ============================================================
if not exist ".next" (
  echo Ilk calistirma: production build aliniyor...
  call npm run build
)
echo Sunucu baslatiliyor...
call npm run start
pause
