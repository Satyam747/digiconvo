@echo off
title DigiConvo POS - Windows 1-Click Setup
echo ============================================
echo   DigiConvo POS - Windows Counter Setup
echo ============================================
echo.
set /p SLUG=Enter Restaurant ID (e.g. velvet-lounge): 
if "%SLUG%"=="" (
  echo Restaurant ID is required.
  pause
  exit /b
)

set "URL=https://www.digiconvo.in/restaurant/qrorder/test/dashboard.html?restaurant=%SLUG%"
set "BROWSER="

if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" set "BROWSER=C:\Program Files\Google\Chrome\Application\chrome.exe"
if "%BROWSER%"=="" if exist "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" set "BROWSER=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
if "%BROWSER%"=="" if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" set "BROWSER=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if "%BROWSER%"=="" if exist "C:\Program Files\Microsoft\Edge\Application\msedge.exe" set "BROWSER=C:\Program Files\Microsoft\Edge\Application\msedge.exe"

if "%BROWSER%"=="" (
  echo Chrome or Edge was not found on this PC.
  pause
  exit /b
)

powershell -NoProfile -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\DigiConvo POS.lnk'); $s.TargetPath='%BROWSER%'; $s.Arguments='--kiosk-printing --app=%URL%'; $s.Save()"

echo.
echo [OK] Desktop shortcut "DigiConvo POS" created with 1-click silent printing!
echo Opening DigiConvo POS now...
start "" "%BROWSER%" --kiosk-printing --app="%URL%"
timeout /t 3 >nul
