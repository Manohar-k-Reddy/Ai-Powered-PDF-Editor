@echo off
REM Production build script for ScanScribe Frontend
echo ========================================
echo Building ScanScribe Frontend for Production
echo ========================================
echo.

echo Installing dependencies...
call npm install

echo.
echo Running linter...
call npm run lint

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Build failed: Linting errors found
    exit /b 1
)

echo.
echo Building production bundle...
call npm run build

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Build failed: Build errors occurred
    exit /b 1
)

echo.
echo ========================================
echo Build Complete!
echo ========================================
echo.
echo Production files are in: dist\
echo.
echo To deploy:
echo   1. Copy dist\ folder to web server
echo   2. Configure web server to serve static files
echo   3. Set up proper CORS headers
echo.
echo To preview locally:
echo   npm run preview
echo.
