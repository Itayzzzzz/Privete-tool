@echo off
rem Builds the installer and the portable EXE on a Windows PC (needs Node.js 20+ ONLY on the build machine, never on the user's PC).
where node >nul 2>nul || (echo Node.js 20 or newer is required to BUILD. Get it from https://nodejs.org & pause & exit /b 1)
call npm install || (echo npm install failed & pause & exit /b 1)
call npm run smoke || (echo Smoke test failed - the app did not load correctly & pause & exit /b 1)
call npm run dist || (echo Build failed & pause & exit /b 1)
echo.
echo Done. Your files are in the "dist" folder:
dir /b dist\*.exe
pause
