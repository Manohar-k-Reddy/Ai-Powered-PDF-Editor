@echo off
REM ========================================
REM ScanScribe Backend - Docker Build & Push
REM ========================================
echo.
echo ========================================
echo ScanScribe Backend Deployment
echo ========================================
echo.

REM Get current version from user
set /p VERSION="Enter version number (e.g., 1.6.0): "

if "%VERSION%"=="" (
    echo Error: Version number is required!
    pause
    exit /b 1
)

echo.
echo Building Docker image with tags:
echo   - ghcr.io/manohar-k-reddy/scanscribe-backend:latest
echo   - ghcr.io/manohar-k-reddy/scanscribe-backend:v%VERSION%
echo.

REM Confirm before proceeding
set /p CONFIRM="Continue with build? (Y/N): "
if /i not "%CONFIRM%"=="Y" (
    echo Build cancelled.
    pause
    exit /b 0
)

echo.
echo ========================================
echo Step 1: Building Docker Image
echo ========================================
echo.

docker build -t ghcr.io/manohar-k-reddy/scanscribe-backend:latest -t ghcr.io/manohar-k-reddy/scanscribe-backend:v%VERSION% -f Dockerfile .

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ========================================
    echo ERROR: Docker build failed!
    echo ========================================
    pause
    exit /b 1
)

echo.
echo ========================================
echo Build successful!
echo ========================================
echo.

REM Confirm before pushing
set /p PUSH="Push images to GitHub Container Registry? (Y/N): "
if /i not "%PUSH%"=="Y" (
    echo Push cancelled. Images built locally.
    pause
    exit /b 0
)

echo.
echo ========================================
echo Step 2: Pushing to GitHub Container Registry
echo ========================================
echo.

echo Pushing latest tag...
docker push ghcr.io/manohar-k-reddy/scanscribe-backend:latest

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ========================================
    echo ERROR: Failed to push latest tag!
    echo ========================================
    pause
    exit /b 1
)

echo.
echo Pushing version tag v%VERSION%...
docker push ghcr.io/manohar-k-reddy/scanscribe-backend:v%VERSION%

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ========================================
    echo ERROR: Failed to push version tag!
    echo ========================================
    pause
    exit /b 1
)

echo.
echo ========================================
echo Deployment Complete!
echo ========================================
echo.
echo Images pushed successfully:
echo   - ghcr.io/manohar-k-reddy/scanscribe-backend:latest
echo   - ghcr.io/manohar-k-reddy/scanscribe-backend:v%VERSION%
echo.
echo Next steps:
echo   1. Update Azure Container App to use the new image
echo   2. Verify deployment in Azure Portal
echo.
pause
