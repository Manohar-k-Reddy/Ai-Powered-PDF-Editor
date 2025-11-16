@echo off
REM Azure Container Apps Deployment Script for ScanScribe Backend
REM This script deploys the backend container from GitHub Container Registry to Azure Container Apps

setlocal enabledelayedexpansion

REM Configuration variables
set RESOURCE_GROUP=scanscribe-rg
set CONTAINER_APP_NAME=scanscribe-backend
set LOCATION=southindia
set ENVIRONMENT_NAME=scanscribe-env

REM GitHub Container Registry configuration
if "%GITHUB_USERNAME%"=="" set GITHUB_USERNAME=your-github-username
set GHCR_IMAGE=ghcr.io/%GITHUB_USERNAME%/scanscribe-backend:latest

REM Production environment variables
set CORS_ORIGINS=https://scanscribe.vercel.app,https://scanscribe.app

REM Validate required variables
if "%GHCR_PAT%"=="" (
    echo Error: GHCR_PAT environment variable is not set
    echo Please create a GitHub Personal Access Token with 'read:packages' scope
    echo and set it as: set GHCR_PAT=your_token_here
    exit /b 1
)

if "%AZURE_STORAGE_CONNECTION_STRING%"=="" (
    echo Warning: AZURE_STORAGE_CONNECTION_STRING is not set
    echo The application will not be able to access Azure Blob Storage
)

echo Deploying ScanScribe Backend to Azure Container Apps...
echo Resource Group: %RESOURCE_GROUP%
echo Container App: %CONTAINER_APP_NAME%
echo Image: %GHCR_IMAGE%
echo.

REM Check if Container Apps environment exists
az containerapp env show --name %ENVIRONMENT_NAME% --resource-group %RESOURCE_GROUP% >nul 2>&1
if errorlevel 1 (
    echo Creating Container Apps environment...
    az containerapp env create ^
        --name %ENVIRONMENT_NAME% ^
        --resource-group %RESOURCE_GROUP% ^
        --location %LOCATION%
)

REM Check if Container App exists
az containerapp show --name %CONTAINER_APP_NAME% --resource-group %RESOURCE_GROUP% >nul 2>&1
if errorlevel 1 (
    echo Creating new Container App...
    
    az containerapp create ^
        --name %CONTAINER_APP_NAME% ^
        --resource-group %RESOURCE_GROUP% ^
        --environment %ENVIRONMENT_NAME% ^
        --image %GHCR_IMAGE% ^
        --registry-server ghcr.io ^
        --registry-username %GITHUB_USERNAME% ^
        --registry-password %GHCR_PAT% ^
        --target-port 8000 ^
        --ingress external ^
        --cpu 2.0 ^
        --memory 4Gi ^
        --min-replicas 0 ^
        --max-replicas 10 ^
        --env-vars ^
            ENVIRONMENT=production ^
            LOG_LEVEL=INFO ^
            MAX_WORKERS=3 ^
            PYTHONUNBUFFERED=1 ^
            PYTHONDONTWRITEBYTECODE=1 ^
            WORKER_TIMEOUT=120 ^
            GRACEFUL_TIMEOUT=30 ^
            CORS_ORIGINS=%CORS_ORIGINS% ^
            SCALE_DOWN_TIMEOUT=600 ^
            AZURE_STORAGE_CONNECTION_STRING=%AZURE_STORAGE_CONNECTION_STRING%
) else (
    echo Updating existing Container App...
    
    az containerapp update ^
        --name %CONTAINER_APP_NAME% ^
        --resource-group %RESOURCE_GROUP% ^
        --image %GHCR_IMAGE% ^
        --registry-server ghcr.io ^
        --registry-username %GITHUB_USERNAME% ^
        --registry-password %GHCR_PAT% ^
        --set-env-vars ^
            ENVIRONMENT=production ^
            LOG_LEVEL=INFO ^
            MAX_WORKERS=3 ^
            PYTHONUNBUFFERED=1 ^
            PYTHONDONTWRITEBYTECODE=1 ^
            WORKER_TIMEOUT=120 ^
            GRACEFUL_TIMEOUT=30 ^
            CORS_ORIGINS=%CORS_ORIGINS% ^
            SCALE_DOWN_TIMEOUT=600 ^
            AZURE_STORAGE_CONNECTION_STRING=%AZURE_STORAGE_CONNECTION_STRING%
)

REM Get the FQDN
for /f "tokens=*" %%i in ('az containerapp show --name %CONTAINER_APP_NAME% --resource-group %RESOURCE_GROUP% --query properties.configuration.ingress.fqdn --output tsv') do set FQDN=%%i

echo.
echo Deployment complete!
echo Backend URL: https://%FQDN%
echo.
echo Next steps:
echo 1. Update Vercel environment variable VITE_API_URL to: https://%FQDN%
echo 2. Test the health endpoint: curl https://%FQDN%/health
echo 3. Monitor logs: az containerapp logs show --name %CONTAINER_APP_NAME% --resource-group %RESOURCE_GROUP% --follow

endlocal
