# ScanScribe Deployment Guide

This guide provides comprehensive instructions for deploying the ScanScribe application to production using Azure Container Apps for the backend and Vercel for the frontend.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Architecture Overview](#architecture-overview)
- [Backend Deployment (Azure Container Apps)](#backend-deployment-azure-container-apps)
  - [Azure Blob Storage Lifecycle Management](#step-10-configure-azure-blob-storage-lifecycle-management)
- [Frontend Deployment (Vercel)](#frontend-deployment-vercel)
- [Environment Variables](#environment-variables)
- [Rollback Procedures](#rollback-procedures)
- [Monitoring and Maintenance](#monitoring-and-maintenance)
- [Cost Estimates](#cost-estimates)
- [Troubleshooting](#troubleshooting)

## Prerequisites

Before deploying ScanScribe, ensure you have:

- **Azure Account**: Active Azure subscription with appropriate permissions
- **Azure CLI**: Version 2.50.0 or later installed and configured
- **Docker**: Docker Desktop or Docker Engine installed
- **Vercel Account**: For frontend deployment
- **Vercel CLI**: Installed globally (`npm install -g vercel`)
- **Git**: For version control and deployment

### Install Azure CLI

**Windows:**
```powershell
winget install Microsoft.AzureCLI
```

**macOS:**
```bash
brew install azure-cli
```

**Linux:**
```bash
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash
```

### Verify Installation

```bash
az --version
docker --version
vercel --version
```


## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                         Internet                             │
└────────────────┬────────────────────────────┬────────────────┘
                 │                            │
                 │                            │
        ┌────────▼────────┐          ┌────────▼────────┐
        │  Vercel CDN     │          │  Azure Front    │
        │  (Frontend)     │          │  Door (Optional)│
        └────────┬────────┘          └────────┬────────┘
                 │                            │
                 │                            │
        ┌────────▼────────────────────────────▼────────┐
        │     Azure Container Apps Environment         │
        │  ┌──────────────────────────────────────┐   │
        │  │  ScanScribe Backend Container        │   │
        │  │  - FastAPI Application               │   │
        │  │  - LaMa Inpainting Model             │   │
        │  │  - 2 CPU / 4GB RAM                   │   │
        │  │  - Auto-scaling (0-10 replicas)      │   │
        │  └──────────────┬───────────────────────┘   │
        └─────────────────┼───────────────────────────┘
                          │
                          │
                ┌─────────▼─────────┐
                │  Azure Blob       │
                │  Storage          │
                │  - sessions/      │
                │  - 48hr cleanup   │
                │  - Free tier      │
                └─────────┬─────────┘
                          │
                ┌─────────▼─────────┐
                │  Azure Monitor    │
                │  - Logs           │
                │  - Metrics        │
                │  - Alerts         │
                └───────────────────┘
```


## Backend Deployment (Azure Container Apps)

### Step 1: Login to Azure

```bash
# Login to Azure
az login

# Set your subscription (if you have multiple)
az account set --subscription "YOUR_SUBSCRIPTION_ID"

# Verify current subscription
az account show
```

### Step 2: Create Resource Group

Create a resource group to contain all ScanScribe resources:

```bash
# Set variables
RESOURCE_GROUP="scanscribe-prod-rg"
LOCATION="eastus"  # Choose: eastus, westus2, westeurope, etc.

# Create resource group
az group create \
  --name $RESOURCE_GROUP \
  --location $LOCATION

# Verify creation
az group show --name $RESOURCE_GROUP
```

### Step 3: Create Azure Container Registry (ACR)

```bash
# Set ACR name (must be globally unique, lowercase alphanumeric only)
ACR_NAME="scanscribeacr"  # Change this to your unique name

# Create ACR
az acr create \
  --resource-group $RESOURCE_GROUP \
  --name $ACR_NAME \
  --sku Basic \
  --location $LOCATION \
  --admin-enabled true

# Get ACR login server
ACR_LOGIN_SERVER=$(az acr show \
  --name $ACR_NAME \
  --resource-group $RESOURCE_GROUP \
  --query loginServer \
  --output tsv)

echo "ACR Login Server: $ACR_LOGIN_SERVER"

# Get ACR credentials
ACR_USERNAME=$(az acr credential show \
  --name $ACR_NAME \
  --resource-group $RESOURCE_GROUP \
  --query username \
  --output tsv)

ACR_PASSWORD=$(az acr credential show \
  --name $ACR_NAME \
  --resource-group $RESOURCE_GROUP \
  --query passwords[0].value \
  --output tsv)

echo "ACR Username: $ACR_USERNAME"
```


### Step 4: Build and Push Docker Image

```bash
# Navigate to backend directory
cd backend

# Login to ACR
az acr login --name $ACR_NAME

# Build Docker image
docker build -t scanscribe-backend:latest .

# Tag image for ACR
docker tag scanscribe-backend:latest $ACR_LOGIN_SERVER/scanscribe-backend:latest

# Push image to ACR
docker push $ACR_LOGIN_SERVER/scanscribe-backend:latest

# Verify image in ACR
az acr repository list --name $ACR_NAME --output table
az acr repository show-tags --name $ACR_NAME --repository scanscribe-backend --output table

# Return to root directory
cd ..
```

**Alternative: Build directly in ACR (recommended for CI/CD)**

```bash
# Build in ACR (faster, no local Docker required)
az acr build \
  --registry $ACR_NAME \
  --image scanscribe-backend:latest \
  --file backend/Dockerfile \
  backend/

# Tag with version
VERSION="v1.0.0"
az acr build \
  --registry $ACR_NAME \
  --image scanscribe-backend:$VERSION \
  --file backend/Dockerfile \
  backend/
```

### Step 5: Create Container Apps Environment

```bash
# Set environment name
CONTAINERAPPS_ENVIRONMENT="scanscribe-env"

# Create Container Apps environment
az containerapp env create \
  --name $CONTAINERAPPS_ENVIRONMENT \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION

# Verify environment creation
az containerapp env show \
  --name $CONTAINERAPPS_ENVIRONMENT \
  --resource-group $RESOURCE_GROUP
```


### Step 6: Create Container App

```bash
# Set app name
APP_NAME="scanscribe-backend"

# Set your Vercel frontend domain
FRONTEND_DOMAIN="your-app.vercel.app"  # Replace with actual domain

# Create container app
az containerapp create \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --environment $CONTAINERAPPS_ENVIRONMENT \
  --image $ACR_LOGIN_SERVER/scanscribe-backend:latest \
  --registry-server $ACR_LOGIN_SERVER \
  --registry-username $ACR_USERNAME \
  --registry-password $ACR_PASSWORD \
  --target-port 8000 \
  --ingress external \
  --cpu 2.0 \
  --memory 4Gi \
  --min-replicas 1 \
  --max-replicas 10 \
  --env-vars \
    ENVIRONMENT=production \
    LOG_LEVEL=INFO \
    MAX_WORKERS=3 \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    WORKER_TIMEOUT=120 \
    GRACEFUL_TIMEOUT=30 \
    CORS_ORIGINS="https://*.vercel.app,https://$FRONTEND_DOMAIN"

# Get the app URL
APP_URL=$(az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.configuration.ingress.fqdn \
  --output tsv)

echo "Backend URL: https://$APP_URL"
```

### Step 7: Configure Health Probes

```bash
# Update container app with health probes
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --set-env-vars \
    ENVIRONMENT=production \
    LOG_LEVEL=INFO \
  --yaml azure-container-app.yaml

# Verify health probes
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.template.containers[0].probes
```


### Step 8: Configure Auto-Scaling Rules

```bash
# Configure HTTP-based scaling
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --scale-rule-name http-scaling \
  --scale-rule-type http \
  --scale-rule-http-concurrency 10

# Configure CPU-based scaling
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --scale-rule-name cpu-scaling \
  --scale-rule-type cpu \
  --scale-rule-metadata type=Utilization value=70

# Configure memory-based scaling
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --scale-rule-name memory-scaling \
  --scale-rule-type memory \
  --scale-rule-metadata type=Utilization value=80

# Verify scaling configuration
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.template.scale
```

### Step 9: Update Existing Container App

When deploying updates to an existing container app:

```bash
# Build and push new image version
VERSION="v1.1.0"
az acr build \
  --registry $ACR_NAME \
  --image scanscribe-backend:$VERSION \
  --image scanscribe-backend:latest \
  --file backend/Dockerfile \
  backend/

# Update container app with new image
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --image $ACR_LOGIN_SERVER/scanscribe-backend:latest

# Monitor deployment
az containerapp revision list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --output table
```


### Step 10: Configure Azure Blob Storage Lifecycle Management

Azure Blob Storage lifecycle management automatically deletes old session files to minimize storage costs and stay within the free tier limits.

#### Configure via Azure Portal

1. **Navigate to Storage Account:**
   ```
   Azure Portal → Storage Accounts → scanscribestorage → Lifecycle Management
   ```

2. **Add Lifecycle Management Rule:**
   - Click "+ Add a rule"
   - Rule name: `delete-old-sessions`
   - Rule scope: "Limit blobs with filters"
   - Blob type: "Block blobs"
   - Blob subtype: "Base blobs"

3. **Configure Filters:**
   - Prefix match: `sessions/`
   - This targets only session files, not other storage

4. **Configure Actions:**
   - Base blobs:
     - Delete the blob
     - Days after last modification: `2` (48 hours)

5. **Review and Create:**
   - Verify the rule configuration
   - Click "Add" to activate the rule

#### Configure via Azure CLI

```bash
# Set storage account name
STORAGE_ACCOUNT_NAME="scanscribestorage"

# Create lifecycle management policy
az storage account management-policy create \
  --account-name $STORAGE_ACCOUNT_NAME \
  --resource-group $RESOURCE_GROUP \
  --policy @- <<EOF
{
  "rules": [
    {
      "enabled": true,
      "name": "delete-old-sessions",
      "type": "Lifecycle",
      "definition": {
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["sessions/"]
        },
        "actions": {
          "baseBlob": {
            "delete": {
              "daysAfterModificationGreaterThan": 2
            }
          }
        }
      }
    }
  ]
}
EOF

# Verify the policy was created
az storage account management-policy show \
  --account-name $STORAGE_ACCOUNT_NAME \
  --resource-group $RESOURCE_GROUP
```

#### Configure via ARM Template

```json
{
  "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentTemplate.json#",
  "contentVersion": "1.0.0.0",
  "resources": [
    {
      "type": "Microsoft.Storage/storageAccounts/managementPolicies",
      "apiVersion": "2021-09-01",
      "name": "[concat(parameters('storageAccountName'), '/default')]",
      "properties": {
        "policy": {
          "rules": [
            {
              "enabled": true,
              "name": "delete-old-sessions",
              "type": "Lifecycle",
              "definition": {
                "filters": {
                  "blobTypes": ["blockBlob"],
                  "prefixMatch": ["sessions/"]
                },
                "actions": {
                  "baseBlob": {
                    "delete": {
                      "daysAfterModificationGreaterThan": 2
                    }
                  }
                }
              }
            }
          ]
        }
      }
    }
  ]
}
```

#### Configure via Terraform

```hcl
resource "azurerm_storage_management_policy" "lifecycle" {
  storage_account_id = azurerm_storage_account.scanscribe.id

  rule {
    name    = "delete-old-sessions"
    enabled = true

    filters {
      prefix_match = ["sessions/"]
      blob_types   = ["blockBlob"]
    }

    actions {
      base_blob {
        delete_after_days_since_modification_greater_than = 2
      }
    }
  }
}
```

#### Verify Lifecycle Policy

```bash
# Check if policy exists
az storage account management-policy show \
  --account-name $STORAGE_ACCOUNT_NAME \
  --resource-group $RESOURCE_GROUP \
  --output table

# View policy details in JSON format
az storage account management-policy show \
  --account-name $STORAGE_ACCOUNT_NAME \
  --resource-group $RESOURCE_GROUP \
  --output json | jq '.policy.rules'

# List all blobs in sessions container (for testing)
az storage blob list \
  --account-name $STORAGE_ACCOUNT_NAME \
  --container-name sessions \
  --prefix "sessions/" \
  --output table
```

#### Test Lifecycle Policy

To verify the lifecycle policy is working correctly:

1. **Upload a test file:**
   ```bash
   # Create a test file
   echo "test content" > test.txt
   
   # Upload to sessions container
   az storage blob upload \
     --account-name $STORAGE_ACCOUNT_NAME \
     --container-name sessions \
     --name "sessions/test-session/test.txt" \
     --file test.txt
   ```

2. **Check blob properties:**
   ```bash
   # View blob last modified time
   az storage blob show \
     --account-name $STORAGE_ACCOUNT_NAME \
     --container-name sessions \
     --name "sessions/test-session/test.txt" \
     --query "properties.lastModified" \
     --output tsv
   ```

3. **Wait 48+ hours and verify deletion:**
   ```bash
   # After 48 hours, check if blob was deleted
   az storage blob list \
     --account-name $STORAGE_ACCOUNT_NAME \
     --container-name sessions \
     --prefix "sessions/test-session/" \
     --output table
   ```

#### Update Existing Policy

If you need to modify the lifecycle policy:

```bash
# Update the retention period to 3 days (72 hours)
az storage account management-policy create \
  --account-name $STORAGE_ACCOUNT_NAME \
  --resource-group $RESOURCE_GROUP \
  --policy @- <<EOF
{
  "rules": [
    {
      "enabled": true,
      "name": "delete-old-sessions",
      "type": "Lifecycle",
      "definition": {
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["sessions/"]
        },
        "actions": {
          "baseBlob": {
            "delete": {
              "daysAfterModificationGreaterThan": 3
            }
          }
        }
      }
    }
  ]
}
EOF
```

#### Delete Lifecycle Policy

If you need to remove the lifecycle policy:

```bash
# Delete the management policy
az storage account management-policy delete \
  --account-name $STORAGE_ACCOUNT_NAME \
  --resource-group $RESOURCE_GROUP
```

#### Monitoring Lifecycle Policy

```bash
# View storage account metrics
az monitor metrics list \
  --resource "/subscriptions/SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.Storage/storageAccounts/$STORAGE_ACCOUNT_NAME" \
  --metric "BlobCapacity" \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-31T23:59:59Z

# Check blob count over time
az monitor metrics list \
  --resource "/subscriptions/SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.Storage/storageAccounts/$STORAGE_ACCOUNT_NAME" \
  --metric "BlobCount" \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-31T23:59:59Z
```

#### Cost Impact

With lifecycle management configured:
- **Automatic cleanup:** No manual intervention required
- **Storage costs:** Stays within 5GB free tier for typical usage
- **Estimated monthly cost:** $0 (within free tier)
- **Retention period:** 48 hours (configurable)

#### Best Practices

1. **Test in non-production first:** Verify the policy works as expected before applying to production
2. **Monitor storage usage:** Set up alerts if storage exceeds expected thresholds
3. **Document retention period:** Ensure the 48-hour retention meets business requirements
4. **Backup critical data:** If any session data needs longer retention, implement separate backup strategy
5. **Review regularly:** Periodically review lifecycle policies to ensure they align with current needs

#### Troubleshooting

**Issue: Blobs not being deleted after 48 hours**

```bash
# Check if policy is enabled
az storage account management-policy show \
  --account-name $STORAGE_ACCOUNT_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "policy.rules[0].enabled"

# Verify blob last modified time
az storage blob show \
  --account-name $STORAGE_ACCOUNT_NAME \
  --container-name sessions \
  --name "sessions/SESSION_ID/file.pdf" \
  --query "properties.lastModified"

# Note: Lifecycle management runs once per day, so deletion may take up to 24 hours after the threshold
```

**Issue: Wrong blobs being deleted**

```bash
# Verify prefix match is correct
az storage account management-policy show \
  --account-name $STORAGE_ACCOUNT_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "policy.rules[0].definition.filters.prefixMatch"

# Ensure prefix is "sessions/" not "sessions" (trailing slash is important)
```

---

## Frontend Deployment (Vercel)

### Step 1: Prepare Frontend for Deployment

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Build the application
npm run build

# Test production build locally
npm run preview
```

### Step 2: Deploy to Vercel

**Option A: Deploy via Vercel CLI**

```bash
# Login to Vercel
vercel login

# Deploy to production
vercel --prod

# Follow prompts to configure:
# - Project name: scanscribe
# - Framework: Vite
# - Build command: npm run build
# - Output directory: dist
```

**Option B: Deploy via Git Integration (Recommended)**

1. Push your code to GitHub/GitLab/Bitbucket
2. Go to [Vercel Dashboard](https://vercel.com/dashboard)
3. Click "Add New Project"
4. Import your repository
5. Configure build settings:
   - Framework Preset: Vite
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Install Command: `npm install`

### Step 3: Configure Environment Variables in Vercel

Add the following environment variables in Vercel Dashboard:

1. Go to Project Settings → Environment Variables
2. Add variables for **Production** environment:

```
VITE_API_URL=https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io
VITE_ENVIRONMENT=production
```

**Important Notes:**
- The `VITE_API_URL` must point directly to the Azure Container Apps backend URL
- This enables **direct file uploads** to the backend, bypassing Vercel's 1MB body limit
- The `vercel.json` configuration intentionally does NOT proxy `/api/*` routes
- All API requests go directly from the browser to the Azure backend
- This allows uploading files up to 100MB (PDF) or 10MB (images)

### Step 4: Configure Custom Domain (Optional)

```bash
# Add custom domain via CLI
vercel domains add yourdomain.com

# Or configure in Vercel Dashboard:
# Project Settings → Domains → Add Domain
```

### Step 5: Verify Deployment

```bash
# Get deployment URL
vercel ls

# Test the deployment
curl https://your-app.vercel.app
```


## Environment Variables

### Backend Environment Variables (Azure Container Apps)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `ENVIRONMENT` | Yes | `production` | Application environment (production/staging/development) |
| `LOG_LEVEL` | Yes | `INFO` | Logging level (DEBUG/INFO/WARNING/ERROR/CRITICAL) |
| `MAX_WORKERS` | Yes | `3` | Number of Gunicorn worker processes |
| `PYTHONUNBUFFERED` | Yes | `1` | Disable Python output buffering |
| `PYTHONDONTWRITEBYTECODE` | Yes | `1` | Prevent Python from writing .pyc files |
| `WORKER_TIMEOUT` | Yes | `120` | Worker timeout in seconds |
| `GRACEFUL_TIMEOUT` | Yes | `30` | Graceful shutdown timeout in seconds |
| `CORS_ORIGINS` | Yes | - | Comma-separated list of allowed CORS origins |
| `MODEL_PATH` | No | `/app/models` | Path to LaMa model files |
| `SESSION_TIMEOUT` | No | `3600` | Session timeout in seconds (1 hour) |
| `MAX_UPLOAD_SIZE` | No | `52428800` | Maximum upload size in bytes (50MB) |
| `TEMP_DIR` | No | `/tmp` | Temporary directory for file processing |
| `MAX_CONCURRENT_REQUESTS` | No | `100` | Maximum concurrent requests per worker |

### Setting Environment Variables

**During Container App Creation:**

```bash
az containerapp create \
  --name $APP_NAME \
  --env-vars \
    ENVIRONMENT=production \
    LOG_LEVEL=INFO \
    CUSTOM_VAR=value
```

**Updating Existing Container App:**

```bash
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --set-env-vars \
    NEW_VAR=value \
    UPDATED_VAR=new_value

# Remove environment variable
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --remove-env-vars VAR_TO_REMOVE
```

### Frontend Environment Variables (Vercel)

| Variable | Required | Description | Production Value |
|----------|----------|-------------|------------------|
| `VITE_API_URL` | Yes | Backend API URL for direct uploads (bypasses Vercel proxy) | `https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io` |
| `VITE_ENVIRONMENT` | Yes | Environment name (production/staging) | `production` |
| `VITE_MAX_FILE_SIZE` | No | Maximum file upload size in bytes | (uses backend limits) |
| `VITE_ENABLE_ANALYTICS` | No | Enable analytics tracking (true/false) | `false` |


## Rollback Procedures

### Backend Rollback (Azure Container Apps)

Azure Container Apps maintains revision history, allowing quick rollbacks to previous versions.

#### List All Revisions

```bash
# List all revisions
az containerapp revision list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --output table

# Get detailed revision information
az containerapp revision show \
  --name REVISION_NAME \
  --app $APP_NAME \
  --resource-group $RESOURCE_GROUP
```

#### Rollback to Previous Revision

**Method 1: Activate Previous Revision**

```bash
# Get the previous revision name
PREVIOUS_REVISION=$(az containerapp revision list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "[1].name" \
  --output tsv)

# Activate the previous revision
az containerapp revision activate \
  --name $PREVIOUS_REVISION \
  --app $APP_NAME \
  --resource-group $RESOURCE_GROUP

# Verify active revision
az containerapp revision list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "[?properties.active].name" \
  --output table
```

**Method 2: Deploy Specific Image Version**

```bash
# Rollback to specific image version
VERSION="v1.0.0"
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --image $ACR_LOGIN_SERVER/scanscribe-backend:$VERSION

# Verify deployment
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.template.containers[0].image
```

#### Deactivate Failed Revision

```bash
# Deactivate a problematic revision
az containerapp revision deactivate \
  --name FAILED_REVISION_NAME \
  --app $APP_NAME \
  --resource-group $RESOURCE_GROUP

# List active revisions to verify
az containerapp revision list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "[?properties.active]" \
  --output table
```


#### Emergency Rollback Script

Create a rollback script for quick recovery:

```bash
#!/bin/bash
# rollback.sh - Emergency rollback script

set -e

APP_NAME="scanscribe-backend"
RESOURCE_GROUP="scanscribe-prod-rg"

echo "🔄 Starting emergency rollback..."

# Get current active revision
CURRENT_REVISION=$(az containerapp revision list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "[?properties.active].name" \
  --output tsv)

echo "Current active revision: $CURRENT_REVISION"

# Get previous revision
PREVIOUS_REVISION=$(az containerapp revision list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query "[1].name" \
  --output tsv)

echo "Rolling back to: $PREVIOUS_REVISION"

# Activate previous revision
az containerapp revision activate \
  --name $PREVIOUS_REVISION \
  --app $APP_NAME \
  --resource-group $RESOURCE_GROUP

echo "✅ Rollback complete!"
echo "Previous revision $PREVIOUS_REVISION is now active"

# Verify health
echo "Checking health endpoint..."
APP_URL=$(az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.configuration.ingress.fqdn \
  --output tsv)

curl -f https://$APP_URL/health || echo "⚠️  Health check failed!"
```

### Frontend Rollback (Vercel)

#### Rollback via Vercel Dashboard

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Select your project
3. Go to "Deployments" tab
4. Find the previous successful deployment
5. Click "..." menu → "Promote to Production"

#### Rollback via Vercel CLI

```bash
# List recent deployments
vercel ls

# Rollback to specific deployment
vercel rollback DEPLOYMENT_URL

# Or rollback to previous deployment
vercel rollback
```

#### Instant Rollback

```bash
# Promote a specific deployment to production
vercel promote DEPLOYMENT_URL --scope your-team
```


## Monitoring and Maintenance

### Azure Monitor Integration

#### Enable Application Insights

```bash
# Create Application Insights instance
APPINSIGHTS_NAME="scanscribe-insights"

az monitor app-insights component create \
  --app $APPINSIGHTS_NAME \
  --location $LOCATION \
  --resource-group $RESOURCE_GROUP \
  --application-type web

# Get instrumentation key
INSTRUMENTATION_KEY=$(az monitor app-insights component show \
  --app $APPINSIGHTS_NAME \
  --resource-group $RESOURCE_GROUP \
  --query instrumentationKey \
  --output tsv)

# Add to container app
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --set-env-vars \
    APPLICATIONINSIGHTS_CONNECTION_STRING="InstrumentationKey=$INSTRUMENTATION_KEY"
```

#### View Logs

```bash
# Stream live logs
az containerapp logs show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --follow

# View logs from specific revision
az containerapp logs show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --revision REVISION_NAME \
  --tail 100

# Query logs with filters
az monitor log-analytics query \
  --workspace WORKSPACE_ID \
  --analytics-query "ContainerAppConsoleLogs_CL | where ContainerAppName_s == 'scanscribe-backend' | order by TimeGenerated desc | take 100"
```

#### Monitor Metrics

```bash
# View CPU usage
az monitor metrics list \
  --resource $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --resource-type "Microsoft.App/containerApps" \
  --metric "CpuUsage"

# View memory usage
az monitor metrics list \
  --resource $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --resource-type "Microsoft.App/containerApps" \
  --metric "MemoryUsage"

# View request count
az monitor metrics list \
  --resource $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --resource-type "Microsoft.App/containerApps" \
  --metric "Requests"
```


#### Configure Alerts

```bash
# Create action group for notifications
az monitor action-group create \
  --name scanscribe-alerts \
  --resource-group $RESOURCE_GROUP \
  --short-name scanalert \
  --email-receiver name=admin email=admin@example.com

# Create alert for high CPU usage
az monitor metrics alert create \
  --name high-cpu-alert \
  --resource-group $RESOURCE_GROUP \
  --scopes "/subscriptions/SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.App/containerApps/$APP_NAME" \
  --condition "avg CpuUsage > 80" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --action scanscribe-alerts

# Create alert for high memory usage
az monitor metrics alert create \
  --name high-memory-alert \
  --resource-group $RESOURCE_GROUP \
  --scopes "/subscriptions/SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.App/containerApps/$APP_NAME" \
  --condition "avg MemoryUsage > 85" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --action scanscribe-alerts

# Create alert for failed requests
az monitor metrics alert create \
  --name failed-requests-alert \
  --resource-group $RESOURCE_GROUP \
  --scopes "/subscriptions/SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.App/containerApps/$APP_NAME" \
  --condition "total FailedRequests > 10" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --action scanscribe-alerts
```

### Health Check Monitoring

```bash
# Check health endpoint
APP_URL=$(az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.configuration.ingress.fqdn \
  --output tsv)

# Test health endpoint
curl https://$APP_URL/health

# Test readiness endpoint
curl https://$APP_URL/ready

# Monitor health continuously
watch -n 5 "curl -s https://$APP_URL/health | jq"
```

### Vercel Monitoring

- Access analytics at: https://vercel.com/[your-team]/[project]/analytics
- View deployment logs in Vercel Dashboard
- Monitor Core Web Vitals and performance metrics
- Set up Vercel integrations for Slack/Discord notifications


## Cost Estimates

### Azure Container Apps Pricing

**Consumption Plan (Pay-as-you-go):**

| Resource | Specification | Estimated Monthly Cost |
|----------|---------------|------------------------|
| Container Apps Environment | Base environment | $0.00 (free tier) |
| vCPU | 2.0 vCPU × 730 hours | ~$58.40 |
| Memory | 4 GiB × 730 hours | ~$29.20 |
| Requests | 1M requests/month | ~$0.40 |
| **Total (Single Instance)** | | **~$88.00/month** |

**With Auto-Scaling (Average 3 replicas):**
- Estimated cost: **~$264.00/month**

**Azure Container Registry:**
- Basic SKU: **$5.00/month**
- Storage: **$0.10/GB/month** (first 10GB included)

**Azure Blob Storage:**
- First 5GB: Free (LRS Hot tier)
- With lifecycle management (48-hour retention): **$0/month** (stays within free tier)
- Storage operations: Minimal cost (~$0.01/month)

**Application Insights:**
- First 5GB/month: Free
- Additional data: $2.30/GB
- Estimated: **$0-10/month**

**Total Estimated Monthly Cost:**
- Minimum (1 replica): **~$93-103/month**
- Average (3 replicas): **~$269-279/month**
- Maximum (10 replicas): **~$880-890/month**

### Vercel Pricing

**Hobby Plan (Free):**
- 100 GB bandwidth/month
- Unlimited deployments
- Automatic HTTPS
- **Cost: $0/month**

**Pro Plan:**
- 1 TB bandwidth/month
- Advanced analytics
- Team collaboration
- **Cost: $20/month per user**

### Cost Optimization Strategies

#### 1. Right-Size Resources

```bash
# Start with smaller resources and scale up as needed
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --cpu 1.0 \
  --memory 2Gi

# Monitor and adjust based on actual usage
```

#### 2. Optimize Scaling Rules

```bash
# Increase concurrency threshold to reduce replica count
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --scale-rule-name http-scaling \
  --scale-rule-http-concurrency 20  # Increased from 10

# Adjust min replicas during off-peak hours
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --min-replicas 0  # Scale to zero when idle
```


#### 3. Use Azure Reserved Instances

For predictable workloads, consider Azure Reserved Instances for 1-3 year commitments:
- 1-year reservation: ~30% savings
- 3-year reservation: ~50% savings

#### 4. Implement Caching

- Use Azure CDN for static assets
- Implement Redis cache for frequently accessed data
- Enable HTTP caching headers

#### 5. Optimize Docker Images

```bash
# Use multi-stage builds to reduce image size
# Smaller images = faster deployments and lower storage costs

# Check image size
docker images scanscribe-backend

# Remove unused dependencies
# Use alpine-based images where possible
```

#### 6. Monitor and Set Budget Alerts

```bash
# Create budget alert
az consumption budget create \
  --budget-name scanscribe-budget \
  --amount 300 \
  --time-grain Monthly \
  --start-date 2024-01-01 \
  --end-date 2025-12-31 \
  --resource-group $RESOURCE_GROUP

# Set up cost alerts at 80% and 100% of budget
```

#### 7. Use Spot Instances (Future)

When Azure Container Apps supports spot instances, consider using them for non-critical workloads at up to 90% discount.

#### 8. Optimize Logging

```bash
# Reduce log retention period
# Filter unnecessary logs
# Use sampling for high-volume logs

# Configure log retention
az monitor log-analytics workspace update \
  --resource-group $RESOURCE_GROUP \
  --workspace-name scanscribe-logs \
  --retention-time 30  # Days
```

### Cost Monitoring

```bash
# View current costs
az consumption usage list \
  --start-date 2024-01-01 \
  --end-date 2024-01-31 \
  --resource-group $RESOURCE_GROUP

# Export cost data
az costmanagement export create \
  --name scanscribe-costs \
  --type Usage \
  --scope "/subscriptions/SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP" \
  --storage-account-id STORAGE_ACCOUNT_ID \
  --storage-container costs \
  --timeframe MonthToDate
```


## Troubleshooting

### Common Issues and Solutions

#### Issue 1: Container App Fails to Start

**Symptoms:**
- Container app shows "Provisioning" state indefinitely
- Health checks failing
- Application not accessible

**Solutions:**

```bash
# Check container logs
az containerapp logs show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --tail 100

# Verify image exists in ACR
az acr repository show \
  --name $ACR_NAME \
  --repository scanscribe-backend

# Check environment variables
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.template.containers[0].env

# Verify resource limits
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.template.containers[0].resources
```

#### Issue 2: High Memory Usage / OOM Errors

**Symptoms:**
- Container restarts frequently
- "Out of Memory" errors in logs
- Slow response times

**Solutions:**

```bash
# Increase memory allocation
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --memory 6Gi

# Check memory usage patterns
az monitor metrics list \
  --resource $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --metric "MemoryUsage" \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-02T00:00:00Z

# Optimize application code
# - Implement proper cleanup of temporary files
# - Use streaming for large file processing
# - Add memory profiling
```


#### Issue 3: CORS Errors

**Symptoms:**
- Frontend cannot connect to backend
- "CORS policy" errors in browser console
- OPTIONS requests failing

**Solutions:**

```bash
# Update CORS origins
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --set-env-vars \
    CORS_ORIGINS="https://*.vercel.app,https://your-domain.com"

# Verify CORS configuration in azure-container-app.yaml
# Ensure allowedOrigins includes your frontend domain

# Test CORS
curl -H "Origin: https://your-frontend.vercel.app" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: Content-Type" \
  -X OPTIONS \
  https://$APP_URL/api/endpoint
```

#### Issue 4: Slow Cold Starts

**Symptoms:**
- First request after idle period is very slow
- Timeout errors on initial requests

**Solutions:**

```bash
# Set minimum replicas to prevent scale-to-zero
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --min-replicas 1

# Optimize Docker image
# - Use smaller base images
# - Reduce layer count
# - Pre-download models during build

# Implement health check warming
# - Add startup probe with longer timeout
# - Pre-load models in application startup
```

#### Issue 5: Image Pull Failures

**Symptoms:**
- "ImagePullBackOff" errors
- "Failed to pull image" in logs

**Solutions:**

```bash
# Verify ACR credentials
az acr credential show \
  --name $ACR_NAME \
  --resource-group $RESOURCE_GROUP

# Update registry credentials
az containerapp registry set \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --server $ACR_LOGIN_SERVER \
  --username $ACR_USERNAME \
  --password $ACR_PASSWORD

# Check image exists
az acr repository show-tags \
  --name $ACR_NAME \
  --repository scanscribe-backend
```


#### Issue 6: Health Check Failures

**Symptoms:**
- Container restarts frequently
- "Unhealthy" status in Azure Portal
- 503 Service Unavailable errors

**Solutions:**

```bash
# Check health endpoint directly
curl https://$APP_URL/health
curl https://$APP_URL/ready

# Adjust health probe timeouts
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --yaml azure-container-app.yaml

# Increase initialDelaySeconds if app needs more startup time
# Increase timeoutSeconds if health checks are slow
# Adjust failureThreshold for more tolerance

# View health probe configuration
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.template.containers[0].probes
```

#### Issue 7: Deployment Stuck or Failed

**Symptoms:**
- Deployment shows "InProgress" for extended period
- Revision not activating

**Solutions:**

```bash
# Check revision status
az containerapp revision list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --output table

# View revision details
az containerapp revision show \
  --name REVISION_NAME \
  --app $APP_NAME \
  --resource-group $RESOURCE_GROUP

# Restart revision
az containerapp revision restart \
  --name REVISION_NAME \
  --app $APP_NAME \
  --resource-group $RESOURCE_GROUP

# If stuck, deactivate and redeploy
az containerapp revision deactivate \
  --name STUCK_REVISION \
  --app $APP_NAME \
  --resource-group $RESOURCE_GROUP

az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --image $ACR_LOGIN_SERVER/scanscribe-backend:latest
```


#### Issue 8: High Latency / Slow Responses

**Symptoms:**
- API requests taking longer than expected
- Timeout errors
- Poor user experience

**Solutions:**

```bash
# Check current resource allocation
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query properties.template.containers[0].resources

# Increase CPU allocation
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --cpu 4.0

# Scale up replicas
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --min-replicas 2 \
  --max-replicas 15

# Enable Application Insights for detailed performance analysis
# Implement caching for frequently accessed data
# Optimize database queries
# Use CDN for static assets
```

### Debugging Commands

```bash
# Get all container app details
az containerapp show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --output json > app-config.json

# Stream logs in real-time
az containerapp logs show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --follow

# Execute command in running container (if enabled)
az containerapp exec \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --command /bin/bash

# Check replica status
az containerapp replica list \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --output table

# View system logs
az containerapp logs show \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --type system
```


### Getting Help

**Azure Support:**
- Azure Portal: https://portal.azure.com
- Azure Support: https://azure.microsoft.com/support
- Azure CLI Documentation: https://docs.microsoft.com/cli/azure
- Container Apps Documentation: https://docs.microsoft.com/azure/container-apps

**Vercel Support:**
- Vercel Dashboard: https://vercel.com/dashboard
- Vercel Documentation: https://vercel.com/docs
- Vercel Support: https://vercel.com/support
- Community Discord: https://vercel.com/discord

**Community Resources:**
- Stack Overflow: Tag questions with `azure-container-apps` or `vercel`
- GitHub Issues: Report bugs in respective repositories
- Azure Community: https://techcommunity.microsoft.com/azure

## Additional Resources

### Documentation Links

- [Azure Container Apps Overview](https://docs.microsoft.com/azure/container-apps/overview)
- [Azure Container Apps Pricing](https://azure.microsoft.com/pricing/details/container-apps/)
- [Azure CLI Reference](https://docs.microsoft.com/cli/azure/containerapp)
- [Vercel Deployment Documentation](https://vercel.com/docs/deployments/overview)
- [Docker Best Practices](https://docs.docker.com/develop/dev-best-practices/)
- [FastAPI Deployment Guide](https://fastapi.tiangolo.com/deployment/)

### CI/CD Integration

For automated deployments, consider setting up:

**GitHub Actions for Backend:**
```yaml
# .github/workflows/deploy-backend.yml
name: Deploy Backend to Azure

on:
  push:
    branches: [main]
    paths:
      - 'backend/**'

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Login to Azure
        uses: azure/login@v1
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}
      
      - name: Build and push to ACR
        run: |
          az acr build \
            --registry ${{ secrets.ACR_NAME }} \
            --image scanscribe-backend:${{ github.sha }} \
            --image scanscribe-backend:latest \
            --file backend/Dockerfile \
            backend/
      
      - name: Deploy to Container Apps
        run: |
          az containerapp update \
            --name scanscribe-backend \
            --resource-group ${{ secrets.RESOURCE_GROUP }} \
            --image ${{ secrets.ACR_LOGIN_SERVER }}/scanscribe-backend:${{ github.sha }}
```

**Vercel automatically deploys on Git push** - no additional configuration needed!

---

## Quick Reference

### Essential Commands

```bash
# Backend deployment
az acr build --registry $ACR_NAME --image scanscribe-backend:latest --file backend/Dockerfile backend/
az containerapp update --name $APP_NAME --resource-group $RESOURCE_GROUP --image $ACR_LOGIN_SERVER/scanscribe-backend:latest

# View logs
az containerapp logs show --name $APP_NAME --resource-group $RESOURCE_GROUP --follow

# Rollback
az containerapp revision activate --name PREVIOUS_REVISION --app $APP_NAME --resource-group $RESOURCE_GROUP

# Frontend deployment
vercel --prod

# Check health
curl https://$APP_URL/health
```

---

**Document Version:** 1.0  
**Last Updated:** 2024-01-01  
**Maintained By:** ScanScribe Team

For questions or issues with this deployment guide, please contact the development team or open an issue in the project repository.
