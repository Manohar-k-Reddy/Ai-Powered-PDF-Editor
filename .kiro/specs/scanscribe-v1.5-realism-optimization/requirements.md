# Requirements Document

## Introduction

ScanScribe V1.5 focuses on production readiness with four core objectives: **Storage Migration** (Azure Blob Storage with lifecycle management), **Cost Optimization** (scale-to-zero, log sampling, GHCR), **Security & Performance** (optimized rate limiting, proper CORS, direct uploads), and **Testing** (comprehensive end-to-end tests). This version ensures the application is secure, scalable, and cost-effective for production deployment.

**Production URLs:**
- Frontend: https://scanscribe.vercel.app / https://scanscribe.app
- Backend: https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io

**Azure Blob Storage Configuration:**
- Storage Account: `scanscribestorage`
- Container: `sessions`
- Blob Path Format: `sessions/{session_id}/{filename}`
- Connection String: Set via `AZURE_STORAGE_CONNECTION_STRING` environment variable

## Glossary

- **Azure Blob Storage**: Cloud object storage service for storing session files and uploaded documents
- **Blob Container**: Logical grouping of blobs in Azure Storage (visible in screenshot: blogs, exports, pages, pathes, sessions)
- **Lifecycle Management**: Automated policy that deletes old blobs after specified time period
- **Scale-to-Zero**: Azure Container Apps feature that reduces running instances to zero during inactivity
- **Cold Start**: Initialization time required when a scaled-down backend container restarts
- **Wake-up Ping**: Preemptive health check request sent to start backend initialization before user needs it
- **Log Sampling**: Recording only a percentage of log entries to reduce monitoring costs
- **GHCR**: GitHub Container Registry, free container image registry included with GitHub accounts
- **Rate Limiting**: Restricting the number of API requests a client can make within a time window
- **CORS**: Security mechanism that controls which domains can access the API
- **Direct Upload**: File upload that bypasses Vercel's 1MB body limit by sending directly to backend
- **MIME Type Validation**: Checking file content headers to ensure uploaded files match their claimed type

## Requirements

### Requirement 1: Azure Blob Storage Integration

**User Story:** As a system administrator, I want session files stored in Azure Blob Storage with automatic cleanup, so that storage costs remain minimal and old files don't accumulate.

#### Acceptance Criteria

1. WHEN a user uploads a document, THE Backend SHALL store all session files in Azure Blob Storage container named `sessions`
2. WHEN storing files, THE Backend SHALL use the blob path format `sessions/{session_id}/{filename}`
3. WHEN a session is created, THE Backend SHALL use the connection string from environment variable `AZURE_STORAGE_CONNECTION_STRING`
4. WHEN a blob is created, THE Backend SHALL set metadata including upload timestamp and original filename
5. WHEN a lifecycle management policy is configured, THE Backend SHALL automatically delete blobs older than 48 hours from the `sessions/` prefix

### Requirement 2: Optimized Rate Limiting

**User Story:** As a system administrator, I want intelligent rate limiting that protects the API while allowing legitimate usage, so that the service remains available and secure.

#### Acceptance Criteria

1. WHEN a client makes more than 500 requests to any endpoint within a 60-minute window, THE Backend SHALL return HTTP 429 (Too Many Requests)
2. WHEN counting requests for rate limiting, THE Backend SHALL exclude health check endpoints (`/health`, `/ready`)
3. WHEN counting requests for rate limiting, THE Backend SHALL exclude metrics endpoints (`/metrics`)
4. WHEN counting requests for rate limiting, THE Backend SHALL exclude static asset requests and OPTIONS preflight requests
5. WHEN a rate limit is exceeded, THE Backend SHALL log the client IP and request count
6. WHEN the rate limit window expires, THE Backend SHALL reset the request count for that client

### Requirement 7: Scale-to-Zero Cost Optimization

**User Story:** As a product owner, I want the backend to automatically scale to zero during inactivity and intelligently wake up before users need it, so that I can eliminate hosting costs during idle periods while maintaining responsive user experience.

#### Acceptance Criteria

1. WHEN the backend has no active requests for 10 minutes, THE Backend Infrastructure SHALL scale down to zero running instances
2. WHEN the application first loads in a user's browser, THE Frontend SHALL immediately send a GET request to the `/health` endpoint without waiting for response
3. WHEN the wake-up ping is sent, THE Frontend SHALL NOT display loading indicators or block user interaction
4. WHILE the application tab is visible in the browser, THE Frontend SHALL send a GET request to the `/health` endpoint every 7 minutes
5. WHEN the browser tab becomes hidden, THE Frontend SHALL pause the keep-alive ping interval
6. WHEN the browser tab becomes visible again, THE Frontend SHALL resume the keep-alive ping interval
7. THE Backend Infrastructure SHALL be configured with minReplicas set to 0 in Azure Container Apps

### Requirement 8: Log Sampling for Cost Reduction

**User Story:** As a product owner, I want application logs to be sampled at 10% in production, so that monitoring costs stay within Azure Monitor free tier while still capturing sufficient data for debugging.

#### Acceptance Criteria

1. WHEN the backend runs in production environment, THE Backend Infrastructure SHALL enable 10% log sampling for OpenCensus telemetry
2. WHEN a log event is generated in production, THE Backend Infrastructure SHALL record the event with 10% probability
3. WHEN the backend runs in development environment, THE Backend Infrastructure SHALL record 100% of log events
4. THE Backend Infrastructure SHALL maintain monthly log ingestion below 5GB through sampling
5. THE Backend Infrastructure SHALL preserve all error-level and critical-level logs regardless of sampling rate

### Requirement 9: GitHub Container Registry Migration

**User Story:** As a product owner, I want to use GitHub Container Registry instead of Azure Container Registry, so that I can eliminate the $5/month ACR cost while maintaining automated deployments.

#### Acceptance Criteria

1. WHEN the CI/CD pipeline builds a Docker image, THE Deployment System SHALL authenticate to `ghcr.io` using GitHub credentials
2. WHEN the Docker image is built, THE Deployment System SHALL tag it as `ghcr.io/{github_username}/scanscribe-backend:latest`
3. WHEN the Docker image is pushed, THE Deployment System SHALL push it to GitHub Container Registry
4. WHEN Azure Container Apps deploys the backend, THE Deployment System SHALL pull the image from `ghcr.io` using a GitHub Personal Access Token with `read:packages` scope
5. THE Deployment System SHALL NOT use Azure Container Registry for any image storage or retrieval operations

### Requirement 3: Direct File Upload (Bypass Vercel Limit)

**User Story:** As a user, I want to upload large PDF files (up to 100MB) without errors, so that I can edit multi-page documents without file size restrictions.

#### Acceptance Criteria

1. WHEN a user selects a file for upload, THE Frontend SHALL send the file directly to the backend API endpoint
2. WHEN uploading a file, THE Frontend SHALL NOT proxy the request through Vercel's serverless functions
3. WHEN a PDF file is uploaded, THE Backend SHALL accept files up to 100MB in size
4. WHEN an image file (JPG/PNG) is uploaded, THE Backend SHALL accept files up to 10MB in size
5. WHEN a file exceeds the size limit, THE Backend SHALL return HTTP 413 with a clear error message

### Requirement 4: Production CORS Configuration

**User Story:** As a security administrator, I want strict CORS policies that only allow production domains, so that unauthorized websites cannot access the API.

#### Acceptance Criteria

1. WHEN the backend runs in production environment, THE Backend SHALL only allow CORS requests from `https://scanscribe.vercel.app` and `https://scanscribe.app`
2. WHEN the backend runs in development environment, THE Backend SHALL only allow CORS requests from `http://localhost:5173` and `http://localhost:3000`
3. WHEN a request comes from an unauthorized origin, THE Backend SHALL return HTTP 403 (Forbidden)
4. WHEN CORS is configured, THE Backend SHALL NOT use wildcard (`*`) origins in any environment
5. WHEN the environment variable `ENVIRONMENT` is set to `production`, THE Backend SHALL validate that no localhost origins are configured

### Requirement 5: Enhanced File Validation

**User Story:** As a security administrator, I want strict file validation that checks both file type and size, so that malicious files cannot be uploaded to the system.

#### Acceptance Criteria

1. WHEN a file is uploaded, THE Backend SHALL validate the MIME type matches the file extension
2. WHEN a PDF file is uploaded, THE Backend SHALL verify the file starts with the PDF magic number (`%PDF`)
3. WHEN an image file is uploaded, THE Backend SHALL verify the file has a valid JPEG or PNG header
4. WHEN a file fails MIME type validation, THE Backend SHALL return HTTP 415 (Unsupported Media Type)
5. WHEN a file exceeds size limits (100MB for PDF, 10MB for images), THE Backend SHALL return HTTP 413 (Request Entity Too Large)

### Requirement 6: Comprehensive End-to-End Testing

**User Story:** As a developer, I want comprehensive automated tests that verify all critical workflows, so that I can deploy with confidence and catch regressions early.

#### Acceptance Criteria

1. WHEN tests are executed, THE Test Suite SHALL verify the complete upload workflow (file selection, validation, processing, page generation)
2. WHEN tests are executed, THE Test Suite SHALL verify the inpainting workflow (mask creation, AI processing, result display)
3. WHEN tests are executed, THE Test Suite SHALL verify the text editing workflow (text creation, formatting, positioning, persistence)
4. WHEN tests are executed, THE Test Suite SHALL verify the export workflow (PDF generation, compression, download)
5. WHEN tests are executed, THE Test Suite SHALL verify error handling for invalid files, oversized files, and network failures
6. WHEN tests are executed, THE Test Suite SHALL verify rate limiting behavior (normal usage passes, excessive requests blocked)
7. WHEN tests are executed, THE Test Suite SHALL verify CORS configuration (allowed origins pass, unauthorized origins blocked)
