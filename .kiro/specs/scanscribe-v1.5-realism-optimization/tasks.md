# Implementation Plan

## Overview

This implementation plan focuses on production readiness with streamlined tasks organized into logical phases. Each task is focused, actionable, and builds incrementally toward a production-ready system.

**Key Improvements:**
- Azure Blob Storage migration (existing storage account: `scanscribestorage`)
- Scale-to-zero with wake-up/keep-alive pings
- Log sampling for cost reduction
- GitHub Container Registry migration
- Optimized rate limiting (500 req/hour, excludes health checks)
- Direct file uploads (bypass Vercel 1MB limit)
- Production CORS configuration
- Comprehensive end-to-end testing

## Task List

### Phase 1: Storage Migration (Azure Blob Storage)

- [x] 1. Create blob storage service




- [x] 1.1 Install Azure SDK and create service module


  - Add to `requirements.txt`: `azure-storage-blob==12.19.0`
  - Create `backend/app/services/blob_storage_service.py`
  - Implement `BlobStorageService` class with connection string from env
  - Container: `sessions` (already exists in Azure Portal)
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 1.2 Implement core blob operations


  - Method: `upload_file(session_id, filename, data)` → blob path `sessions/{session_id}/{filename}`
  - Method: `download_file(session_id, filename)` → returns bytes
  - Method: `delete_session(session_id)` → deletes all blobs with prefix
  - Method: `list_session_files(session_id)` → returns list of filenames
  - Add error handling for connection failures
  - _Requirements: 1.1, 1.2, 1.4_
- [x] 2. Migrate session manager to blob storage





- [x] 2.1 Update session manager implementation

  - Modify `backend/app/services/session_manager.py`
  - Replace file system calls with `BlobStorageService` methods
  - Update `create_session()` to use blob storage
  - Update `cleanup_old_sessions()` to delete old blobs
  - Keep session metadata in memory for fast access
  - _Requirements: 1.1, 1.2, 1.3_


- [x] 2.2 Test blob storage integration



  - Test file upload and download
  - Test session cleanup
  - Test error handling (connection failures, missing files)
  - Verify blob paths match format: `sessions/{session_id}/{filename}`
  - _Requirements: 1.1, 1.2, 1.3, 1.4_





- [ ] 3. Configure lifecycle management
  - Azure Portal: Storage Account → Lifecycle Management
  - Add rule: Delete blobs in `sessions/` prefix older than 48 hours
  - Verify rule is active
  - Document in `docs/DEPLOYMENT.md`
  - _Requirements: 1.5_

### Phase 2: Cost Optimization

- [x] 4. Implement scale-to-zero with wake-up ping






- [x] 4.1 Configure Azure Container Apps for scale-to-zero

  - Update `azure-container-app.yaml` or deployment script
  - Set `minReplicas: 0`, `maxReplicas: 10`
  - Set scale-down timeout: 600 seconds (10 minutes)
  - Add HTTP scaling rule: `concurrentRequests: 10`
  - _Requirements: 7.1, 7.7_


- [x] 4.2 Create frontend wake-up service

  - Create `frontend/src/services/wakeupService.ts`
  - Implement `sendWakeupPing()` method (fire-and-forget to `/health`)
  - Call on app load in `App.tsx` useEffect
  - Use `mode: 'no-cors'` to avoid blocking
  - _Requirements: 7.2, 7.3_


- [x] 4.3 Create frontend keep-alive service

  - Create `frontend/src/services/keepAliveService.ts`
  - Implement `start()`, `stop()`, `sendPing()` methods
  - Ping `/health` every 7 minutes when tab is visible
  - Use `document.visibilityState` API to pause when hidden
  - Integrate in `App.tsx` after document upload
  - _Requirements: 7.4, 7.5, 7.6_
-

- [x] 5. Implement log sampling



- [x] 5.1 Add sampling filter to logging config

  - Modify `backend/app/utils/logging_config.py`
  - Create `SamplingFilter` class (10% sample rate for INFO/DEBUG)
  - Always log ERROR and CRITICAL (100%)
  - Enable sampling when `ENVIRONMENT=production`
  - _Requirements: 8.1, 8.2, 8.3, 8.5_

- [x] 5.2 Configure production logging

  - Modify `backend/app/main.py` logging setup
  - Set `enable_sampling=True` for production
  - Set `sample_rate=0.1` (10%)
  - Keep `enable_sampling=False` for development
  - Add log statement confirming sampling configuration
  - _Requirements: 8.1, 8.2, 8.3, 8.4_

- [x] 6. Migrate to GitHub Container Registry




- [x] 6.1 Update GitHub Actions workflow


  - Modify `.github/workflows/docker-publish.yml`
  - Change login to `registry: ghcr.io`
  - Use `username: ${{ github.actor }}`, `password: ${{ secrets.GITHUB_TOKEN }}`
  - Update image tag: `ghcr.io/${{ github.repository_owner }}/scanscribe-backend:latest`
  - Remove ACR-specific steps
  - _Requirements: 9.1, 9.2, 9.3_

- [x] 6.2 Update Azure Container Apps deployment


  - Modify deployment script or `azure-container-app.yaml`
  - Change `--image` to GHCR path
  - Update `--registry-server` to `ghcr.io`
  - Update `--registry-username` to GitHub username
  - Update `--registry-password` to GitHub PAT with `read:packages` scope
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

### Phase 3: Security & Performance

-

- [x] 7. Implement optimized rate limiter


- [x] 7.1 Create rate limiter middleware


  - Create `backend/app/middleware/rate_limiter.py`
  - Implement sliding window algorithm (500 requests per 60 minutes)
  - Exclude endpoints: `/health`, `/ready`, `/metrics`, OPTIONS requests
  - Extract client IP from `X-Forwarded-For` header
  - Return HTTP 429 with `Retry-After` header
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [x] 7.2 Integrate rate limiter


  - Modify `backend/app/main.py`
  - Add rate limiter middleware before CORS
  - Log rate limit violations with client IP
  - Test with 501 requests in 1 hour
  - _Requirements: 2.1, 2.5, 2.6_
- [x] 8. Configure production CORS

  - Modify `backend/app/main.py` CORS configuration
  - Production: `https://scanscribe.vercel.app`, `https://scanscribe.app`
  - Development: `http://localhost:5173`, `http://localhost:3000`
  - Read `ENVIRONMENT` variable to determine mode
  - Validate no wildcards, no localhost in production
  - Log configured origins on startup
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_


- [x] 9. Enhance file validation



  - Modify `backend/app/utils/file_validator.py`
  - Add MIME type validation (check magic numbers)
  - PDF: starts with `%PDF`, JPEG: `FF D8 FF`, PNG: `89 50 4E 47`
  - Update size limits: 100MB for PDF, 10MB for images
  - Return HTTP 415 for MIME mismatches, HTTP 413 for oversized files
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

### Phase 4: Direct File Upload


- [x] 10. Configure direct file upload


- [x] 10.1 Update frontend upload logic


  - Modify `frontend/src/utils/api.ts` or upload component
  - Send files directly to backend URL (not through Vercel)
  - Use `VITE_API_URL` environment variable
  - Remove any Vercel proxy for `/api/upload`
  - _Requirements: 3.1, 3.2_



- [x] 10.2 Update Vercel configuration





  - Modify `vercel.json`
  - Ensure `/api/upload` is NOT proxied
  - Keep other `/api/*` routes for page serving


  - Set `VITE_API_URL` in Vercel dashboard: `https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io`
  - _Requirements: 3.1, 3.2_

- [ ] 10.3 Test large file uploads



  - Test 50MB PDF (should succeed)
  - Test 99MB PDF (should succeed)
  - Test 101MB PDF (should fail with HTTP 413)
  - Test 9MB image (should succeed)
  - Test 11MB image (should fail with HTTP 413)
  - _Requirements: 3.3, 3.4, 3.5_

### Phase 5: Comprehensive End-to-End Testing

- [x] 11. Create comprehensive E2E test suite





- [x] 11.1 Set up test infrastructure

  - Create `backend/tests/test_e2e.py`
  - Install test dependencies: `pytest`, `pytest-asyncio`, `httpx`
  - Configure test environment with test backend URL
  - Create test fixtures for sample files (PDF, images)
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_


- [x] 11.2 Implement upload workflow tests

  - Test: Upload valid PDF → verify session created
  - Test: Upload valid PDF → verify pages generated
  - Test: Upload valid PDF → verify thumbnails created
  - Test: Upload invalid file → verify HTTP 415 error
  - Test: Upload oversized file → verify HTTP 413 error
  - _Requirements: 6.1, 6.5_


- [x] 11.3 Implement inpainting workflow tests

  - Test: Create mask → send inpaint request → verify result
  - Test: Inpaint with invalid session → verify HTTP 404
  - Test: Inpaint with invalid mask → verify error handling
  - Test: Inpaint result retrieval and caching

  - _Requirements: 6.2_

- [x] 11.4 Implement text editing workflow tests

  - Test: Add text element → verify persistence
  - Test: Update text formatting → verify changes saved
  - Test: Delete text element → verify removal

  - Test: Multiple text elements on same page
  - _Requirements: 6.3_

- [x] 11.5 Implement export workflow tests

  - Test: Export PDF with text → verify file generated
  - Test: Export PDF with inpainted regions → verify changes applied

  - Test: Export multi-page PDF → verify all pages included
  - Test: Export with compression → verify file size reduced
  - _Requirements: 6.4_

- [x] 11.6 Implement security tests


  - Test: Rate limiting (501 requests → HTTP 429)
  - Test: Health checks excluded from rate limit
  - Test: CORS blocks unauthorized origins
  - Test: CORS allows production origins
  - Test: File validation rejects fake MIME types
  - _Requirements: 6.6, 6.7_

### Phase 6: Deployment & Documentation

- [ ] 12. Update deployment configuration
- [ ] 12.1 Configure production environment variables
  - Azure Container Apps: Set `AZURE_STORAGE_CONNECTION_STRING`
  - Azure Container Apps: Set `ENVIRONMENT=production`
  - Azure Container Apps: Set `CORS_ORIGINS=https://scanscribe.vercel.app,https://scanscribe.app`
  - Vercel: Set `VITE_API_URL=https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io`
  - Document all variables in `docs/DEPLOYMENT.md`

- [ ] 12.2 Deploy and verify
  - Deploy backend to Azure Container Apps
  - Deploy frontend to Vercel
  - Verify blob storage connection
  - Verify scale-to-zero works (wait 10 minutes, check replicas)
  - Verify wake-up ping reduces cold start latency
  - Test large file upload (50MB+)
  - Monitor logs for errors

## Success Criteria

✅ **Storage**: Azure Blob Storage integrated, lifecycle management active
✅ **Cost**: Scale-to-zero working, log sampling at 10%, GHCR migration complete
✅ **Security**: Rate limiting (500/hr), production CORS, file validation
✅ **Performance**: Direct uploads bypass Vercel limit, large files (100MB) work
✅ **Testing**: Comprehensive E2E tests pass, all workflows verified
✅ **Deployment**: Production stable, no errors, monitoring active
