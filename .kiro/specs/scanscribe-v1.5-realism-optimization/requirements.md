# Requirements Document

## Introduction

ScanScribe V1.5 represents a significant evolution of the MVP, focusing on three core pillars: **visual realism** (making user-added text indistinguishable from scanned documents), **professional features** (text formatting controls users expect), and **aggressive cost optimization** (staying within free tiers through intelligent scaling and resource management). Additionally, this version incorporates critical security hardening to protect against common web application vulnerabilities.

## Glossary

- **Canvas System**: The Konva.js-based rendering engine that displays PDF pages and manages text overlays
- **Text Node**: A Konva.Text object representing user-added text on the canvas
- **Digital Filter**: Visual effects applied to text nodes to simulate physical ink properties (blur, blend modes, color)
- **Scale-to-Zero**: Azure Container Apps feature that reduces running instances to zero during inactivity
- **Cold Start**: The initialization time required when a scaled-down backend container restarts
- **Wake-up Ping**: A preemptive health check request sent to start backend initialization before user needs it
- **Keep-Alive Ping**: Periodic health check requests that prevent the backend from scaling to zero during active use
- **Lifecycle Management Rule**: Azure Blob Storage policy that automatically deletes old files based on age
- **Log Sampling**: Recording only a percentage of log entries to reduce monitoring costs
- **GHCR**: GitHub Container Registry, a free container image registry included with GitHub accounts
- **Scanned Document**: A PDF created from physical paper scans, characterized by paper texture, grain, and imperfect ink
- **Rate Limiting**: Restricting the number of API requests a client can make within a time window
- **Input Validation**: Verifying that user-provided data meets expected format and security requirements
- **MIME Type Validation**: Checking file content headers to ensure uploaded files match their claimed type
- **Content Security Policy (CSP)**: HTTP headers that restrict which resources a browser can load

## Requirements

### Requirement 1: Realistic Text Rendering for Scanned Documents

**User Story:** As a user editing a scanned document, I want my added text to look naturally aged and textured like the original document, so that the edits are visually seamless and undetectable.

#### Acceptance Criteria

1. WHEN a new Text Node is created on a Scanned Document, THE Canvas System SHALL set the default fill color to `#333333` (dark gray) instead of pure black
2. WHEN a Text Node is rendered on a Scanned Document, THE Canvas System SHALL apply the `multiply` blend mode to the Text Node
3. WHEN a Text Node with `multiply` blend mode is rendered, THE Canvas System SHALL allow the underlying paper texture to show through the text
4. WHILE a Scanned Document is being edited, THE Canvas System SHALL apply a blur filter with radius between 0.3 and 0.4 pixels to all Text Nodes
5. WHEN a blur filter is applied to a Text Node, THE Canvas System SHALL call the cache method on the Text Node to ensure filter rendering
6. WHERE the document is a normal PDF (not scanned), THE Canvas System SHALL NOT apply digital filters to Text Nodes

### Requirement 2: Professional Text Formatting Controls

**User Story:** As a user adding text to documents, I want standard formatting options like bold, italic, and underline, so that I can match the original document's typography and create professional-looking edits.

#### Acceptance Criteria

1. WHEN the user selects a Text Node, THE Canvas System SHALL display toggle buttons for Bold, Italic, and Underline formatting in the toolbar
2. WHEN the user clicks the Bold toggle, THE Canvas System SHALL update the Text Node's fontStyle or fontFamily property to apply bold weight
3. WHEN the user clicks the Italic toggle, THE Canvas System SHALL update the Text Node's fontStyle property to `italic`
4. WHEN the user clicks the Underline toggle, THE Canvas System SHALL update the Text Node's textDecoration property to `underline`
5. WHEN formatting is applied to a Text Node, THE Canvas System SHALL maintain the formatting when the node is deselected and reselected

### Requirement 3: User Feedback Collection

**User Story:** As a product owner, I want users to easily provide feedback about the application, so that I can identify issues and prioritize improvements based on real user needs.

#### Acceptance Criteria

1. WHEN the application loads, THE Canvas System SHALL display a Feedback button in the bottom-right corner of the viewport
2. WHEN the user clicks the Feedback button, THE Canvas System SHALL open the user's default email client with a pre-filled subject line "ScanScribe Feedback"
3. THE Feedback button SHALL remain visible and accessible on all pages of the application
4. THE Feedback button SHALL NOT obstruct critical UI elements or canvas content
5. WHERE a Google Form URL is configured, THE Canvas System SHALL open the form in a new browser tab instead of using mailto

### Requirement 4: Scale-to-Zero Cost Optimization

**User Story:** As a product owner, I want the backend to automatically scale to zero during inactivity and intelligently wake up before users need it, so that I can eliminate hosting costs during idle periods while maintaining a responsive user experience.

#### Acceptance Criteria

1. WHEN the backend has no active requests for 10 minutes, THE Backend Infrastructure SHALL scale down to zero running instances
2. WHEN the application first loads in a user's browser, THE Canvas System SHALL immediately send a GET request to the `/health` endpoint without waiting for a response
3. WHEN the wake-up ping is sent, THE Canvas System SHALL NOT display loading indicators or block user interaction
4. WHILE the application tab is visible in the browser, THE Canvas System SHALL send a GET request to the `/health` endpoint every 7 minutes
5. WHEN the browser tab becomes hidden, THE Canvas System SHALL pause the keep-alive ping interval
6. WHEN the browser tab becomes visible again, THE Canvas System SHALL resume the keep-alive ping interval
7. THE Backend Infrastructure SHALL be configured with minReplicas set to 0 in Azure Container Apps

### Requirement 5: Storage Cost Optimization

**User Story:** As a product owner, I want temporary session files to be automatically deleted after 48 hours, so that storage costs remain within the Azure free tier limits without manual cleanup.

#### Acceptance Criteria

1. WHEN session files are created, THE Backend Infrastructure SHALL store them in Azure Blob Storage (not Azure Files)
2. THE Backend Infrastructure SHALL have a Lifecycle Management rule configured on the Blob Storage container
3. WHEN a blob in the `sessions/` prefix is older than 48 hours, THE Backend Infrastructure SHALL automatically delete the blob
4. THE Lifecycle Management rule SHALL run daily to identify and delete expired blobs
5. THE Backend Infrastructure SHALL maintain total storage usage below 5GB through automatic cleanup

### Requirement 6: Monitoring Cost Optimization

**User Story:** As a product owner, I want application logs to be sampled at 10% in production, so that monitoring costs stay within the Azure Monitor free tier while still capturing sufficient data for debugging.

#### Acceptance Criteria

1. WHEN the backend runs in production environment, THE Backend Infrastructure SHALL enable 10% log sampling for OpenCensus telemetry
2. WHEN a log event is generated in production, THE Backend Infrastructure SHALL record the event with 10% probability
3. WHEN the backend runs in development environment, THE Backend Infrastructure SHALL record 100% of log events
4. THE Backend Infrastructure SHALL maintain monthly log ingestion below 5GB through sampling
5. THE Backend Infrastructure SHALL preserve all error-level and critical-level logs regardless of sampling rate

### Requirement 7: Container Registry Cost Elimination

**User Story:** As a product owner, I want to use GitHub Container Registry instead of Azure Container Registry, so that I can eliminate the $5/month ACR cost while maintaining automated deployments.

#### Acceptance Criteria

1. WHEN the CI/CD pipeline builds a Docker image, THE Deployment System SHALL authenticate to `ghcr.io` using GitHub credentials
2. WHEN the Docker image is built, THE Deployment System SHALL tag it as `ghcr.io/{github_username}/scanscribe-backend:latest`
3. WHEN the Docker image is pushed, THE Deployment System SHALL push it to GitHub Container Registry
4. WHEN Azure Container Apps deploys the backend, THE Deployment System SHALL pull the image from `ghcr.io` using a GitHub Personal Access Token with `read:packages` scope
5. THE Deployment System SHALL NOT use Azure Container Registry for any image storage or retrieval operations

### Requirement 8: API Security Hardening

**User Story:** As a security-conscious product owner, I want the API to implement rate limiting, strict input validation, and secure CORS policies, so that the application is protected against common attacks like brute force, injection, and unauthorized access.

#### Acceptance Criteria

1. WHEN a client makes more than 100 requests to any endpoint within a 60-minute window, THE Backend Infrastructure SHALL return HTTP 429 (Too Many Requests) and reject subsequent requests
2. WHEN a file upload request is received, THE Backend Infrastructure SHALL validate the file's MIME type matches the file extension
3. WHEN a file upload request is received, THE Backend Infrastructure SHALL verify the file size does not exceed 100MB for PDFs
4. WHEN user input is received in any API endpoint, THE Backend Infrastructure SHALL validate the input using Pydantic models with strict type checking
5. WHEN the backend starts in production, THE Backend Infrastructure SHALL configure CORS to allow only the production frontend domain (no localhost URLs)
6. WHEN the backend starts in development, THE Backend Infrastructure SHALL configure CORS to allow only localhost:5173 and localhost:3000
7. THE Backend Infrastructure SHALL reject requests with `Access-Control-Allow-Origin: *` in production environment
8. WHEN path parameters are received, THE Backend Infrastructure SHALL validate they contain only alphanumeric characters and hyphens to prevent path traversal attacks

### Requirement 9: Frontend Security Hardening

**User Story:** As a security-conscious product owner, I want the frontend to sanitize all user input and implement Content Security Policy headers, so that the application is protected against XSS attacks and malicious content injection.

#### Acceptance Criteria

1. WHEN user-provided text is rendered on the canvas, THE Canvas System SHALL treat the text as plain text without interpreting HTML or JavaScript
2. WHEN the application loads, THE Canvas System SHALL set Content-Security-Policy headers that restrict script sources to the application domain
3. WHEN a file is selected for upload, THE Canvas System SHALL validate the file extension is one of: `.pdf`, `.jpg`, `.jpeg`, `.png`
4. WHEN a file is selected for upload, THE Canvas System SHALL validate the file size is less than 100MB before sending to the backend
5. THE Canvas System SHALL display user-friendly error messages for validation failures without exposing system details
6. WHEN API errors occur, THE Canvas System SHALL NOT display raw error messages that could reveal backend implementation details

### Requirement 10: Session Security and Cleanup

**User Story:** As a security-conscious product owner, I want user sessions to have unique identifiers, automatic expiration, and secure cleanup, so that temporary files cannot be accessed by unauthorized users and storage is efficiently managed.

#### Acceptance Criteria

1. WHEN a user uploads a document, THE Backend Infrastructure SHALL generate a cryptographically secure random session ID using at least 32 bytes of entropy
2. WHEN a session is created, THE Backend Infrastructure SHALL set an expiration timestamp of 2 hours from creation
3. WHEN a request is made with an expired session ID, THE Backend Infrastructure SHALL return HTTP 410 (Gone) and delete associated files
4. WHEN session files are stored, THE Backend Infrastructure SHALL use the session ID as a directory prefix to prevent path traversal
5. THE Backend Infrastructure SHALL validate session IDs match the pattern `^[a-zA-Z0-9_-]{43,}$` before accessing files
6. WHEN a session expires, THE Backend Infrastructure SHALL delete all associated files from blob storage within 5 minutes


### Requirement 11: Security Headers and DDoS Protection

**User Story:** As a security-conscious product owner, I want the API to implement comprehensive security headers and basic DDoS protection, so that the application is hardened against common web attacks and abuse.

#### Acceptance Criteria

1. WHEN the backend responds to any request, THE Backend Infrastructure SHALL include security headers: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security: max-age=31536000`
2. WHEN the backend responds to any request, THE Backend Infrastructure SHALL include `X-XSS-Protection: 1; mode=block` header
3. WHEN a client makes more than 10 concurrent requests, THE Backend Infrastructure SHALL queue additional requests to prevent resource exhaustion
4. WHEN the backend detects suspicious patterns (e.g., rapid session creation, excessive failed requests), THE Backend Infrastructure SHALL log the activity for monitoring
5. THE Backend Infrastructure SHALL implement request size limits: 100MB for file uploads, 1MB for JSON payloads
6. WHEN the backend is deployed, THE Backend Infrastructure SHALL disable directory listing and error detail exposure in production
7. THE Backend Infrastructure SHALL implement connection limits per IP address to prevent connection exhaustion attacks

### Requirement 12: IP Allowlist and Geo-Blocking (Optional Enhancement)

**User Story:** As a product owner concerned about targeted attacks, I want the ability to restrict access by IP address or geographic region, so that I can quickly respond to abuse from specific sources.

#### Acceptance Criteria

1. WHERE IP allowlist is configured, THE Backend Infrastructure SHALL only accept requests from allowed IP addresses
2. WHERE IP blocklist is configured, THE Backend Infrastructure SHALL reject requests from blocked IP addresses with HTTP 403
3. WHERE geo-blocking is enabled, THE Backend Infrastructure SHALL reject requests from blocked countries based on IP geolocation
4. THE Backend Infrastructure SHALL support environment variable configuration for allowlist/blocklist without code changes
5. WHEN a request is blocked by IP or geo rules, THE Backend Infrastructure SHALL log the blocked attempt with source IP and reason


### Requirement 13: Auto-Match Text Appearance (Bug Fix)

**User Story:** As a user adding text to a scanned document, I want an automatic mode that analyzes the document and applies optimal filters to make my text blend naturally, so that I don't have to manually adjust settings.

#### Acceptance Criteria

1. WHEN a scanned document is loaded, THE Canvas System SHALL provide an "Auto-Match" button in the toolbar
2. WHEN the user clicks "Auto-Match", THE Canvas System SHALL analyze the background image to detect: average text color, paper texture intensity, and blur level
3. WHEN analysis is complete, THE Canvas System SHALL automatically apply detected settings to the current text formatting defaults
4. THE Canvas System SHALL provide a "Manual Mode" toggle that allows users to override auto-detected settings
5. WHEN in Manual Mode, THE Canvas System SHALL display sliders for: text opacity (0-100%), blur radius (0-2px), and color adjustment
6. THE Canvas System SHALL save the user's mode preference (Auto/Manual) in local storage
7. WHEN realistic text rendering is applied, THE Canvas System SHALL use a Group + cache approach instead of direct `globalCompositeOperation` on Text nodes to ensure proper blend mode rendering
