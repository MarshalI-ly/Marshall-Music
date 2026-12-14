@echo off
title Build Marshall Music
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org ^(LTS^) and run this again. & pause & exit /b 1)
echo Installing packages...
call npm install || (echo npm install failed & pause & exit /b 1)
echo Building the .exe ^(this takes a minute or two^)...
call npm run dist || (echo Build failed & pause & exit /b 1)
echo.
echo Done! Installer is in the "dist" folder:
echo   MarshallMusic-Setup.exe     (installer)
explorer dist
pause
