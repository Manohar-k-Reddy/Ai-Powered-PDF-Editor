@echo off
REM ========================================
REM ScanScribe Frontend - Vercel Deployment
REM ========================================
echo.
echo ========================================
echo ScanScribe Frontend Deployment to Vercel
echo ========================================
echo.

REM Check if vercel CLI is installed
where vercel >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Vercel CLI is not installed!
    echo.
    echo Please install it first:
    echo   npm install -g vercel
    echo.
    pause
    exit /b 1
)

echo Checking environment variables...
echo.
echo IMPORTANT: Make sure you have set VITE_API_URL in Vercel Dashboard:
echo   1. Go to your Vercel project dashboard
echo   2. Settings -^> Environment Variables
echo   3. Add: VITE_API_URL = https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io
echo   4. Select: Production, Preview, and Development
echo.

set /p CONFIRM="Have you set the environment variable in Vercel Dashboard? (Y/N): "
if /i not "%CONFIRM%"=="Y" (
    echo.
    echo Please set the environment variable first, then run this script again.
    pause
    exit /b 0
)

echo.
echo ========================================
echo Deployment Options
echo ========================================
echo.
echo 1. Deploy to Production
echo 2. Deploy to Preview
echo 3. Cancel
echo.

set /p CHOICE="Select option (1-3): "

if "%CHOICE%"=="1" (
    echo.
    echo ========================================
    echo Deploying to Production...
    echo ========================================
    echo.
    vercel --prod
) else if "%CHOICE%"=="2" (
    echo.
    echo ========================================
    echo Deploying to Preview...
    echo ========================================
    echo.
    vercel
) else (
    echo.
    echo Deployment cancelled.
    pause
    exit /b 0
)

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ========================================
    echo ERROR: Deployment failed!
    echo ========================================
    echo.
    echo Troubleshooting:
    echo   1. Make sure you're logged in: vercel login
    echo   2. Check your internet connection
    echo   3. Verify environment variables in Vercel Dashboard
    echo.
    pause
    exit /b 1
)

echo.
echo ========================================
echo Deployment Complete!
echo ========================================
echo.
echo Next steps:
echo   1. Wait 1-2 minutes for deployment to propagate
echo   2. Visit your Vercel URL
echo   3. Test upload and image loading
echo   4. Check browser console for any errors
echo.
echo If images don't load:
echo   1. Verify VITE_API_URL is set in Vercel Dashboard
echo   2. Check CORS_ORIGINS is set in Azure Container App
echo   3. See AZURE_CORS_FIX.md for details
echo.
pause
