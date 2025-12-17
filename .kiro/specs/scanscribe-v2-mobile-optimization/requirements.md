# Requirements Document

## Introduction

This specification addresses critical production issues and UI improvements for ScanScribe v2. The focus areas are:
1. Slow page image loading in production (fetching from server on every page change)
2. Multiple inpainting operations reverting to original image instead of preserving edits
3. Mobile-first UI redesign for optimal touch experience
4. Integration of realistic text rendering with proper ink color matching

## Glossary

- **ScanScribe**: The AI-powered web-based PDF editor application
- **Page Image**: The rendered PNG image of a PDF page stored on the backend
- **Inpainting**: AI-powered content removal using the LaMa model
- **Patch**: A cropped region of an inpainted area returned by the backend
- **Composite Image**: The final image combining base page with all applied patches
- **Realistic Text**: Text rendered to appear as if written on scanned paper with ink effects
- **Ink Color Extraction**: Algorithm to detect dominant ink color from document image
- **Page Cache**: Client-side storage of loaded page images to avoid re-fetching
- **Thumbnail Strip**: Horizontal scrollable row of page preview images

## Requirements

### Requirement 1: Client-Side Page Image Caching

**User Story:** As a user editing a multi-page document, I want pages to load instantly when switching between them, so that I can work efficiently without waiting for server responses.

#### Acceptance Criteria

1. WHEN a page image is loaded from the server THEN the System SHALL store the image data in client-side memory cache
2. WHEN a user switches to a previously viewed page THEN the System SHALL load the image from cache within 100 milliseconds
3. WHEN the cache exceeds 50MB of stored images THEN the System SHALL evict the least recently used images to maintain memory limits
4. WHEN a page is modified with inpainting THEN the System SHALL update the cached image with the composite result
5. WHEN a new document is uploaded THEN the System SHALL clear the previous document's cache

### Requirement 2: Cumulative Inpainting Preservation

**User Story:** As a user performing multiple erasures on a document, I want each inpainting operation to build upon previous edits, so that my work is preserved across multiple operations.

#### Acceptance Criteria

1. WHEN a user performs an inpainting operation THEN the System SHALL composite all existing patches onto the base image before processing the new mask
2. WHEN the backend receives an inpaint request THEN the System SHALL use the current composite image state as the source for the new inpainting operation
3. WHEN multiple patches overlap THEN the System SHALL render patches in chronological order with newer patches on top
4. WHEN a user undoes an inpainting operation THEN the System SHALL remove only the most recent patch while preserving earlier patches
5. WHEN exporting the document THEN the System SHALL flatten all patches into the final image in correct order

### Requirement 3: Mobile-First UI Redesign

**User Story:** As a mobile user, I want an intuitive touch-optimized interface, so that I can edit documents comfortably on my phone.

#### Acceptance Criteria

1. WHEN the application loads on a mobile device THEN the System SHALL display a horizontal thumbnail strip at the top of the screen
2. WHEN a thumbnail is selected THEN the System SHALL display a page indicator badge showing current page number and total pages
3. WHEN a thumbnail is selected THEN the System SHALL display "PAGE X" label below the selected thumbnail
4. WHEN the user views the editor THEN the System SHALL display zoom controls in a horizontal bar with minus button, percentage display, plus button, and FIT SCREEN button
5. WHEN the user views the editor THEN the System SHALL display undo and redo buttons adjacent to the zoom controls
6. WHEN the user views the editor THEN the System SHALL display a bottom toolbar with VIEW (hand icon), Eraser, and Text tool buttons
7. WHEN the VIEW tool is active THEN the System SHALL highlight the VIEW button with the application's warm brown accent color
8. WHEN the user taps a tool button THEN the System SHALL provide visual feedback within 50 milliseconds
9. WHEN the screen width is less than 768 pixels THEN the System SHALL use the mobile-optimized layout
10. WHEN the screen width is 768 pixels or greater THEN the System SHALL use the desktop layout with sidebar thumbnails

### Requirement 4: Realistic Text Rendering Integration

**User Story:** As a user adding text to scanned documents, I want the text to blend naturally with the document's existing handwriting style, so that edits are visually consistent.

#### Acceptance Criteria

1. WHEN a user adds text to a scanned document THEN the System SHALL render text with ink bleed effect using blur radius between 0.3 and 0.5 pixels
2. WHEN a user adds text THEN the System SHALL apply multiply blend mode to simulate ink absorption into paper
3. WHEN a user adds text THEN the System SHALL apply subtle noise filter to match paper texture
4. WHEN a user adds text THEN the System SHALL apply character-level micro-variations for rotation, position, and scale
5. WHEN realistic mode is enabled THEN the System SHALL render each character individually with unique variations
6. WHEN the user enables auto-color matching THEN the System SHALL extract the dominant ink color from the document using k-means clustering
7. WHEN auto-color extraction completes THEN the System SHALL apply the detected ink color to new text elements
8. IF the auto-color extraction fails to detect a distinct ink color THEN the System SHALL fall back to a default dark gray color (#2a2e34)

### Requirement 5: UI Color Scheme and Styling

**User Story:** As a user, I want a warm, professional color scheme that is easy on the eyes, so that I can work comfortably for extended periods.

#### Acceptance Criteria

1. WHEN the application renders THEN the System SHALL use a warm beige background color (#f5f0e8) for the main canvas area
2. WHEN the application renders toolbar elements THEN the System SHALL use a warm brown accent color (#8b7355) for active states
3. WHEN the application renders buttons THEN the System SHALL use rounded corners with 12px border radius for touch-friendly targets
4. WHEN the application renders the thumbnail strip THEN the System SHALL use rounded corners (8px) on thumbnail images
5. WHEN a thumbnail is selected THEN the System SHALL display a subtle shadow and border highlight

### Requirement 6: Touch Interaction Optimization

**User Story:** As a mobile user, I want responsive touch controls, so that I can navigate and edit documents with precision.

#### Acceptance Criteria

1. WHEN the user performs a pinch gesture on the canvas THEN the System SHALL zoom in or out smoothly at 60 FPS
2. WHEN the user performs a two-finger pan gesture THEN the System SHALL pan the canvas smoothly at 60 FPS
3. WHEN the user taps a toolbar button THEN the System SHALL register the tap within 100 milliseconds
4. WHEN the user swipes horizontally on the thumbnail strip THEN the System SHALL scroll thumbnails smoothly
5. WHEN the user long-presses on a text element THEN the System SHALL display a context menu for editing options
