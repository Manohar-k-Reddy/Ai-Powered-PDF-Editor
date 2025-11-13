# Implementation Plan

## Overview

This implementation plan breaks down ScanScribe V1.5 into discrete, incremental coding tasks. Each task builds on previous work and includes specific file modifications, code implementations, and testing requirements. Tasks are organized by feature area with clear dependencies.

## Task List

- [x] 1. Backend: Implement scanned document detection





  - Modify `backend/app/services/pdf_processor.py` to analyze PDF metadata during upload
  - Check for scanner-specific metadata fields (`Producer`, `Creator` containing scanner software names)
  - Analyze image characteristics (noise levels, texture patterns) using PIL
  - Add `is_scanned` boolean field to `PageInfo` model in `backend/app/models/page_info.py`
  - Return `is_scanned` flag in upload response for each page
  - _Requirements: 1.6_

- [x] 2. Frontend: Create text filter service module





  - Create new file `frontend/src/services/textFilterService.ts`
  - Implement `TextFilterService` class with methods: `getDefaultTextColor()`, `getFilteredTextProps()`, `applyFiltersToTextNode()`
  - Define `TextFilterConfig` and `FilteredTextProps` interfaces
  - Export singleton instance for use across components
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 3. Frontend: Update type definitions for text formatting





  - Modify `frontend/src/types/editor.ts` to add new fields to `TextFormatting` interface
  - Add `fontWeight`, `fontStyle`, `textDecoration`, `align` properties
  - Update `TextElement` interface with same new properties
  - Add `isScanned` boolean to `PageInfo` interface
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_


- [x] 4. Frontend: Integrate text filters into CanvasEditor



  - Modify `frontend/src/components/CanvasEditor.tsx` to import `TextFilterService`
  - Update `textFormatting` default state to use `getDefaultTextColor(page.isScanned)`
  - Modify `<Text>` component rendering to conditionally apply filters based on `page.isScanned`
  - Add `filters={page.isScanned ? [Konva.Filters.Blur] : undefined}`
  - Add `blurRadius={page.isScanned ? 0.35 : 0}`
  - Add `globalCompositeOperation={page.isScanned ? 'multiply' : 'source-over'}`
  - Call `node.cache()` after applying filters to text nodes
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

-

- [x] 5. Frontend: Add formatting toggle buttons to Toolbar



  - Modify `frontend/src/components/Toolbar.tsx` to add Bold, Italic, Underline buttons
  - Create button group in "Text Formatting" section below font selector
  - Implement toggle logic: `fontWeight: 'normal' | 'bold'`, `fontStyle: 'normal' | 'italic'`, `textDecoration: 'none' | 'underline'`
  - Add active state styling to show which formats are applied
  - Update `onTextFormattingChange` handler to toggle properties
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 6. Frontend: Add text alignment buttons to Toolbar





  - Modify `frontend/src/components/Toolbar.tsx` to add Left, Center, Right alignment buttons
  - Create button group below formatting toggles
  - Add alignment icons (standard text alignment SVG icons)
  - Implement click handlers to update `align` property
  - _Requirements: 2.5, 2.6_
-

- [x] 7. Frontend: Implement text alignment positioning logic




  - Modify `frontend/src/components/CanvasEditor.tsx` to add `applyTextAlignment()` function
  - Calculate text width using Konva's `getWidth()` method
  - Adjust `x` position based on alignment: left (no change), center (x - width/2), right (x - width)
  - Update text node's `align` property
  - Call `batchDraw()` to re-render
  - Apply alignment when user clicks alignment buttons
  - _Requirements: 2.6, 2.7_
-

- [x] 8. Frontend: Create feedback button component




  - Create new file `frontend/src/components/FeedbackButton.tsx`
  - Implement fixed-position button (bottom-right, 20px margin)
  - Add speech bubble icon or "Feedback" text
  - Implement click handler: check for `feedbackFormUrl` prop, otherwise use `mailto:` link
  - Add hover effects and tooltip
  - Create corresponding CSS file `frontend/src/components/FeedbackButton.css`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
-

- [x] 9. Frontend: Integrate feedback button into App




  - Modify `frontend/src/App.tsx` to import and render `FeedbackButton` component
  - Add component outside main content area so it's always visible
  - Configure with email: `feedback@scanscribe.app` (or environment variable)
  - Optionally configure `feedbackFormUrl` if Google Form is available
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 10. Frontend: Create wake-up ping service





  - Create new file `frontend/src/services/wakeupService.ts`
  - Implement `WakeupService` class with `sendWakeupPing()` method
  - Use `fetch()` with `mode: 'no-cors'` for fire-and-forget request
  - Target `/health` endpoint
  - Add flag to prevent duplicate pings
  - Export singleton instance
  - _Requirements: 4.2, 4.3_


- [x] 11. Frontend: Integrate wake-up ping into App




  - Modify `frontend/src/App.tsx` to import `wakeupService`
  - Add `useEffect` hook that runs once on mount
  - Call `wakeupService.sendWakeupPing()` immediately when app loads
  - Do not show loading indicators or block user interaction
  - _Requirements: 4.2, 4.3_

-


- [x] 12. Frontend: Create keep-alive ping service


  - Create new file `frontend/src/services/keepAliveService.ts`
  - Implement `KeepAliveService` class with `start()`, `stop()`, `sendPing()` methods
  - Set up interval: 7 minutes (420,000ms)
  - Implement visibility change handler using `document.visibilityState` API
  - Only send pings when tab is visible
  - Pause interval when tab is hidden
  - _Requirements: 4.4, 4.5, 4.6_

- [x] 13. Frontend: Integrate keep-alive service into App








  - Modify `frontend/src/App.tsx` to import `keepAliveService`
  - Add `useEffect` hook that starts service when document is loaded
  - Call `keepAliveService.start()` after successful document upload
  - Call `keepAliveService.stop()` in cleanup function
  - _Requirements: 4.4, 4.5, 4.6_

- [ ] 14. Backend: Create blob storage service module
  - Create new file `backend/app/services/storage_service.py`
  - Implement `BlobStorageService` class using `azure.storage.blob`
  - Add methods: `upload_file()`, `download_file()`, `delete_session()`, `list_session_files()`
  - Use connection string from environment variable `AZURE_STORAGE_CONNECTION_STRING`
  - Create container named `sessions` if it doesn't exist
  - Use blob path format: `sessions/{session_id}/{file_path}`
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 15. Backend: Migrate session manager to blob storage
  - Modify `backend/app/services/session_manager.py` to use `BlobStorageService`
  - Replace file system operations with blob storage calls
  - Update `create_session()` to create blob directory structure
  - Update `get_session_path()` to return blob paths
  - Update `cleanup_old_sessions()` to delete blobs
  - Maintain backward compatibility during migration
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [ ] 16. Infrastructure: Configure Azure Blob Storage lifecycle management
  - Create lifecycle management rule in Azure Portal or via ARM template
  - Rule name: `delete-old-sessions`
  - Filter: Prefix = `sessions/`
  - Condition: Last modified > 48 hours ago
  - Action: Delete blob
  - Verify rule is active and running daily
  - _Requirements: 5.2, 5.3, 5.4, 5.5_

- [ ] 17. Backend: Implement log sampling filter
  - Modify `backend/app/utils/logging_config.py` to add `SamplingFilter` class
  - Implement `filter()` method that samples based on configured rate
  - Always allow ERROR and CRITICAL level logs (100%)
  - Sample INFO and DEBUG logs at configured rate (10% in production)
  - Add `enable_sampling` and `sample_rate` parameters to `setup_logging()`
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [ ] 18. Backend: Configure production log sampling
  - Modify `backend/app/main.py` to enable sampling based on environment
  - Set `enable_sampling=True` when `ENVIRONMENT=production`
  - Set `sample_rate=0.1` (10%) for production
  - Keep `enable_sampling=False` for development (100% logs)
  - Add logging statement to confirm sampling configuration
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [ ] 19. CI/CD: Update GitHub Actions workflow for GHCR
  - Modify `.github/workflows/docker-publish.yml` file
  - Change login action to use `registry: ghcr.io`
  - Use `username: ${{ github.actor }}` and `password: ${{ secrets.GITHUB_TOKEN }}`
  - Update image tag to `ghcr.io/${{ github.repository_owner }}/scanscribe-backend:latest`
  - Remove ACR-specific steps and secrets
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

- [ ] 20. Infrastructure: Update Azure Container Apps deployment for GHCR
  - Modify deployment script or `azure-container-app.yaml`
  - Change `--image` parameter to GHCR path: `ghcr.io/{username}/scanscribe-backend:latest`
  - Update `--registry-server` to `ghcr.io`
  - Update `--registry-username` to GitHub username
  - Update `--registry-password` to use GitHub PAT with `read:packages` scope
  - Remove ACR-specific parameters
  - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [ ] 21. Infrastructure: Configure scale-to-zero and secure ingress in Azure Container Apps
  - Modify `azure-container-app.yaml` or deployment script
  - Set `minReplicas: 0` in scale configuration
  - Set `maxReplicas: 10` (or desired maximum)
  - Configure scale-down timeout to 10 minutes (600 seconds)
  - Add HTTP scaling rule with `concurrentRequests: 10`
  - Configure ingress: `external: true`, `targetPort: 8000`, `allowInsecure: false`
  - Verify port 8000 is only accessible through Azure ingress (not directly from internet)
  - Deploy updated configuration
  - _Requirements: 4.1, 4.7, 8.9_

- [ ] 22. Backend: Create rate limiter middleware
  - Create new file `backend/app/middleware/rate_limiter.py`
  - Implement `RateLimiter` class with sliding window algorithm
  - Use in-memory storage with `defaultdict` for request tracking
  - Configure: 100 requests per 60-minute window
  - Implement `check_rate_limit()` method with async lock
  - Create `rate_limit_middleware()` function to integrate with FastAPI
  - Extract client IP from `X-Forwarded-For` header (handle proxies)
  - Return HTTP 429 when limit exceeded
  - _Requirements: 8.1, 8.7_

- [ ] 23. Backend: Integrate rate limiter into application
  - Modify `backend/app/main.py` to import `rate_limit_middleware`
  - Add middleware using `app.middleware("http")(rate_limit_middleware)`
  - Place before CORS middleware to rate limit all requests
  - Add logging for rate limit violations
  - _Requirements: 8.1_

- [ ] 24. Backend: Enhance file validation with MIME type checking and update size limits
  - Modify `backend/app/utils/file_validator.py` to update size constants
  - Change `MAX_PDF_SIZE` to 100MB (100 * 1024 * 1024 bytes)
  - Keep `MAX_IMAGE_SIZE` at 10MB for JPG/PNG files
  - Update `validate_file_size()` to use new limits with clear error messages
  - Add `validate_file_type_strict()` function using `python-magic` library
  - Verify MIME type matches file extension
  - Add to `requirements.txt`: `python-magic-bin==0.4.14` (Windows) or `python-magic==0.4.27` (Linux)
  - Update upload endpoint to use strict validation
  - _Requirements: 8.2, 8.3, 8.4_

- [ ] 25. Backend: Add path traversal prevention
  - Modify `backend/app/utils/file_validator.py` to add `validate_session_id()` function
  - Use regex pattern `^[a-zA-Z0-9_-]{43,}$` to validate session IDs
  - Add `sanitize_filename()` function to remove dangerous characters
  - Update session manager to validate session IDs before file operations
  - _Requirements: 8.7, 10.5_

- [ ] 26. Backend: Configure environment-based CORS
  - Modify `backend/app/main.py` CORS configuration
  - Read `ENVIRONMENT` variable to determine dev vs production
  - In production: Read `CORS_ORIGINS` from environment, validate no localhost origins
  - In development: Use hardcoded localhost origins only
  - Validate no wildcard (`*`) in any environment
  - Raise error if localhost found in production or production URL in development
  - Set explicit `allow_methods` and `allow_headers` (no wildcards)
  - Add `max_age=3600` to cache preflight requests
  - Add logging to show which origins are configured
  - _Requirements: 8.5, 8.6, 8.7, 8.9_

- [ ] 27. Frontend: Implement Content Security Policy
  - Create new file `frontend/src/utils/security.ts`
  - Implement `setupContentSecurityPolicy()` function
  - Define CSP directives: `default-src`, `script-src`, `style-src`, `img-src`, `connect-src`, etc.
  - Create meta tag and append to document head
  - Only apply in production build (check `import.meta.env.PROD`)
  - _Requirements: 9.1, 9.2, 9.3_

- [ ] 28. Frontend: Integrate CSP into application
  - Modify `frontend/src/main.tsx` to import `setupContentSecurityPolicy`
  - Call function before rendering React app
  - Only execute in production environment
  - _Requirements: 9.1, 9.2_

- [ ] 29. Frontend: Create client-side file validation utility with updated size limits
  - Create new file `frontend/src/utils/fileValidation.ts`
  - Implement `validateFileUpload()` function to check extension and size
  - Allowed extensions: `.pdf`, `.jpg`, `.jpeg`, `.png`
  - Maximum size: 100MB for PDFs, 10MB for images
  - Detect file type from extension and apply appropriate limit
  - Implement `sanitizeErrorMessage()` function to convert API errors to user-friendly messages
  - _Requirements: 9.3, 9.4, 9.5_

- [ ] 30. Frontend: Integrate file validation into upload component
  - Modify `frontend/src/components/DocumentUpload.tsx` to import validation utilities
  - Call `validateFileUpload()` before initiating upload
  - Display validation errors using existing error handling
  - Use `sanitizeErrorMessage()` for all API errors
  - Never expose raw error messages or stack traces
  - _Requirements: 9.3, 9.4, 9.5, 9.6_

- [ ] 31. Backend: Implement cryptographically secure session IDs
  - Modify `backend/app/services/session_manager.py` to enhance `create_session()` method
  - Use `secrets.token_bytes(32)` for random generation
  - Add timestamp for uniqueness
  - Hash with SHA-256 to create 64-character hex session ID
  - Store session metadata: `created_at`, `expires_at`, `last_accessed`
  - _Requirements: 10.1, 10.2_

- [ ] 32. Backend: Add session validation and expiration
  - Modify `backend/app/services/session_manager.py` to add `validate_session()` method
  - Check session ID format with regex
  - Verify session exists in storage
  - Check expiration (2 hours from creation)
  - Delete expired sessions automatically
  - Update `last_accessed` timestamp on valid access
  - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6_

- [ ] 33. Backend: Integrate session validation into API endpoints
  - Modify `backend/app/api/pages.py`, `inpaint.py`, `export.py` to validate sessions
  - Call `session_manager.validate_session()` before processing requests
  - Return HTTP 410 (Gone) for expired sessions
  - Return HTTP 404 for non-existent sessions
  - Add logging for session validation failures
  - _Requirements: 10.3, 10.4_

- [ ]* 34. Testing: Create unit tests for text filter service
  - Create `frontend/src/services/textFilterService.test.ts`
  - Test `getDefaultTextColor()` returns correct colors for scanned/normal documents
  - Test `getFilteredTextProps()` returns correct filter configuration
  - Test filter application doesn't throw errors
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [ ]* 35. Testing: Create unit tests for validation utilities
  - Create `frontend/src/utils/fileValidation.test.ts`
  - Test file extension validation (valid and invalid extensions)
  - Test file size validation (under and over limit)
  - Test empty file detection
  - Test error message sanitization for various HTTP status codes
  - _Requirements: 9.3, 9.4, 9.5_

- [ ]* 36. Testing: Create unit tests for rate limiter
  - Create `backend/tests/test_rate_limiter.py`
  - Test rate limit enforcement (101st request blocked)
  - Test window sliding (old requests expire)
  - Test multiple IPs tracked independently
  - Test X-Forwarded-For header parsing
  - _Requirements: 8.1, 8.7_

- [ ]* 37. Testing: Create unit tests for session security
  - Create `backend/tests/test_session_manager.py`
  - Test session ID generation (format, uniqueness, entropy)
  - Test session validation (valid, expired, non-existent)
  - Test session ID format validation (reject path traversal attempts)
  - Test expiration enforcement
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [ ]* 38. Testing: Integration test for realistic text rendering
  - Create end-to-end test that uploads scanned PDF
  - Verify `isScanned: true` in response
  - Add text element and verify filters applied
  - Export PDF and verify text rendered with filters
  - Compare with normal PDF (no filters)
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

- [ ]* 39. Testing: Integration test for scale-to-zero
  - Deploy to staging environment with scale-to-zero enabled
  - Wait 10 minutes and verify backend scales to 0 replicas
  - Send request and measure cold start time
  - Verify wake-up ping reduces perceived latency
  - Test keep-alive prevents scale-down during active use
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

- [ ]* 40. Testing: Security penetration testing
  - Test rate limiting with automated requests (verify 429 after 100 requests)
  - Attempt file upload with malicious MIME type (verify rejection)
  - Attempt path traversal in session IDs (verify rejection)
  - Test CORS with unauthorized origins (verify blocking)
  - Verify CSP blocks inline scripts
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 9.1, 9.2, 10.5_



## Additional Security Tasks (Recommended)

- [ ] 41. Backend: Implement security headers middleware
  - Create new file `backend/app/middleware/security_headers.py`
  - Implement `SecurityHeadersMiddleware` class extending `BaseHTTPMiddleware`
  - Add headers: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `X-XSS-Protection: 1; mode=block`
  - Add `Strict-Transport-Security` header for HTTPS requests
  - Add `Referrer-Policy` and `Permissions-Policy` headers
  - Integrate middleware in `backend/app/main.py`
  - _Requirements: 11.1, 11.2, 11.6_

- [ ] 42. Backend: Implement request size limit middleware
  - Create `RequestSizeLimitMiddleware` class in `backend/app/main.py`
  - Set maximum upload size: 100MB for multipart/form-data
  - Set maximum JSON size: 1MB for application/json
  - Check `Content-Length` header before processing
  - Return HTTP 413 for oversized requests
  - Integrate middleware in application
  - _Requirements: 11.5_

- [ ] 43. Backend: Add concurrent request limiting to rate limiter
  - Modify `backend/app/middleware/rate_limiter.py` to add `max_concurrent` parameter
  - Track concurrent requests per IP using `defaultdict(int)`
  - Implement `check_concurrent_limit()` and `release_concurrent()` methods
  - Limit to 10 concurrent requests per IP
  - Return HTTP 429 when concurrent limit exceeded
  - Always release concurrent slot in finally block
  - _Requirements: 11.3_

- [ ] 44. Backend: Create security monitoring service
  - Create new file `backend/app/services/security_monitor.py`
  - Implement `SecurityMonitor` class with pattern detection
  - Track failed requests per IP (threshold: 20 in 1 hour)
  - Track rapid session creation (threshold: 10 in 10 minutes)
  - Log suspicious activity with IP and pattern details
  - Maintain suspicious IP set for flagging
  - Export singleton instance for use across application
  - _Requirements: 11.4_

- [ ] 45. Backend: Integrate security monitoring into endpoints
  - Modify `backend/app/api/upload.py` to record session creation
  - Modify error handlers to record failed requests
  - Call `security_monitor.record_failed_request()` on validation failures
  - Call `security_monitor.record_session_creation()` on new sessions
  - Add logging for detected patterns
  - _Requirements: 11.4_

- [ ] 46. Backend: Disable error detail exposure in production
  - Modify `backend/app/main.py` exception handlers
  - Check `ENVIRONMENT` variable in error responses
  - Return generic error messages in production
  - Include detailed stack traces only in development
  - Never expose file paths, database details, or internal structure
  - _Requirements: 11.6_

- [ ]* 47. Optional: Implement IP allowlist/blocklist middleware
  - Create new file `backend/app/middleware/ip_filter.py`
  - Implement `IPFilterMiddleware` class
  - Read `IP_ALLOWLIST` and `IP_BLOCKLIST` from environment variables
  - Parse comma-separated IP lists
  - Check client IP against allowlist (if configured)
  - Check client IP against blocklist
  - Return HTTP 403 for blocked IPs
  - Log blocked attempts
  - _Requirements: 12.1, 12.2, 12.4, 12.5_

- [ ]* 48. Optional: Set up Cloudflare for DDoS protection
  - Create Cloudflare account (free tier)
  - Add domain to Cloudflare
  - Update DNS to point to Cloudflare nameservers
  - Configure proxy for backend subdomain
  - Enable "Under Attack Mode" if needed
  - Configure page rules for caching
  - Set up rate limiting rules in Cloudflare dashboard
  - Test traffic routing through Cloudflare
  - _Note: This is optional but highly recommended for production_

- [ ]* 49. Testing: Security headers validation
  - Use `curl` or browser dev tools to verify security headers
  - Check `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`
  - Verify `Strict-Transport-Security` on HTTPS
  - Test with security header scanner (securityheaders.com)
  - _Requirements: 11.1, 11.2_

- [ ]* 50. Testing: Request size limit validation
  - Attempt to upload 51MB file (should fail with 413)
  - Attempt to send 2MB JSON payload (should fail with 413)
  - Verify legitimate uploads under limits succeed
  - Test with various content types
  - _Requirements: 11.5_

- [ ]* 51. Testing: Concurrent request limit validation
  - Use load testing tool to send 15 concurrent requests from same IP
  - Verify first 10 succeed, remaining 5 get 429
  - Verify requests complete and slots are released
  - Test with multiple IPs to ensure independence
  - _Requirements: 11.3_

- [ ]* 52. Testing: Security monitoring validation
  - Trigger 25 failed requests from same IP in 1 hour
  - Verify suspicious activity is logged
  - Create 15 sessions from same IP in 10 minutes
  - Verify rapid session creation is logged
  - Check logs for warning messages with IP details
  - _Requirements: 11.4_



- [ ]* 53. Testing: Environment isolation validation
  - Deploy to staging with `ENVIRONMENT=production`
  - Attempt to access from localhost (should fail with CORS error)
  - Verify production CORS origins are configured correctly
  - Deploy to development with `ENVIRONMENT=development`
  - Verify localhost origins work in development
  - Attempt to access from production URL (should fail)
  - _Requirements: 8.5, 8.6_

- [ ]* 54. Testing: File size limit validation
  - Upload 99MB PDF (should succeed)
  - Upload 101MB PDF (should fail with 413)
  - Upload 9MB image (should succeed)
  - Upload 11MB image (should fail with 413)
  - Verify error messages are user-friendly
  - _Requirements: 8.3, 9.4_

- [ ]* 55. Testing: Port configuration validation
  - Verify backend listens on port 8000 internally
  - Attempt to access `http://<container-ip>:8000` directly (should fail from internet)
  - Verify Azure ingress URL works: `https://<app-name>.azurecontainerapps.io`
  - Verify HTTP requests redirect to HTTPS
  - Check that TLS certificate is valid
  - _Requirements: 8.9_


## Bug Fix: Realistic Text Rendering (High Priority)

- [x] 56. **BUG FIX:** Fix realistic text rendering with Auto-Match feature





  - **Core Fix (Critical):**
    - Modify `frontend/src/components/CanvasEditor.tsx` text rendering logic
    - Wrap Text nodes in Konva.Group when `page.isScanned` is true
    - Apply `globalCompositeOperation="multiply"` to the Group (not the Text)
    - Apply blur filter to Text node and call `node.cache()` to force rendering
    - Update export logic to preserve effects (multiply blend + blur in canvas context)
    - Test that multiply blend mode now shows paper texture through text
    - Verify text still draggable, editable, and transformable
  - **Auto-Match Feature:**
    - Create `frontend/src/services/documentAnalyzer.ts` with pixel analysis
    - Detect average text color, paper brightness, and texture intensity
    - Calculate optimal blur radius (0.2-0.8) and opacity (0.85-0.95)
    - Add "Text Appearance" section to `Toolbar.tsx` with Auto/Manual mode toggle
    - In Auto mode: "Auto-Match Document" button that analyzes and applies settings
    - In Manual mode: Sliders for opacity (0-100%), blur (0-2px), and color picker
    - Display detected settings (color, brightness, texture percentage)
    - Save mode preference to localStorage
  - **Type Updates:**
    - Add `opacity?: number`, `blurRadius?: number`, `realisticMode?: boolean` to `TextElement` interface
    - Update text creation and persistence to include these fields
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_

