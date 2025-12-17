@echo off
echo ========================================
echo  ScanScribe - STAGING Mode
echo  Frontend: localhost:5173
echo  Backend:  Azure (deployed)
echo ========================================
echo.

cd frontend
call npm run dev:staging
