#!/bin/bash

# Azure Container Apps Deployment Script for ScanScribe Backend
# This script deploys the backend container from GitHub Container Registry to Azure Container Apps

set -e

# Configuration variables
RESOURCE_GROUP="scanscribe-rg"
CONTAINER_APP_NAME="scanscribe-backend"
LOCATION="southindia"
ENVIRONMENT_NAME="scanscribe-env"

# GitHub Container Registry configuration
GITHUB_USERNAME="${GITHUB_USERNAME:-your-github-username}"  # Set via environment variable or replace
GHCR_IMAGE="ghcr.io/${GITHUB_USERNAME}/scanscribe-backend:latest"
GHCR_PAT="${GHCR_PAT}"  # GitHub Personal Access Token with read:packages scope

# Production environment variables
CORS_ORIGINS="https://scanscribe.vercel.app,https://scanscribe.app"
AZURE_STORAGE_CONNECTION_STRING="${AZURE_STORAGE_CONNECTION_STRING}"  # Set via environment variable

# Validate required variables
if [ -z "$GHCR_PAT" ]; then
    echo "Error: GHCR_PAT environment variable is not set"
    echo "Please create a GitHub Personal Access Token with 'read:packages' scope"
    echo "and set it as: export GHCR_PAT='your_token_here'"
    exit 1
fi

if [ -z "$AZURE_STORAGE_CONNECTION_STRING" ]; then
    echo "Warning: AZURE_STORAGE_CONNECTION_STRING is not set"
    echo "The application will not be able to access Azure Blob Storage"
fi

echo "Deploying ScanScribe Backend to Azure Container Apps..."
echo "Resource Group: $RESOURCE_GROUP"
echo "Container App: $CONTAINER_APP_NAME"
echo "Image: $GHCR_IMAGE"

# Check if Container Apps environment exists, create if not
if ! az containerapp env show --name "$ENVIRONMENT_NAME" --resource-group "$RESOURCE_GROUP" &> /dev/null; then
    echo "Creating Container Apps environment..."
    az containerapp env create \
        --name "$ENVIRONMENT_NAME" \
        --resource-group "$RESOURCE_GROUP" \
        --location "$LOCATION"
fi

# Check if Container App exists
if az containerapp show --name "$CONTAINER_APP_NAME" --resource-group "$RESOURCE_GROUP" &> /dev/null; then
    echo "Updating existing Container App..."
    
    # Update the container app
    az containerapp update \
        --name "$CONTAINER_APP_NAME" \
        --resource-group "$RESOURCE_GROUP" \
        --image "$GHCR_IMAGE" \
        --registry-server ghcr.io \
        --registry-username "$GITHUB_USERNAME" \
        --registry-password "$GHCR_PAT" \
        --set-env-vars \
            ENVIRONMENT=production \
            LOG_LEVEL=INFO \
            MAX_WORKERS=3 \
            PYTHONUNBUFFERED=1 \
            PYTHONDONTWRITEBYTECODE=1 \
            WORKER_TIMEOUT=120 \
            GRACEFUL_TIMEOUT=30 \
            CORS_ORIGINS="$CORS_ORIGINS" \
            SCALE_DOWN_TIMEOUT=600 \
            AZURE_STORAGE_CONNECTION_STRING="$AZURE_STORAGE_CONNECTION_STRING"
else
    echo "Creating new Container App..."
    
    # Create the container app
    az containerapp create \
        --name "$CONTAINER_APP_NAME" \
        --resource-group "$RESOURCE_GROUP" \
        --environment "$ENVIRONMENT_NAME" \
        --image "$GHCR_IMAGE" \
        --registry-server ghcr.io \
        --registry-username "$GITHUB_USERNAME" \
        --registry-password "$GHCR_PAT" \
        --target-port 8000 \
        --ingress external \
        --cpu 2.0 \
        --memory 4Gi \
        --min-replicas 0 \
        --max-replicas 10 \
        --env-vars \
            ENVIRONMENT=production \
            LOG_LEVEL=INFO \
            MAX_WORKERS=3 \
            PYTHONUNBUFFERED=1 \
            PYTHONDONTWRITEBYTECODE=1 \
            WORKER_TIMEOUT=120 \
            GRACEFUL_TIMEOUT=30 \
            CORS_ORIGINS="$CORS_ORIGINS" \
            SCALE_DOWN_TIMEOUT=600 \
            AZURE_STORAGE_CONNECTION_STRING="$AZURE_STORAGE_CONNECTION_STRING"
fi

# Get the FQDN
FQDN=$(az containerapp show \
    --name "$CONTAINER_APP_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --query properties.configuration.ingress.fqdn \
    --output tsv)

echo ""
echo "Deployment complete!"
echo "Backend URL: https://$FQDN"
echo ""
echo "Next steps:"
echo "1. Update Vercel environment variable VITE_API_URL to: https://$FQDN"
echo "2. Test the health endpoint: curl https://$FQDN/health"
echo "3. Monitor logs: az containerapp logs show --name $CONTAINER_APP_NAME --resource-group $RESOURCE_GROUP --follow"
