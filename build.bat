@echo off
REM Build both backend and frontend for production
echo ========================================
echo Building ScanScribe for Production
echo ========================================
echo.

echo Building Backend...
cd backend
call build.bat
if %ERRORLEVEL% NEQ 0 (
    echo Backend build failed!
    cd ..
    exit /b 1
)
cd ..

echo.
echo Building Frontend...
cd frontend
call build.bat
if %ERRORLEVEL% NEQ 0 (
    echo Frontend build failed!
    cd ..
    exit /b 1
)
cd ..

echo.
echo ========================================
echo Build Complete!
echo ========================================
echo.
echo Backend distribution: backend\dist\
echo Frontend distribution: frontend\dist\
echo.
