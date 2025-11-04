# Implementation Plan: ScanScribe Production Readiness

This implementation plan breaks down the production readiness work into discrete, actionable coding tasks. Each task builds incrementally on previous work and references specific requirements from the requirements document.

## Phase 1: Critical Bug Fixes

- [x] 1. Fix PDF Canvas Rendering Issue







  - Modify `frontend/src/components/CanvasEditor.tsx` to add explicit layer redraw after image load
  - Add cache-busting timestamp to image URLs to prevent stale cache issues
  - Implement comprehensive error logging for image load failures with URL and error details
  - Add error toast notification when image fails to load
  - Test with various PDF sizes and formats to ensure consistent rendering
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

## Phase 2: Compressed Export Feature

- [ ] 2. Implement Backend Compression Service
  - Create `backend/app/utils/compression.py` with image compression function using PIL/Pillow
  - Implement JPEG compression at 85% quality with RGB conversion for RGBA images
  - Add dimension reduction logic to limit maximum dimension to 2048px
  - Implement compression ratio logging and statistics tracking
  - _Requirements: 2.3, 2.4, 2.5_

- [ ] 3. Update Export API Endpoint
  - Modify `backend/app/api/export.py` to accept `compress` boolean parameter
  - Integrate compression service into export workflow
  - Add Content-Length header to response for file size tracking
  - Implement error handling for compression failures with fallback to original
  - Log compression statistics (original size, compressed size, ratio)
  - _Requirements: 2.2, 2.3, 2.4_

- [ ] 4. Create Export Options Modal Component
  - Create `frontend/src/components/ExportOptionsModal.tsx` with two export options
  - Design modal UI with "Download Normal" and "Download Compressed" buttons
  - Add option descriptions and file size estimates
  - Implement modal open/close state management
  - Add loading state during export operations
  - _Requirements: 2.1_

- [ ] 5. Integrate Export Modal into Frontend
  - Modify `frontend/src/App.tsx` to add export modal state management
  - Update export handler to pass compression flag to API
  - Extract file size from response headers and display to user
  - Add success toast with file size and compression information
  - Update download filename to include "_compressed" suffix for compressed exports
  - _Requirements: 2.1, 2.2, 2.6_

- [ ]* 5.1 Add Export Feature Tests
  - Write unit tests for compression utility function
  - Write integration tests for export API with compression enabled/disabled
  - Test file size reduction meets 40% minimum requirement
  - Test visual quality of compressed PDFs
  - _Requirements: 2.4, 2.5_

## Phase 3: Backend Production Optimization

- [ ] 6. Create Multi-Stage Dockerfile
  - Create optimized `backend/Dockerfile` with builder and runtime stages
  - Configure non-root user for security
  - Implement minimal runtime dependencies
  - Add health check command
  - Configure Gunicorn with optimal worker settings (3 workers, preload enabled)
  - _Requirements: 3.1, 3.8, 5.1_

- [ ] 7. Implement Health Check Endpoints
  - Enhance existing `/health` endpoint in `backend/app/main.py` to include more details
  - Create new `/ready` endpoint with model loading verification
  - Add memory and disk usage checks to readiness probe using psutil
  - Return appropriate HTTP status codes (200 for healthy, 503 for not ready)
  - _Requirements: 3.6_

- [ ] 8. Add Concurrent Request Handling
  - Modify `backend/app/services/inpainting_service.py` to use ThreadPoolExecutor
  - Implement asyncio Semaphore for concurrency control (max 3 concurrent)
  - Add async wrapper for synchronous inpainting operations
  - Implement model loading in thread pool to avoid blocking startup
  - _Requirements: 3.2_

- [ ] 9. Implement Structured Logging
  - Create `backend/app/utils/logging_config.py` with JSON formatter
  - Configure log sampling for production (10% sampling rate)
  - Add request ID to all log entries
  - Implement log level configuration via environment variable
  - _Requirements: 3.5, 6.4_

- [ ] 10. Add Request Tracing Middleware
  - Create `backend/app/middleware/tracing.py` for request tracing
  - Generate unique request ID for each request
  - Log request start, completion, and duration
  - Add request ID to response headers (X-Request-ID)
  - Implement error logging with request context
  - Register middleware in `backend/app/main.py`
  - _Requirements: 3.5, 6.1_

- [ ] 11. Implement Prometheus Metrics
  - Add `prometheus-client` to `backend/requirements.txt`
  - Create `backend/app/api/metrics.py` with Prometheus metrics endpoint
  - Add request count counter with method, endpoint, and status labels
  - Add request duration histogram
  - Add inpainting duration histogram with appropriate buckets
  - Add active requests gauge and model memory usage gauge
  - Register metrics router in `backend/app/main.py`
  - _Requirements: 6.5_

- [ ] 12. Add Circuit Breaker Pattern
  - Create `backend/app/utils/circuit_breaker.py` with CircuitBreaker class
  - Implement three states: CLOSED, OPEN, HALF_OPEN
  - Configure failure threshold (5 failures) and timeout (60 seconds)
  - Integrate circuit breaker with `backend/app/services/inpainting_service.py`
  - _Requirements: 3.7_

- [ ]* 12.1 Add Backend Integration Tests
  - Write tests for health check endpoints
  - Write tests for concurrent request handling
  - Write load tests for 3+ concurrent inpainting requests
  - Test circuit breaker behavior under failure conditions
  - _Requirements: 3.2, 3.6_

## Phase 4: Azure Container Apps Configuration

- [ ] 13. Create Azure Container Apps Configuration
  - Create `azure-container-app.yaml` with complete configuration
  - Configure ingress with CORS policy for Vercel frontend
  - Set resource limits (2 CPU, 4GB RAM)
  - Configure liveness, readiness, and startup probes
  - Set up multi-metric scaling rules (HTTP, CPU, memory)
  - Configure environment variables for production
  - _Requirements: 3.1, 3.2, 3.6, 5.2, 5.5_

- [ ] 14. Create Deployment Scripts
  - Create `scripts/deploy-backend.sh` for Azure deployment
  - Add commands for building and pushing Docker image to ACR
  - Add commands for creating/updating container app
  - Document required Azure CLI commands
  - Add rollback procedure documentation
  - _Requirements: 5.1, 5.2_

## Phase 5: Frontend Production Optimization

- [ ] 15. Implement Code Splitting and Lazy Loading
  - Modify `frontend/src/App.tsx` to lazy load CanvasEditor component
  - Lazy load DocumentUpload and ExportOptionsModal components
  - Add webpack chunk names and prefetch hints
  - Wrap lazy components in Suspense with loading fallback
  - _Requirements: 4.2, 4.4_

- [ ] 16. Optimize Vite Configuration
  - Update `frontend/vite.config.ts` with production optimizations
  - Install required packages: `vite-plugin-pwa`, `rollup-plugin-visualizer`, `vite-plugin-compression`
  - Configure manual chunks for vendor libraries (React, Konva, Axios)
  - Enable Terser minification with console removal
  - Add Brotli and Gzip compression plugins
  - Configure PWA plugin with service worker and caching strategies
  - Add bundle analyzer plugin for build analysis
  - Update `frontend/package.json` scripts to include build:analyze
  - _Requirements: 4.4, 4.5, 4.6_

- [ ] 17. Implement Retry Logic with Exponential Backoff
  - Create `frontend/src/utils/retry.ts` with retry utility function
  - Configure retry for 408, 429, 500, 502, 503, 504 status codes
  - Implement exponential backoff (1s, 2s, 4s delays)
  - Add retry interceptor to existing Axios instance in `frontend/src/utils/api.ts`
  - _Requirements: 4.7_

- [ ] 18. Add Error Boundary Component
  - Create `frontend/src/components/ErrorBoundary.tsx`
  - Implement error catching and logging
  - Add error reporting to backend monitoring endpoint
  - Display user-friendly error message with refresh option
  - Wrap App component with ErrorBoundary
  - _Requirements: 6.3_

- [ ] 19. Implement Web Vitals Tracking
  - Install `web-vitals` package: `npm install web-vitals`
  - Create `frontend/src/utils/webVitals.ts` for performance monitoring
  - Track CLS, FID, FCP, LCP, and TTFB metrics
  - Send metrics to analytics endpoint using sendBeacon
  - Integrate Web Vitals reporting in `frontend/src/main.tsx` for production
  - _Requirements: 4.1_

- [ ] 20. Create Vercel Configuration
  - Create `vercel.json` with build and routing configuration
  - Configure security headers (CSP, X-Frame-Options, etc.)
  - Set up cache headers for static assets (1 year) and HTML (no-cache)
  - Configure API proxy to Azure Container Apps backend
  - Add environment variable configuration
  - _Requirements: 5.3, 5.5, 5.6_

- [ ]* 20.1 Add Frontend Performance Tests
  - Run Lighthouse audit and ensure score >90
  - Test bundle size is under 500KB initial load
  - Verify lazy loading works correctly
  - Test service worker caching behavior
  - _Requirements: 4.1, 4.4_

## Phase 6: Monitoring and Observability

- [ ] 21. Set Up Azure Monitor Integration
  - Add Azure monitoring packages to `backend/requirements.txt`: `opencensus-ext-azure`, `opencensus-ext-requests`, `opencensus-ext-logging`
  - Create `backend/app/utils/monitoring.py` with Application Insights setup
  - Configure OpenCensus trace exporter for Azure
  - Add custom metrics for inpainting duration and export file size
  - Create metric views with distribution aggregations
  - Initialize monitoring in `backend/app/main.py` startup
  - _Requirements: 6.5_

- [ ] 22. Add Request Timeout Configuration
  - Add `gunicorn` to `backend/requirements.txt`
  - Create `backend/gunicorn.conf.py` with worker timeout (120s) and graceful timeout (30s)
  - Update `backend/start.py` to use Gunicorn in production mode
  - Implement request timeout middleware for inpainting operations
  - Add timeout error handling with appropriate HTTP status codes
  - _Requirements: 3.7_

- [ ]* 22.1 Configure Monitoring Dashboards
  - Create Azure Monitor dashboard for backend metrics
  - Set up alert rules for high error rates and slow responses
  - Configure Vercel Analytics for frontend monitoring
  - Document monitoring setup and alert thresholds
  - _Requirements: 6.5, 6.6_

## Phase 7: Documentation and Deployment

- [ ] 23. Create Deployment Documentation
  - Update README.md with deployment instructions for Azure and Vercel
  - Document all required environment variables
  - Create architecture diagram showing frontend, backend, and Azure services
  - Document rollback procedures
  - Create troubleshooting guide for common issues
  - _Requirements: 5.4_

- [ ] 24. Create Pre-Deployment Checklist
  - Document security checklist (secrets, CORS, rate limiting, HTTPS)
  - Document performance checklist (Docker build, health checks, caching)
  - Document monitoring checklist (logging, metrics, alerts)
  - Document testing checklist (unit tests, integration tests, load tests)
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_

- [ ]* 24.1 Perform Final Testing
  - Run full end-to-end test suite
  - Perform load testing with 50+ concurrent users
  - Verify all health checks and monitoring endpoints
  - Test rollback procedures
  - Verify cost estimates align with actual usage
  - _Requirements: 3.2, 3.6, 6.5_

## Phase 8: Cost Optimization

- [ ] 25. Implement Cost Optimization Features
  - Add log sampling configuration for production (10% sampling)
  - Configure scale-to-zero for non-production environments
  - Implement automatic cleanup of temporary files
  - Add Azure Blob Storage integration for temporary file storage
  - Document cost optimization strategies and estimated monthly costs
  - _Requirements: 3.4, 3.8_

## Notes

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
