# Requirements Document

## Introduction

This specification addresses performance optimizations for page image loading and caching in ScanScribe. The current implementation has inefficiencies causing duplicate network requests and ineffective caching, resulting in unnecessary bandwidth usage and slower page switching. These optimizations will eliminate redundant API calls, implement effective client-side caching, and improve overall application responsiveness.

## Glossary

- **Page_Cache_Service**: The client-side LRU cache service that stores HTMLImageElement objects in memory
- **Cache_Busting**: Adding a timestamp query parameter to URLs to bypass browser cache
- **Inpainted_Image**: An image that has been processed by the AI to remove content
- **Dual_Request**: The bug where the same page image is fetched twice with different URLs
- **isComposite**: Flag in Page_Cache_Service indicating an image contains inpainted patches

## Requirements

### Requirement 1

**User Story:** As a user, I want page images to load from cache when available, so that I can switch between pages instantly without waiting for network requests.

#### Acceptance Criteria

1. WHEN a user switches to a previously viewed page THEN the Page_Cache_Service SHALL return the cached HTMLImageElement within 100ms
2. WHEN the Page_Cache_Service returns a cached image THEN the system SHALL use that image directly without making a network request
3. WHEN a page image is loaded from the server THEN the system SHALL store it in the Page_Cache_Service for future use

### Requirement 2

**User Story:** As a user, I want each page to load with a single network request, so that bandwidth is not wasted on duplicate requests.

#### Acceptance Criteria

1. WHEN a user navigates to a page THEN the system SHALL make at most one network request for that page image
2. WHEN the CanvasEditor component loads a page image THEN the system SHALL NOT add Cache_Busting timestamps to URLs for initial page loads
3. WHEN the App component has already loaded a page image THEN the CanvasEditor SHALL receive and use that image directly

### Requirement 3

**User Story:** As a user, I want inpainted images to be cached in memory, so that I can revisit edited pages without re-fetching from the server.

#### Acceptance Criteria

1. WHEN an inpainting operation completes THEN the Page_Cache_Service SHALL store the result with the isComposite flag set to true
2. WHEN a user revisits an inpainted page THEN the system SHALL load the inpainted image from the Page_Cache_Service instead of making a network request

### Requirement 4

**User Story:** As a user, I want pages to load on-demand, so that the initial document load is faster for large documents.

#### Acceptance Criteria

1. WHEN a document is uploaded THEN the system SHALL initially load only the first 5 page images
2. WHEN a user navigates to an unloaded page THEN the system SHALL fetch that page image on demand
3. WHEN a user is viewing a page THEN the system SHALL preload the adjacent pages (previous and next) in the background
4. WHEN displaying unloaded page thumbnails THEN the system SHALL show a placeholder skeleton until the thumbnail loads
