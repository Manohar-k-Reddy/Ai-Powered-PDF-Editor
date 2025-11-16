# GitHub Container Registry Migration Guide

This guide explains how to migrate from Azure Container Registry (ACR) to GitHub Container Registry (GHCR) for the ScanScribe backend deployment.

## Benefits of GHCR Migration

- **Cost Savings**: GHCR is free for public repositories and included with GitHub accounts
- **Simplified Authentication**: Uses GitHub tokens instead of separate ACR credentials
- **Integrated CI/CD**: Seamless integration with GitHub Actions
- **No Additional Infrastructure**: Eliminates the need for a separate container registry service

## Prerequisites

1. **GitHub Account**: Repository must be hosted on GitHub
2. **Azure CLI**: Installed and authenticated (`az login`)
3. **GitHub Personal Access Token (PAT)**: With `read:packages` scope

## Step 1: Create GitHub Personal Access Token

1. Go to GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Click "Generate new token (classic)"
3. Give it a descriptive name: "ScanScribe Azure Deployment"
4. Select scopes:
   - ✅ `read:packages` (required for pulling images)
5. Click "Generate token"
6. **Copy the token immediately** (you won't be able to see it again)

## Step 2: Configure GitHub Actions

The GitHub Actions workflow is already configured in `.github/workflows/docker-publish.yml`.

### Automatic Triggers

The workflow automatically runs when:
- Code is pushed to `main` or `master` branch
- Changes are made to `backend/**` files
- The workflow file itself is modified
- Manually triggered via GitHub Actions UI

### What the Workflow Does

1. Checks out the repository
2. Sets up Docker Buildx for efficient builds
3. Authenticates to GHCR using `GITHUB_TOKEN` (automatic)
4. Builds the Docker image from `backend/Dockerfile`
5. Tags the image as `ghcr.io/{username}/scanscribe-backend:latest`
6. Pushes the image to GHCR
7. Uses layer caching for faster subsequent builds

### Verify Workflow Success

1. Go to your GitHub repository
2. Click "Actions" tab
3. Check that the "Build and Push Docker Image to GHCR" workflow completed successfully
4. The image should now be visible at: `https://github.com/{username}?tab=packages`

## Step 3: Update Azure Container Apps

### Option A: Using the Deployment Script (Recommended)

**Windows:**
```batch
REM Set required environment variables
set GITHUB_USERNAME=your-github-username
set GHCR_PAT=ghp_your_personal_access_token_here
set AZURE_STORAGE_CONNECTION_STRING=your_connection_string

REM Run deployment
deploy-azure.bat
```

**Linux/Mac:**
```bash
# Set required environment variables
export GITHUB_USERNAME=your-github-username
export GHCR_PAT=ghp_your_personal_access_token_here
export AZURE_STORAGE_CONNECTION_STRING=your_connection_string

# Make script executable
chmod +x deploy-azure.sh

# Run deployment
./deploy-azure.sh
```

### Option B: Manual Azure CLI Commands

```bash
# Configuration
RESOURCE_GROUP="scanscribe-rg"
CONTAINER_APP_NAME="scanscribe-backend"
GITHUB_USERNAME="your-github-username"
GHCR_PAT="ghp_your_personal_access_token"
GHCR_IMAGE="ghcr.io/${GITHUB_USERNAME}/scanscribe-backend:latest"

# Update container app
az containerapp update \
  --name $CONTAINER_APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --image $GHCR_IMAGE \
  --registry-server ghcr.io \
  --registry-username $GITHUB_USERNAME \
  --registry-password $GHCR_PAT
```

### Option C: Using Azure Portal

1. Navigate to your Container App in Azure Portal
2. Go to "Containers" section
3. Click "Edit and deploy"
4. Update the following:
   - **Registry**: `ghcr.io`
   - **Image**: `{github_username}/scanscribe-backend`
   - **Tag**: `latest`
5. Under "Registry authentication":
   - **Registry login server**: `ghcr.io`
   - **Username**: Your GitHub username
   - **Password**: Your GitHub PAT
6. Click "Create" to deploy the new revision

## Step 4: Verify Deployment

### Check Container App Status

```bash
az containerapp show \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --query "properties.latestRevisionName"
```

### Test Health Endpoint

```bash
# Get the FQDN
FQDN=$(az containerapp show \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --query properties.configuration.ingress.fqdn \
  --output tsv)

# Test health endpoint
curl https://$FQDN/health
```

Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Monitor Logs

```bash
az containerapp logs show \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --follow
```

## Step 5: Update Frontend Configuration

Update the Vercel environment variable to point to the new backend URL:

1. Go to Vercel Dashboard → Your Project → Settings → Environment Variables
2. Update `VITE_API_URL`:
   ```
   https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io
   ```
3. Redeploy the frontend for changes to take effect

## Step 6: Clean Up ACR (Optional)

Once you've verified GHCR is working correctly, you can delete the Azure Container Registry to save costs:

```bash
# List ACR resources
az acr list --resource-group scanscribe-rg --output table

# Delete ACR (saves ~$5/month)
az acr delete \
  --name youracr \
  --resource-group scanscribe-rg \
  --yes
```

## Troubleshooting

### Issue: "unauthorized: authentication required"

**Cause**: GitHub PAT is invalid or doesn't have `read:packages` scope

**Solution**:
1. Verify PAT has `read:packages` scope
2. Generate a new PAT if needed
3. Update the Azure Container App with the new PAT

### Issue: "image not found"

**Cause**: Image hasn't been pushed to GHCR yet

**Solution**:
1. Check GitHub Actions workflow completed successfully
2. Verify image exists at `https://github.com/{username}?tab=packages`
3. Ensure image name matches exactly: `ghcr.io/{username}/scanscribe-backend:latest`

### Issue: Container app fails to start

**Cause**: Missing environment variables or configuration issues

**Solution**:
1. Check container logs: `az containerapp logs show --name scanscribe-backend --resource-group scanscribe-rg`
2. Verify all required environment variables are set
3. Ensure `AZURE_STORAGE_CONNECTION_STRING` is configured

### Issue: GitHub Actions workflow fails

**Cause**: Permissions or Docker build issues

**Solution**:
1. Verify repository has "Actions" enabled
2. Check workflow has `packages: write` permission
3. Review workflow logs in GitHub Actions tab
4. Ensure `backend/Dockerfile` exists and is valid

## Security Best Practices

1. **Never commit PAT to repository**: Always use environment variables
2. **Use minimal scope**: PAT should only have `read:packages` scope
3. **Rotate tokens regularly**: Generate new PATs every 90 days
4. **Use Azure Key Vault**: Store PAT in Key Vault for production deployments
5. **Monitor access**: Review package access logs in GitHub

## Cost Comparison

| Service | ACR | GHCR |
|---------|-----|------|
| Monthly Cost | ~$5 (Basic tier) | $0 (included with GitHub) |
| Storage | 10 GB included | Unlimited for public repos |
| Bandwidth | 10 GB included | Unlimited |
| Authentication | Separate credentials | GitHub tokens |

**Annual Savings**: ~$60/year by switching to GHCR

## Additional Resources

- [GitHub Container Registry Documentation](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Azure Container Apps Documentation](https://learn.microsoft.com/en-us/azure/container-apps/)
- [GitHub Actions Docker Documentation](https://docs.github.com/en/actions/publishing-packages/publishing-docker-images)
