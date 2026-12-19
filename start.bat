@echo off
setlocal
cd /d "%~dp0"
set "PORT=3104"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required. Install Node.js, then run start.bat again.
  pause
  exit /b 1
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort %PORT% -State Listen -ErrorAction SilentlyContinue) { exit 1 }"
if errorlevel 1 (
  echo Port %PORT% is already in use. Close that server or change PORT in start.bat.
  pause
  exit /b 1
)

start "GeoResQ Server" /min node server.js
timeout /t 2 /nobreak >nul

powershell -NoProfile -Command "try { $response = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:%PORT%/' -TimeoutSec 3; if ($response.StatusCode -ne 200) { exit 1 } } catch { exit 1 }"
if errorlevel 1 (
  echo GeoResQ did not start. Check the minimized server window for errors.
  pause
  exit /b 1
)

set "URL=http://127.0.0.1:%PORT%/"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if exist "%CHROME%" (
  start "" "%CHROME%" "%URL%"
) else (
  start "" "%URL%"
)