@echo off
setlocal
title Event Wall - Desktop Control and guest phone
cd /d "%~dp0"
set "PHONE_PORT=6811"
set "PREVIEW=http://127.0.0.1:%PHONE_PORT%/phone"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to run the guest preview.
  pause
  exit /b 1
)
call :ready
if not errorlevel 1 goto open
start "Event Wall - Android preview server" /min node tools\phone-preview.js
for /l %%i in (1,1,15) do (
  call :ready
  if not errorlevel 1 goto open
)
echo Could not start the preview. Check that port %PHONE_PORT% is available.
pause
exit /b 1

:ready
node -e "fetch('%PREVIEW%',{signal:AbortSignal.timeout(1000)}).then(r=>r.text()).then(s=>process.exit(s.includes('Phone preview')?0:1)).catch(()=>process.exit(1))"
exit /b %errorlevel%

:open
if /i "%~1"=="--server-only" exit /b 0
start "" "%PREVIEW%"
