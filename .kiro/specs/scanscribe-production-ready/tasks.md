# Implementation Plan: ScanScribe Production Readiness

This implementation plan breaks down the production readiness work into discrete, actionable coding tasks. Each task builds incrementally on previous work and references specific requirements from the requirements document.

## ⚠️ IMPORTANT: Current Codebase Analysis

**CRITICAL ISSUES IN EXISTING CODE:**
1. **Destructive Inpainting** (`backend/app/api/inpaint.py` lines 113-125): Currently REUSES previously inpainted images, causing quality loss. Tasks 1-9 FIX this.
2. **Response Model Incomplete** (`backend/app/models/inpaint_response.py`): Missing patch coordinate fields. Task 3 adds them.
3. **Frontend Uses Mutable Base** (`frontend/src/components/CanvasEditor.tsx`): `baseImageUrl` changes on each inpaint. Tasks 5-8 fix this.
4. **No Colorspace Optimization** (`backend/app/services/pdf_processor.py`): Uses default RGB. Tasks 10-11 add detection.
5. **No Compression** (`compile_images_to_pdf`): No compress parameter. Task 12 adds it (BREAKING CHANGE).

**Phase 1 = FIXING BROKEN CODE, not adding new features!**

## Phase 1: Critical Bug Fixes (NEW - HIGH PRIORITY)

### Bug Fix 1: Non-Destructive Inpainting Workflow

- [x] 1. Implement Bounding Box Calculation





  - Add `calculate_bounding_box()` method to `backend/app/services/inpainting_service.py`
  - Implement numpy-based pixel detection to find mask boundaries
  - Add configurable padding parameter (default 20px)
  - Return tuple of (x_min, y_min, x_max, y_max)
  - Add comprehensive logging for bounding box coordinates
  - _Requirements: 1.2_

- [x] 2. Implement Patch-Based Inpainting Service





  - Create new `inpaint_patch()` method in `backend/app/services/inpainting_service.py`
  - Load original high-res image and mask (NOT the previously inpainted version)
  - Calculate bounding box and crop both image and mask
  - Resize ONLY the crop to 512x512 for LaMa model
  - Run LaMa inference on 512x512 crop
  - Resize 512x512 result back to original crop dimensions
  - Save patch and return dict with patch_path, x, y, width, height, processing_time
  - NOTE: This REPLACES the existing destructive workflow that reuses inpainted images
  - _Requirements: 1.1, 1.2, 1.3, 1.4_
-

- [x] 3. Update Inpaint API Endpoint for Patches




  - FIRST: Update `backend/app/models/inpaint_response.py` to add new fields:
    - Add `patch_url: str` (or rename `inpainted_image_url` to `patch_url`)
    - Add `patch_x: int`
    - Add `patch_y: int`
    - Add `patch_width: int`
    - Add `patch_height: int`
    - Keep `processing_time: float`
  - THEN: Modify `backend/app/api/inpaint.py` to use new `inpaint_patch()` method
  - REMOVE the destructive logic that reuses previous inpainted images (lines 113-125)
  - ALWAYS use original page from `session_path / "pages" / page_filename`
  - Create `patches` directory in session path
  - Generate unique patch filenames with timestamp
  - Return patch URL and coordinates instead of full image URL
  - _Requirements: 1.5_

-

- [x] 4. Create Patch Serving Endpoint


  - Add new GET endpoint `/api/patches/{document_id}/{page_number}/{filename}` in `backend/app/api/pages.py`
  - Implement session validation and patch file serving
  - Add proper error handling for missing patches
  - Set appropriate cache headers for patch images
  - _Requirements: 1.5_

- [x] 5. Update Frontend State for Patch-Based Rendering




  - FIRST: Create InpaintedPatch interface in `frontend/src/types/editor.ts`:
    ```typescript
    export interface InpaintedPatch {
      id: string;
      url: string;
      x: number;
      y: number;
      width: number;
      height: number;
      timestamp: number;
    }
    ```
  - THEN: Modify `frontend/src/components/CanvasEditor.tsx` state management
  - REPLACE `const [baseImageUrl, setBaseImageUrl]` with `const [originalBaseImageUrl] = useState<string>(page.imageUrl)` (immutable)
  - ADD `const [inpaintedPatches, setInpaintedPatches] = useState<InpaintedPatch[]>([])` 
  - ADD `const [patchImages, setPatchImages] = useState<Map<string, HTMLImageElement>>(new Map())`
  - KEEP `inpaintingHistory` for backward compatibility but use `inpaintedPatches` for rendering
  - _Requirements: 1.6, 1.8_
-

- [x] 6. Update Inpainting Handler for Patches




  - Modify `handleApplyErase()` in `frontend/src/components/CanvasEditor.tsx`
  - Update API call to expect new response format: `{ patch_url, patch_x, patch_y, patch_width, patch_height, processing_time }`
  - REMOVE the code that updates `baseImageUrl` (lines ~950-960)
  - REMOVE the code that calls `setPageImage(inpaintedImg)` with the full inpainted image
  - INSTEAD: Load patch image and add to patchImages Map
  - Add new patch to inpaintedPatches array
  - Update history to include patches in snapshot
  - DO NOT modify originalBaseImageUrl (it should never change)
  - _Requirements: 1.5, 1.6_
-

- [x] 7. Implement Layered Canvas Rendering




  - Update Konva Stage in `frontend/src/components/CanvasEditor.tsx`
  - Layer 1: Render originalBaseImage (never changes)
  - Layer 2: NEW - Render all inpainted patches at their x,y coordinates
  - Layer 3: Render erase mask strokes
  - Layer 4: Render text elements
  - Ensure proper z-index ordering
  - _Requirements: 1.6, 1.7_

- [x] 8. Update Export Function for Patches




  - Modify `getFlattenedImage()` in `frontend/src/components/CanvasEditor.tsx`
  - Draw original base image first
  - Loop through inpaintedPatches and draw each at its x,y position
  - Draw text elements on top
  - Return flattened base64 image
  - _Requirements: 1.6, 1.7_

- [x] 9. Test Non-Destructive Workflow






  - Test single inpainting operation maintains quality
  - Test multiple (5+) inpainting operations on same page
  - Verify no quality degradation after multiple operations
  - Test with both digital PDFs and scanned documents
  - Measure and log processing time improvements
  - _Requirements: 1.7_

### Bug Fix 2: Optimized PDF Processing

- [ ] 10. Implement Colorspace Detection
  - Add `detect_colorspace()` method to `backend/app/services/pdf_processor.py`
  - Analyze page pixmap at low resolution (72 DPI)
  - Check if page is grayscale by comparing R==G==B channels
  - Return 'gray' for B&W/grayscale, 'rgb' for color
  - Add logging for detected colorspace per page
  - _Requirements: 3.2_

- [ ] 11. Update PDF to Image Conversion
  - Modify `convert_pdf_to_images()` in `backend/app/services/pdf_processor.py`
  - Call `detect_colorspace()` for each page before conversion
  - Use detected colorspace in `page.get_pixmap(colorspace=...)` call
  - Log size reduction achieved (compare to RGBA size)
  - Maintain 300 DPI resolution
  - _Requirements: 3.1, 3.2_

- [ ] 12. Implement JPEG Compression for Export
  - Modify `compile_images_to_pdf()` in `backend/app/services/pdf_processor.py`
  - Add `compress: bool = True` parameter to method signature (BREAKING CHANGE)
  - Find and update all callers of this method (check backend/app/api/export.py)
  - Open each image with PIL and detect mode
  - Convert RGBA to RGB with white background
  - Convert LA to L (grayscale)
  - Compress to JPEG at 85% quality using io.BytesIO buffer
  - Insert compressed JPEG stream into PyMuPDF page using `page.insert_image(rect, stream=jpeg_data)`
  - _Requirements: 3.3, 3.4_

- [ ] 13. Add Compression Statistics Logging
  - Track original image sizes in `compile_images_to_pdf()`
  - Track compressed JPEG sizes
  - Calculate and log compression ratio
  - Log total size reduction for entire PDF
  - Add metrics for monitoring file size trends
  - _Requirements: 3.7_

- [ ]* 14. Test File Size Optimization
  - Test with 20KB scanned B&W PDF
  - Verify export is under 10MB (requirement: within 10x original)
  - Test with color PDFs and mixed content
  - Measure compression ratios for different document types
  - Verify text readability after compression
  - _Requirements: 3.5, 3.6_

## Phase 1: Canvas Rendering Fix (COMPLETED BEFORE SPEC CREATION)

- [x] 15. Fix PDF Canvas Rendering Issue
  - NOTE: This task was completed BEFORE this spec was created
  - It addressed the immediate rendering issue but did NOT fix the quality degradation bug
  - Tasks 1-14 (Phase 0) are NEW work to fix the underlying quality issues
  - Modify `frontend/src/components/CanvasEditor.tsx` to add explicit layer redraw after image load
  - Add cache-busting timestamp to image URLs to prevent stale cache issues
  - Implement comprehensive error logging for image load failures with URL and error details
  - Add error toast notification when image fails to load
  - Test with various PDF sizes and formats to ensure consistent rendering
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

## Phase 2: Compressed Export Feature

- [ ] 16. Implement Backend Compression Service
  - Create `backend/app/utils/compression.py` with image compression function using PIL/Pillow
  - Implement JPEG compression at 85% quality with RGB conversion for RGBA images
  - Add dimension reduction logic to limit maximum dimension to 2048px
  - Implement compression ratio logging and statistics tracking
  - _Requirements: 4.3, 4.4, 4.5_

- [ ] 17. Update Export API Endpoint
  - Modify `backend/app/api/export.py` to accept `compress` boolean parameter
  - Integrate compression service into export workflow
  - Add Content-Length header to response for file size tracking
  - Implement error handling for compression failures with fallback to original
  - Log compression statistics (original size, compressed size, ratio)
  - _Requirements: 4.2, 4.3, 4.4_

- [ ] 18. Create Export Options Modal Component
  - Create `frontend/src/components/ExportOptionsModal.tsx` with two export options
  - Design modal UI with "Download Normal" and "Download Compressed" buttons
  - Add option descriptions and file size estimates
  - Implement modal open/close state management
  - Add loading state during export operations
  - _Requirements: 4.1_

- [ ] 19. Integrate Export Modal into Frontend
  - Modify `frontend/src/App.tsx` to add export modal state management
  - Update export handler to pass compression flag to API
  - Extract file size from response headers and display to user
  - Add success toast with file size and compression information
  - Update download filename to include "_compressed" suffix for compressed exports
  - _Requirements: 4.1, 4.2, 4.6_

- [ ]* 20. Add Export Feature Tests
  - Write unit tests for compression utility function
  - Write integration tests for export API with compression enabled/disabled
  - Test file size reduction meets 40% minimum requirement
  - Test visual quality of compressed PDFs
  - _Requirements: 4.4, 4.5_

## Phase 3: Backend Production Optimization

- [ ] 21. Create Multi-Stage Dockerfile
  - Create optimized `backend/Dockerfile` with builder and runtime stages
  - Configure non-root user for security
  - Implement minimal runtime dependencies
  - Add health check command
  - Configure Gunicorn with optimal worker settings (3 workers, preload enabled)
  - _Requirements: 5.1, 5.8, 7.1_

- [ ] 22. Implement Health Check Endpoints
  - Enhance existing `/health` endpoint in `backend/app/main.py` to include more details
  - Create new `/ready` endpoint with model loading verification
  - Add memory and disk usage checks to readiness probe using psutil
  - Return appropriate HTTP status codes (200 for healthy, 503 for not ready)
  - _Requirements: 5.6_

- [ ] 23. Add Concurrent Request Handling
  - Modify `backend/app/services/inpainting_service.py` to use ThreadPoolExecutor
  - Implement asyncio Semaphore for concurrency control (max 3 concurrent)
  - Add async wrapper for synchronous inpainting operations
  - Implement model loading in thread pool to avoid blocking startup
  - _Requirements: 5.2_

- [ ] 24. Implement Structured Logging
  - Create `backend/app/utils/logging_config.py` with JSON formatter
  - Configure log sampling for production (10% sampling rate)
  - Add request ID to all log entries
  - Implement log level configuration via environment variable
  - _Requirements: 5.5, 8.4_

- [ ] 25. Add Request Tracing Middleware
  - Create `backend/app/middleware/tracing.py` for request tracing
  - Generate unique request ID for each request
  - Log request start, completion, and duration
  - Add request ID to response headers (X-Request-ID)
  - Implement error logging with request context
  - Register middleware in `backend/app/main.py`
  - _Requirements: 5.5, 8.1_

- [ ] 26. Implement Prometheus Metrics
  - Add `prometheus-client` to `backend/requirements.txt`
  - Create `backend/app/api/metrics.py` with Prometheus metrics endpoint
  - Add request count counter with method, endpoint, and status labels
  - Add request duration histogram
  - Add inpainting duration histogram with appropriate buckets
  - Add active requests gauge and model memory usage gauge
  - Register metrics router in `backend/app/main.py`
  - _Requirements: 8.5_

- [ ] 27. Add Circuit Breaker Pattern
  - Create `backend/app/utils/circuit_breaker.py` with CircuitBreaker class
  - Implement three states: CLOSED, OPEN, HALF_OPEN
  - Configure failure threshold (5 failures) and timeout (60 seconds)
  - Integrate circuit breaker with `backend/app/services/inpainting_service.py`
  - _Requirements: 5.7_

- [ ]* 28. Add Backend Integration Tests
  - Write tests for health check endpoints
  - Write tests for concurrent request handling
  - Write load tests for 3+ concurrent inpainting requests
  - Test circuit breaker behavior under failure conditions
  - _Requirements: 5.2, 5.6_

## Phase 4: Azure Container Apps Configuration

- [ ] 29. Create Azure Container Apps Configuration
  - Create `azure-container-app.yaml` with complete configuration
  - Configure ingress with CORS policy for Vercel frontend
  - Set resource limits (2 CPU, 4GB RAM)
  - Configure liveness, readiness, and startup probes
  - Set up multi-metric scaling rules (HTTP, CPU, memory)
  - Configure environment variables for production
  - _Requirements: 5.1, 5.2, 5.6, 7.2, 7.5_

- [ ] 30. Create Deployment Scripts
  - Create `scripts/deploy-backend.sh` for Azure deployment
  - Add commands for building and pushing Docker image to ACR
  - Add commands for creating/updating container app
  - Document required Azure CLI commands
  - Add rollback procedure documentation
  - _Requirements: 7.1, 7.2_

## Phase 5: Frontend Production Optimization

- [ ] 31. Implement Code Splitting and Lazy Loading
  - Modify `frontend/src/App.tsx` to lazy load CanvasEditor component
  - Lazy load DocumentUpload and ExportOptionsModal components
  - Add webpack chunk names and prefetch hints
  - Wrap lazy components in Suspense with loading fallback
  - _Requirements: 6.2, 6.4_

- [ ] 32. Optimize Vite Configuration
  - Update `frontend/vite.config.ts` with production optimizations
  - Install required packages: `vite-plugin-pwa`, `rollup-plugin-visualizer`, `vite-plugin-compression`
  - Configure manual chunks for vendor libraries (React, Konva, Axios)
  - Enable Terser minification with console removal
  - Add Brotli and Gzip compression plugins
  - Configure PWA plugin with service worker and caching strategies
  - Add bundle analyzer plugin for build analysis
  - Update `frontend/package.json` scripts to include build:analyze
  - _Requirements: 6.4, 6.5, 6.6_

- [ ] 33. Implement Retry Logic with Exponential Backoff
  - Create `frontend/src/utils/retry.ts` with retry utility function
  - Configure retry for 408, 429, 500, 502, 503, 504 status codes
  - Implement exponential backoff (1s, 2s, 4s delays)
  - Add retry interceptor to existing Axios instance in `frontend/src/utils/api.ts`
  - _Requirements: 6.7_

- [ ] 34. Add Error Boundary Component
  - Create `frontend/src/components/ErrorBoundary.tsx`
  - Implement error catching and logging
  - Add error reporting to backend monitoring endpoint
  - Display user-friendly error message with refresh option
  - Wrap App component with ErrorBoundary
  - _Requirements: 8.3_

- [ ] 35. Implement Web Vitals Tracking
  - Install `web-vitals` package: `npm install web-vitals`
  - Create `frontend/src/utils/webVitals.ts` for performance monitoring
  - Track CLS, FID, FCP, LCP, and TTFB metrics
  - Send metrics to analytics endpoint using sendBeacon
  - Integrate Web Vitals reporting in `frontend/src/main.tsx` for production
  - _Requirements: 6.1_

- [ ] 36. Create Vercel Configuration
  - Create `vercel.json` with build and routing configuration
  - Configure security headers (CSP, X-Frame-Options, etc.)
  - Set up cache headers for static assets (1 year) and HTML (no-cache)
  - Configure API proxy to Azure Container Apps backend
  - Add environment variable configuration
  - _Requirements: 7.3, 7.5, 7.6_

- [ ]* 37. Add Frontend Performance Tests
  - Run Lighthouse audit and ensure score >90
  - Test bundle size is under 500KB initial load
  - Verify lazy loading works correctly
  - Test service worker caching behavior
  - _Requirements: 6.1, 6.4_

## Phase 6: Monitoring and Observability

- [ ] 38. Set Up Azure Monitor Integration
  - Add Azure monitoring packages to `backend/requirements.txt`: `opencensus-ext-azure`, `opencensus-ext-requests`, `opencensus-ext-logging`
  - Create `backend/app/utils/monitoring.py` with Application Insights setup
  - Configure OpenCensus trace exporter for Azure
  - Add custom metrics for inpainting duration and export file size
  - Create metric views with distribution aggregations
  - Initialize monitoring in `backend/app/main.py` startup
  - _Requirements: 8.5_

- [ ] 39. Add Request Timeout Configuration
  - Add `gunicorn` to `backend/requirements.txt`
  - Create `backend/gunicorn.conf.py` with worker timeout (120s) and graceful timeout (30s)
  - Update `backend/start.py` to use Gunicorn in production mode
  - Implement request timeout middleware for inpainting operations
  - Add timeout error handling with appropriate HTTP status codes
  - _Requirements: 5.7_

- [ ]* 40. Configure Monitoring Dashboards
  - Create Azure Monitor dashboard for backend metrics
  - Set up alert rules for high error rates and slow responses
  - Configure Vercel Analytics for frontend monitoring
  - Document monitoring setup and alert thresholds
  - _Requirements: 8.5, 8.6_

## Phase 7: Documentation and Deployment

- [ ] 41. Create Deployment Documentation
  - Update README.md with deployment instructions for Azure and Vercel
  - Document all required environment variables
  - Create architecture diagram showing frontend, backend, and Azure services
  - Document rollback procedures
  - Create troubleshooting guide for common issues
  - _Requirements: 7.4_

- [ ] 42. Create Pre-Deployment Checklist
  - Document security checklist (secrets, CORS, rate limiting, HTTPS)
  - Document performance checklist (Docker build, health checks, caching)
  - Document monitoring checklist (logging, metrics, alerts)
  - Document testing checklist (unit tests, integration tests, load tests)
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_

- [ ]* 43. Perform Final Testing
  - Run full end-to-end test suite
  - Perform load testing with 50+ concurrent users
  - Verify all health checks and monitoring endpoints
  - Test rollback procedures
  - Verify cost estimates align with actual usage
  - _Requirements: 5.2, 5.6, 8.5_

## Phase 8: Cost Optimization

- [ ] 44. Implement Cost Optimization Features
  - Add log sampling configuration for production (10% sampling)
  - Configure scale-to-zero for non-production environments
  - Implement automatic cleanup of temporary files
  - Add Azure Blob Storage integration for temporary file storage
  - Document cost optimization strategies and estimated monthly costs
  - _Requirements: 5.4, 5.8_

## Notes

- **Phase 1 is NEW and HIGH PRIORITY** - These tasks fix critical bugs that cause quality degradation and file size explosions
- Tasks marked with `*` are optional and focus on testing/validation
- Each task should be completed and tested before moving to the next
- All code changes should include appropriate error handling and logging
- Environment-specific configuration should use environment variables
- Security best practices should be followed throughout implementation

## Current Codebase Structure

**Backend**:
- Main app: `backend/app/main.py` (FastAPI app with lifespan management)
- API routes: `backend/app/api/` (upload.py, pages.py, inpaint.py, export.py, session.py)
- Services: `backend/app/services/` (inpainting_service.py, pdf_processor.py, session_manager.py, document_registry.py)
- Utils: `backend/app/utils/` (file_validator.py)
- Models: `backend/app/models/` (Pydantic models for requests/responses)
- Entry point: `backend/start.py` (supports --dev and --prod modes)
- Current dependencies: FastAPI, Uvicorn, PyMuPDF, Pillow, ONNX Runtime

**Frontend**:
- Main app: `frontend/src/App.tsx`
- Components: `frontend/src/components/` (CanvasEditor, DocumentUpload, Toolbar, etc.)
- Utils: `frontend/src/utils/` (api.ts, browserDetection.ts, performance.ts)
- Current dependencies: React, Konva, Axios, Vite
- Build tool: Vite (basic configuration)

**Missing Infrastructure**:
- No Dockerfile yet
- No Azure Container Apps configuration
- No Vercel configuration
- No production monitoring setup
- No health check endpoints beyond basic /health
- No compression service
- No export modal component
