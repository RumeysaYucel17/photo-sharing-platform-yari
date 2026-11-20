@echo off
REM Tek tikla tum sistemi acar (Docker Desktop acik olmali)
cd /d "%~dp0"
if not exist .env copy .env.local.example .env >nul
echo Sistem derleniyor ve baslatiliyor (ilk seferde 5-10 dakika surebilir)...
docker compose up -d --build
if errorlevel 1 (echo Docker baslatilamadi. Docker Desktop acik mi? & pause & exit /b 1)
echo Hazir olmasi bekleniyor...
:bekle
curl -fsS http://localhost/api/health >nul 2>&1
if errorlevel 1 (timeout /t 5 >nul & goto bekle)
echo.
echo Hazir: http://localhost
echo Yonetici girisi: admin@ornek.com / yonetici123
echo Durdurmak icin: docker compose down
start http://localhost
pause
