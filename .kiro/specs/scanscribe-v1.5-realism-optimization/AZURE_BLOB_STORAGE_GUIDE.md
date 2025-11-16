# Azure Blob Storage Configuration Guide

## Overview

This guide explains how to configure Azure Blob Storage for ScanScribe V1.5, using the existing `scanscribestorage` storage account.

## Current Configuration

Based on the Azure Portal screenshot provided:

**Storage Account:** `scanscribestorage`

**Existing Containers:**
- `blogs` (Private access)
- `exports` (Private access)
- `pages` (Private access)
- `pathes` (Private access)
- `sessions` (Private access) ← **We'll use this one**

**Access Tier:** All containers are set to "Private" (correct for security)

## Blob Path Structure

All session files will be stored using this path format:

```
sessions/{session_id}/{filename}
```

**Examples:**
```
sessions/abc123def456/document.pdf
sessions/abc123def456/page_1.png
sessions/abc123def456/page_1_thumb.png
sessions/abc123def456/inpaint_mask.png
sessions/xyz789ghi012/document.pdf
```

## Connection String

### Where to Find It

1. Go to Azure Portal
2. Navigate to Storage Account: `scanscribestorage`
3. Click "Access keys" in the left menu
4. Copy "Connection string" from key1 or key2

### Format

```
DefaultEndpointsProtocol=https;AccountName=scanscribestorage;AccountKey=<key>;EndpointSuffix=core.windows.net
```

### How to Use

**Backend Environment Variable:**
```bash
AZURE_STORAGE_CONNECTION_STRING="DefaultEndpointsProtocol=https;AccountName=scanscribestorage;AccountKey=<your-key>;EndpointSuffix=core.windows.net"
```

**In Azure Container Apps:**
1. Go to your Container App
2. Click "Containers" → "Environment variables"
3. Add new variable:
   - Name: `AZURE_STORAGE_CONNECTION_STRING`
   - Value: (paste connection string)
   - Type: Secret

## Lifecycle Management

### Purpose

Automatically delete old session files after 48 hours to:
- Stay within Azure free tier (5GB)
- Prevent storage costs
- Clean up temporary files

### Configuration Steps

1. **Azure Portal:**
   - Go to Storage Account: `scanscribestorage`
   - Click "Lifecycle management" in left menu
   - Click "+ Add rule"

2. **Rule Details:**
   - Rule name: `delete-old-sessions`
   - Rule scope: "Limit blobs with filters"
   - Blob type: "Block blobs"
   - Blob subtype: "Base blobs"

3. **Filters:**
   - Prefix match: `sessions/`

4. **Actions:**
   - If: "Last modified" is "more than" `2` days ago
   - Then: "Delete the blob"

5. **Review + Create:**
   - Verify settings
   - Click "Create"

### Verification

After creating the rule:
- Check "Lifecycle management" page
- Verify rule is "Enabled"
- Rule runs once per day (automatic)

## Code Implementation

### BlobStorageService Class

```python
from azure.storage.blob import BlobServiceClient
import os

class BlobStorageService:
    def __init__(self):
        connection_string = os.getenv('AZURE_STORAGE_CONNECTION_STRING')
        self.blob_service_client = BlobServiceClient.from_connection_string(connection_string)
        self.container_name = 'sessions'
    
    def upload_file(self, session_id: str, filename: str, data: bytes):
        """Upload a file to blob storage."""
        blob_path = f"sessions/{session_id}/{filename}"
        blob_client = self.blob_service_client.get_blob_client(
            container=self.container_name,
            blob=blob_path
        )
        blob_client.upload_blob(data, overwrite=True)
    
    def download_file(self, session_id: str, filename: str) -> bytes:
        """Download a file from blob storage."""
        blob_path = f"sessions/{session_id}/{filename}"
        blob_client = self.blob_service_client.get_blob_client(
            container=self.container_name,
            blob=blob_path
        )
        return blob_client.download_blob().readall()
    
    def delete_session(self, session_id: str):
        """Delete all files for a session."""
        container_client = self.blob_service_client.get_container_client(self.container_name)
        blobs = container_client.list_blobs(name_starts_with=f"sessions/{session_id}/")
        
        for blob in blobs:
            blob_client = self.blob_service_client.get_blob_client(
                container=self.container_name,
                blob=blob.name
            )
            blob_client.delete_blob()
```

## Testing

### Manual Test

```python
# Test upload
service = BlobStorageService()
service.upload_file("test-session", "test.txt", b"Hello World")

# Test download
data = service.download_file("test-session", "test.txt")
print(data)  # Should print: b'Hello World'

# Test delete
service.delete_session("test-session")
```

### Verify in Azure Portal

1. Go to Storage Account: `scanscribestorage`
2. Click "Containers" → "sessions"
3. You should see folder structure: `sessions/test-session/test.txt`
4. After delete, folder should be gone

## Security Best Practices

### ✅ Do's

- ✅ Use connection string from environment variables
- ✅ Keep container access level as "Private"
- ✅ Use lifecycle management to auto-delete old files
- ✅ Use blob path prefix `sessions/` for easy filtering
- ✅ Store connection string as "Secret" in Azure Container Apps

### ❌ Don'ts

- ❌ Don't hardcode connection string in code
- ❌ Don't make container public
- ❌ Don't store sensitive data without encryption
- ❌ Don't forget to set lifecycle management
- ❌ Don't use root-level blob paths (always use `sessions/` prefix)

## Troubleshooting

### Error: "Connection string not found"

**Solution:** Set `AZURE_STORAGE_CONNECTION_STRING` environment variable

### Error: "Container 'sessions' not found"

**Solution:** Container already exists, check connection string is correct

### Error: "Blob not found"

**Solution:** Verify blob path format: `sessions/{session_id}/{filename}`

### Files not being deleted after 48 hours

**Solution:** 
1. Check lifecycle management rule is enabled
2. Verify rule filter: `sessions/`
3. Wait 24 hours (rule runs once per day)

## Cost Estimation

### Azure Blob Storage Pricing (South India)

**Free Tier:**
- First 5GB: Free
- First 20,000 read operations: Free
- First 10,000 write operations: Free

**Typical Usage:**
- Average session: 10MB (PDF + pages + thumbnails)
- Sessions per day: 50
- Total storage: 500MB/day
- Lifecycle cleanup: Deletes after 48 hours
- **Maximum storage:** ~1GB (well within free tier)

**Cost:** $0/month (within free tier)

## Migration Checklist

- [ ] Get connection string from Azure Portal
- [ ] Set `AZURE_STORAGE_CONNECTION_STRING` in Azure Container Apps
- [ ] Install `azure-storage-blob==12.19.0` in requirements.txt
- [ ] Create `BlobStorageService` class
- [ ] Update `SessionManager` to use blob storage
- [ ] Configure lifecycle management rule
- [ ] Test upload, download, delete operations
- [ ] Verify lifecycle rule deletes old files (wait 48+ hours)
- [ ] Monitor storage usage in Azure Portal

---

**Last Updated:** 2025-01-16
**Storage Account:** scanscribestorage
**Container:** sessions
**Region:** South India
