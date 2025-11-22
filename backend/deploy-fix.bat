@echo off
echo ============================================================
echo Deploying Backend Fix to Azure Container Apps
echo ============================================================
echo.
echo This will:
echo 1. Build Docker image in Azure Container Registry
echo 2. Deploy to scanscribe-container
echo.

echo Building and pushing to ACR...
az acr build --registry scanscribeacr --image scanscribe-backend:latest --file Dockerfile . --path .

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ERROR: Build failed!
    exit /b 1
)

echo.
echo Updating Container App...
az containerapp update --name scanscribe-container --resource-group scanscribe --image scanscribeacr.azurecr.io/scanscribe-backend:latest

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ERROR: Update failed!
    exit /b 1
)

echo.
echo ============================================================
echo Deployment Complete!
echo ============================================================
echo.
echo Waiting 10 seconds for container to start...
timeout /t 10 /nobreak

echo.
echo Testing health endpoint...
curl https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io/health

echo.
echo.
echo Check logs with:
echo az containerapp logs show --name scanscribe-container --resource-group scanscribe --follow
echo.
