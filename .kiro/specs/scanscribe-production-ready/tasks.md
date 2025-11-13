# Implementation Plan: ScanScribe Production Readiness

This implementation plan breaks down the production readiness work into discrete, actionable coding tasks. Each task builds incrementally on previous work and references specific requirements from the requirements document.

## ✅ COMPLETED WORK

**Phase 0 (Bug Fixes) - COMPLETED:**
- ✅ Non-destructive patch-based inpainting workflow (Tasks 1-9)
- ✅ Colorspace detection and optimization (Tasks 10-11)
- ✅ JPEG compression for export (Tasks 12-14)
- ✅ Canvas rendering fix (Task 15)

**Current Status:**
- Backend has full patch-based inpainting with `inpaint_patch()` method
- Frontend has patch-based rendering with `InpaintedPatch` state management
- PDF processor has colorspace detection and JPEG compression
- Patch serving endpoint exists at `/api/patches/{document_id}/{page_number}/{filename}`
- Export API uses compression by default (compress=True)

**Remaining Work:**
- Add optional compression parameter to export API for user choice
- Create export options modal in frontend
- Add production deployment configurations (Docker, Azure, Vercel)
- Implement monitoring and observability features
- Add production optimizations (health checks, metrics, etc.)

## Phase 0: Critical Bug Fixes (COMPLETED)

### Bug Fix 1: Non-Destructive Inpainting Workflow (COMPLETED)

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

### Bug Fix 2: Optimized PDF Processing (COMPLETED)

- [x] 10. Implement Colorspace Detection





  - Add `detect_colorspace()` method to `backend/app/services/pdf_processor.py`
  - Analyze page pixmap at low resolution (72 DPI)
  - Check if page is grayscale by comparing R==G==B channels
  - Return 'gray' for B&W/grayscale, 'rgb' for color
  - Add logging for detected colorspace per page
  - _Requirements: 3.2_




- [x] 11. Update PDF to Image Conversion


  - Modify `convert_pdf_to_images()` in `backend/app/services/pdf_processor.py`
  - Call `detect_colorspace()` for each page before conversion
  - Use detected colorspace in `page.get_pixmap(colorspace=...)` call
  - Log size reduction achieved (compare to RGBA size)
  - Maintain 300 DPI resolution



  - _Requirements: 3.1, 3.2_

- [x] 12. Implement JPEG Compression for Export


  - Modify `compile_images_to_pdf()` in `backend/app/services/pdf_processor.py`
  - Add `compress: bool = True` parameter to method signature (BREAKING CHANGE)
  - Find and update all callers of this method (check backend/app/api/export.py)
  - Open each image with PIL and detect mode
  - Convert RGBA to RGB with white background
  - Convert LA to L (grayscale)
  - Compress to JPEG at 85% quality using io.BytesIO buffer

  - Insert compressed JPEG stream into PyMuPDF page using `page.insert_image(rect, stream=jpeg_data)`
  - _Requirements: 3.3, 3.4_
-

- [x] 13. Add Compression Statistics Logging



  - Track original image sizes in `compile_images_to_pdf()`
  - Track compressed JPEG sizes

  - Calculate and log compression ratio
  - Log total size reduction for entire PDF
  - Add metrics for monitoring file size trends
  - _Requirements: 3.7_
-

- [x] 14. Test File Size Optimization





  - Test with 20KB scanned B&W PDF
  - Verify export is under 10MB (requirement: within 10x original)
  - Test with color PDFs and mixed content
  - Measure compression ratios for different document types
  - Verify text readability after compression
  - _Requirements: 3.5, 3.6_

## Phase 1: Compressed Export Feature

- [x] 16. Add Optional Compression Parameter to Export API











  - Modify `backend/app/models/export_request.py` to add `compress: bool = True` field
  - Update `backend/app/api/export.py` to use `request.compress` instead of hardcoded `compress=True`
  - Ensure backward compatibility (default to True if not specified)
  - Add Content-Length header to response for file size tracking
  - _Requirements: 4.2, 4.3, 4.4_
  - NOTE: Compression logic already exists in `pdf_processor.compile_images_to_pdf()`
-

- [x] 17. Create Export Options Modal Component




  - Create `frontend/src/components/ExportOptionsModal.tsx` with two export options
  - Design modal UI with "Download Normal" and "Download Compressed" buttons
  - Add option descriptions (Normal: "Original quality, larger file size" / Compressed: "Reduced file size (~40-60% smaller), good quality")
  - Implement modal open/close state management with props: `isOpen`, `onClose`, `onExportNormal`, `onExportCompressed`, `isExporting`
  - Add loading state during export operations
  - Style with CSS to match existing UI
  - _Requirements: 4.1_

- [x] 18. Integrate Export Modal into Frontend





  - Modify `frontend/src/App.tsx` to add export modal state: `showExportModal`, `setShowExportModal`
  - Replace direct export call with modal trigger: `handleExportClick` opens modal
  - Create `handleExport(compressed: boolean)` function that accepts compression flag
  - Update export API call to include `compress` parameter in request body
  - Extract file size from response headers and display to user
  - Add success toast with file size and compression information
  - Update download filename to include "_compressed" suffix for compressed exports
  - _Requirements: 4.1, 4.2, 4.6_


- [x] 19. Add Export Feature Tests





  - Test export API with compression enabled/disabled
  - Test file size reduction meets 40% minimum requirement
  - Test visual quality of compressed PDFs
  - Verify modal UI displays correctly
  - _Requirements: 4.4, 4.5_

## Phase 2: Backend Production Optimization

- [x] 20. Create Multi-Stage Dockerfile





  - Create optimized `backend/Dockerfile` with builder and runtime stages
  - Stage 1 (builder): Install build dependencies (gcc, g++) and Python packages
  - Stage 2 (runtime): Copy only Python packages and app code, minimal dependencies
  - Configure non-root user `appuser` for security
  - Add HEALTHCHECK command that calls `/health` endpoint
  - Set environment variables: PYTHONUNBUFFERED=1, PYTHONDONTWRITEBYTECODE=1
  - Expose port 8000
  - CMD: Run with Gunicorn (3 workers, uvicorn worker class, 120s timeout, preload enabled)
  - _Requirements: 5.1, 5.8, 7.1_

- [x] 21. Enhance Health Check Endpoints
  - Enhance existing `/health` endpoint in `backend/app/main.py` to return timestamp
  - Create new `/ready` endpoint with comprehensive readiness checks:
    - Check if inpainting model is loaded (`inpainting_service.model_loaded`)
    - Check memory usage with psutil (warn if >90%)
    - Check disk usage with psutil (warn if >90%)
    - Return 200 if ready, 503 if not ready
  - Add psutil to `backend/requirements.txt`
  - _Requirements: 5.6_


- [x] 22. Implement Structured Logging




  - Create `backend/app/utils/logging_config.py` with JSONFormatter class
  - Format logs as JSON with fields: timestamp, level, logger, message, module, function, line
  - Add exception field if exc_info is present
  - Add request_id field if available in record
  - Configure log sampling for production (10% sampling via SamplingFilter class)
  - Implement log level configuration via LOG_LEVEL environment variable
  - Update `backend/app/main.py` to use new logging configuration
  - _Requirements: 5.5, 8.4_

- [x] 23. Add Request Tracing Middleware



  - Create `backend/app/middleware/tracing.py` with request_tracing_middleware function
  - Generate unique request ID using uuid.uuid4() for each request
  - Store request_id in request.state
  - Log request start with request_id, method, path, client_ip
  - Log request completion with request_id, method, path, status_code, duration_ms
  - Add X-Request-ID header to response
  - Log errors with request context
  - Register middleware in `backend/app/main.py` using `app.middleware("http")`
  - _Requirements: 5.5, 8.1_



- [x] 24. Implement Prometheus Metrics



  - Add `prometheus-client` to `backend/requirements.txt`
  - Create `backend/app/api/metrics.py` with metrics endpoint
  - Define metrics: request_count (Counter), request_duration (Histogram), inpainting_duration (Histogram with buckets [0.5, 1, 2, 5, 10, 30, 60]), active_requests (Gauge), model_memory_usage (Gauge)
  - Create `/metrics` GET endpoint that returns `generate_latest()` with media_type="text/plain"
  - Register metrics router in `backend/app/main.py`
  - _Requirements: 8.5_






- [x] 25. Add Backend Integration Tests



  - Write tests for /health and /ready endpoints
  - Test readiness endpoint returns 503 when model not loaded
  - Test metrics endpoint returns Prometheus format
  - Verify request tracing adds X-Request-ID header
  - _Requirements: 5.2, 5.6_

## Phase 3: Azure Container Apps Configuration

- [x] 26. Create Azure Container Apps Configuration





  - Create `azure-container-app.yaml` with complete configuration
  - Configure ingress: external=true, targetPort=8000, CORS for Vercel frontend
  - Set resource limits: cpu=2.0, memory=4Gi
  - Configure probes:
    - Liveness: /health, initialDelay=30s, period=30s, timeout=10s, failure=3
    - Readiness: /ready, initialDelay=40s, period=10s, timeout=10s, failure=3
    - Startup: /health, initialDelay=0s, period=5s, timeout=3s, failure=12
  - Set up scaling rules: minReplicas=1, maxReplicas=10, HTTP (10 concurrent), CPU (70%), Memory (80%)
  - Configure environment variables: ENVIRONMENT=production, LOG_LEVEL=INFO, MAX_WORKERS=3
  - _Requirements: 5.1, 5.2, 5.6, 7.2, 7.5_



- [x] 27. Create Deployment Documentation
  - Create `docs/DEPLOYMENT.md` with Azure deployment instructions
  - Document Azure CLI commands for:
    - Creating resource group
    - Creating Container Apps environment
    - Building and pushing Docker image to ACR
    - Creating/updating container app
  - Document required environment variables
  - Add rollback procedure using `az containerapp revision` commands
  - Document cost estimates and optimization strategies
  - _Requirements: 7.1, 7.2, 7.4_

## Phase 4: Frontend Production Optimization

- [x] 28. Implement Mobile Responsiveness and UI Improvements

  **COMPLETED (ITERATION 2)** - Comprehensive mobile-first responsive design with Playwright testing:
  
  **Mobile Toolbar (Bottom Sheet Pattern)**:
  - Collapsible toolbar with floating toggle button (60px FAB, positioned bottom-right 1.5rem)
  - Toolbar slides up from bottom with cubic-bezier animation (0.3s)
  - Fixed positioning with max-height 65vh, rounded top corners (20px)
  - Prominent drag handle (48px × 5px) at top for visual affordance
  - Touch-optimized controls (52-56px minimum touch targets)
  - Larger font sizes and spacing (14-16px buttons, 800 font-weight)
  - Enhanced shadows for depth (0 -6px 20px rgba)
  
  **Page Thumbnails (Horizontal Scroll)**:
  - Horizontal scrolling thumbnail strip at top (100px height)
  - Larger 70x70px thumbnails for better visibility
  - Active page indicator with 3px border, scale(1.05), and enhanced shadow
  - Scroll-snap-type: x proximity for smooth navigation
  - 1rem gap between thumbnails for comfortable tapping
  - Page number shown below active thumbnail
  - Smooth scrolling with -webkit-overflow-scrolling: touch
  
  **Canvas Editor**:
  - Full-screen canvas with proper touch event handling
  - Padding-bottom (100px) to prevent FAB overlap
  - Responsive layout switching (column on mobile, row on desktop)
  - Touch-friendly zoom and pan controls
  - Proper flex layout with min-height: 0 for overflow handling
  
  **Responsive Breakpoints**:
  - Mobile: < 768px (vertical stack, collapsible toolbar)
  - Tablet: 768px - 1023px (sidebar layout, 200-280px sidebars)
  - Desktop: ≥ 1024px (full sidebar layout, 256-320px sidebars)
  
  **Touch Optimizations**:
  - All interactive elements ≥ 52px touch targets (WCAG AAA)
  - Removed hover effects on touch devices (@media (hover: none))
  - Larger slider thumbs (26px) for easier manipulation
  - Increased button padding (1rem) and font sizes (16px)
  - Border-radius: 0.5rem for modern, friendly appearance
  
  **Accessibility**:
  - ARIA labels on toolbar toggle (aria-label, aria-expanded)
  - Keyboard navigation support maintained
  - Focus-visible styles for keyboard users
  - Screen reader friendly structure
  - Safe area insets for notched devices
  
  **Performance**:
  - CSS transitions with cubic-bezier easing
  - Hardware-accelerated transforms (translateY)
  - Reduced motion support (@media (prefers-reduced-motion))
  - Optimized scrolling with scroll-snap
  
  **Testing with Playwright**:
  - Tested on Samsung Galaxy S20 Ultra dimensions (412x915)
  - Verified thumbnail visibility and navigation
  - Confirmed toolbar open/close functionality
  - Validated touch target sizes
  - Checked page switching behavior
  
  **Known Issues**:
  - Excessive re-renders in CanvasEditor (needs optimization)
  - Consider implementing React.memo for performance
  
  **Files Modified**:
  - `frontend/src/components/Toolbar.tsx` - Added collapsible state and toggle button
  - `frontend/src/components/Toolbar.css` - Enhanced mobile-first responsive styles
  - `frontend/src/components/PageThumbnails.css` - Improved horizontal scroll layout
  - `frontend/src/components/CanvasEditor.css` - Mobile canvas adjustments
  - `frontend/src/App.css` - Responsive layout orchestration
  
  _Requirements: 6.1, 6.2_

- [x] 29. Implement Code Splitting and Lazy Loading





  - Modify `frontend/src/App.tsx` to use React.lazy() for heavy components
  - Lazy load CanvasEditor: `const CanvasEditor = lazy(() => import(/* webpackChunkName: "canvas-editor", webpackPrefetch: true */ './components/CanvasEditor'))`
  - Lazy load DocumentUpload and ExportOptionsModal similarly
  - Wrap lazy components in Suspense with LoadingSpinner fallback
  - _Requirements: 6.2, 6.4_

-

- [x] 30. Optimize Vite Configuration



  - Install packages: `npm install -D vite-plugin-pwa rollup-plugin-visualizer vite-plugin-compression`
  - Update `frontend/vite.config.ts`:
    - Add VitePWA plugin with service worker and manifest configuration
    - Add compression plugins for Gzip and Brotli
    - Add visualizer plugin (only when ANALYZE=true)
    - Configure build.rollupOptions.output.manualChunks for vendor splitting (react-vendor, konva-vendor, pdf-vendor, axios-vendor)
    - Enable Terser minification with drop_console=true
    - Set build.chunkSizeWarningLimit=1000
  - Update `frontend/package.json` to add `"build:analyze": "ANALYZE=true vite build"` script
  - _Requirements: 6.4, 6.5, 6.6_

- [x] 31. Implement Retry Logic with Exponential Backoff


  - Create `frontend/src/utils/retry.ts` with retryWithBackoff function
  - Configure retry for status codes: 408, 429, 500, 502, 503, 504
  - Implement exponential backoff: initialDelay=1000ms, maxDelay=10000ms, backoffMultiplier=2
  - Update `frontend/src/utils/api.ts` to add retry interceptor to axios instance
  - Track retry count in config.__retryCount, max 2 retries
  - _Requirements: 6.7_


- [x] 32. Add Error Boundary Component




  - Create `frontend/src/components/ErrorBoundary.tsx` class component
  - Implement getDerivedStateFromError and componentDidCatch
  - Log errors to console and send to `/api/log-error` endpoint (if not localhost)
  - Display user-friendly error UI with "Refresh Page" button
  - Wrap App component with ErrorBoundary in `frontend/src/main.tsx`
  - _Requirements: 8.3_

-

- [x] 33. Implement Web Vitals Tracking



  - Install package: `npm install web-vitals`
  - Create `frontend/src/utils/webVitals.ts` with reportWebVitals function
  - Import and call onCLS, onFID, onFCP, onLCP, onTTFB from 'web-vitals'
  - Send metrics to `/api/analytics` using navigator.sendBeacon or fetch with keepalive
  - Call reportWebVitals() in `frontend/src/main.tsx` only in production (import.meta.env.PROD)
  - _Requirements: 6.1_
- [x] 34. Create Vercel Configuration




- [ ] 34. Create Vercel Configuration

  - Create `vercel.json` with:
    - Build configuration: use @vercel/static-build, distDir="dist"
    - Routes: proxy /api/* to Azure backend, /* to /index.html
    - Security headers: X-Content-Type-Options, X-Frame-Options, X-XSS-Protection, Referrer-Policy, Permissions-Policy
    - Cache headers: /assets/* and *.js/*.css (1 year immutable), /index.html (no-cache)
    - Environment variables: VITE_API_URL
  - _Requirements: 7.3, 7.5, 7.6_





- [x] 35. Add Frontend Performance Tests








  - Run Lighthouse audit and ensure score >90
  - Test bundle size is under 500KB initial load
  - Verify lazy loading works correctly
  - Test service worker caching behavior
  - Test mobile responsiveness on various devices
  - _Requirements: 6.1, 6.4_

## Phase 5: Monitoring and Observability

- [x] 36. Set Up Azure Monitor Integration (Optional)





  - Add packages to `backend/requirements.txt`: `opencensus-ext-azure`, `opencensus-ext-requests`, `opencensus-ext-logging`
  - Create `backend/app/utils/monitoring.py` with setup_monitoring function
  - Configure OpenCensus trace exporter with APPINSIGHTS_INSTRUMENTATION_KEY
  - Add custom metrics: inpainting_duration_measure, export_size_measure
  - Create views with distribution aggregations
  - Initialize monitoring in `backend/app/main.py` lifespan startup
  - _Requirements: 8.5_

- [x] 37. Add Request Timeout Configuration





  - Add `gunicorn` to `backend/requirements.txt` (if not already present)
  - Create `backend/gunicorn.conf.py` with configuration:
    - workers = 3
    - worker_class = "uvicorn.workers.UvicornWorker"
    - timeout = 120
    - graceful_timeout = 30
    - keepalive = 5
    - max_requests = 1000
    - max_requests_jitter = 100
  - Update Dockerfile CMD to use gunicorn with config file
  - _Requirements: 5.7_

- [x] 38. Configure Monitoring Dashboards (Optional)







  - Document how to create Azure Monitor dashboard for backend metrics
  - Document alert rules for high error rates (>1%) and slow responses (>5s P95)
  - Document Vercel Analytics setup for frontend monitoring
  - Create monitoring setup guide in docs/MONITORING.md
  - _Requirements: 8.5, 8.6_

## Phase 6: Documentation and Deployment




- [ ] 39. Update README with Deployment Instructions

  - Update `README.md` with deployment sections:
    - Backend deployment to Azure Container Apps (reference docs/DEPLOYMENT.md)
    - Frontend deployment to Vercel
    - Environment variables for both environments
    - Local development setup
  - Add architecture diagram (can be Mermaid diagram in markdown)
  - Add troubleshooting section for common issues




  - _Requirements: 7.4_


- [ ] 40. Create Pre-Deployment Checklist
  - Create `docs/PRE_DEPLOYMENT_CHECKLIST.md` with sections:
    - Security: secrets in env vars, CORS configured, HTTPS enforced, input validation
    - Performance: Docker multi-stage build, health checks, caching headers
    - Monitoring: structured logging, metrics endpoint, error tracking
    - Testing: unit tests passing, integration tests passing, load testing completed
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_

- [ ]* 41. Perform Final Testing
  - Run end-to-end tests for upload, inpaint, export workflows
  - Test health check endpoints (/health, /ready)
  - Test metrics endpoint (/metrics)
  - Verify CORS configuration works with frontend
  - Test export with both compression options
  - Test mobile responsiveness on real devices
  - _Requirements: 5.2, 5.6, 8.5_

## Implementation Notes

- Tasks marked with `*` are optional and focus on testing/validation
- Each task should be completed and tested before moving to the next
- All code changes should include appropriate error handling and logging
- Environment-specific configuration should use environment variables
- Security best practices should be followed throughout implementation

## Current Codebase Status

**Backend (Completed Features)**:
- ✅ Patch-based inpainting with `InpaintingService.inpaint_patch()`
- ✅ Colorspace detection in `PDFProcessor.detect_colorspace()`
- ✅ JPEG compression in `PDFProcessor.compile_images_to_pdf(compress=True)`
- ✅ Patch serving endpoint at `/api/patches/{document_id}/{page_number}/{filename}`
- ✅ Basic health check at `/health`
- ✅ Session management with periodic cleanup
- ✅ Comprehensive logging throughout

**Frontend (Completed Features)**:
- ✅ Patch-based rendering with `InpaintedPatch` state
- ✅ Layered canvas rendering (base image + patches + text)
- ✅ Export with flattened image generation
- ✅ Error handling and loading states

**Missing Infrastructure**:
- ❌ Dockerfile for backend
- ❌ Azure Container Apps configuration
- ❌ Vercel configuration
- ❌ Enhanced health check endpoints (/ready)
- ❌ Prometheus metrics endpoint
- ❌ Request tracing middleware
- ❌ Export options modal in frontend
- ❌ Optional compression parameter in export API
- ❌ Production-optimized Vite configuration
- ❌ Code splitting and lazy loading
- ❌ Web vitals tracking
- ❌ Error boundary component
