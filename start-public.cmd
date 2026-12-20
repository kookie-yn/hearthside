@echo off
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found on your PATH.
  exit /b 1
)

echo Starting Hearthside on http://localhost:3000 ...
start "Hearthside server" cmd /c "node server.js"
timeout /t 2 /nobreak >nul

echo Opening a public Cloudflare tunnel. Copy the https://...trycloudflare.com URL below.
echo This URL changes every time you restart this script.
echo.
"%~dp0tools\cloudflared.exe" tunnel --no-autoupdate --url http://localhost:3000
