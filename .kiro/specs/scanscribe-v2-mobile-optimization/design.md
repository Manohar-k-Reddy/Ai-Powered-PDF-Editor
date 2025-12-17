# Design Document: ScanScribe v2 Mobile Optimization

## Overview

This design addresses four critical areas for ScanScribe v2:
1. **Client-Side Page Caching** - Eliminate slow page loading by caching images in browser memory
2. **Cumulative Inpainting** - Fix the bug where multiple inpainting operations revert to original image
3. **Mobile-First UI Redesign** - Complete UI overhaul based on provided design mockup
4. **Realistic Text Rendering** - Integrate advanced text rendering with proper ink color matching
 
## Architecture

### High-Level Component Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        App.tsx                                   │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │  PageCache      │  │  Document       │  │  PageState      │ │
│  │  Service        │  │  State          │  │  Manager        │ │
│  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘ │
│           │                    │                    │           │
│  ┌────────▼────────────────────▼────────────────────▼────────┐ │
│  │                    CanvasEditor                            │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐ │ │
│  │  │ BaseImage    │  │ PatchLayer   │  │ TextLayer        │ │ │
│  │  │ Layer        │  │ (Composite)  │  │ (RealisticText)  │ │ │
│  │  └──────────────┘  └──────────────┘  └──────────────────┘ │ │
│  └───────────────────────────────────────────────────────────┘ │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Mobile UI Components                        │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌─────────────────────┐│   │
│  │  │ Thumbnail   │ │ ZoomBar     │ │ BottomToolbar       ││   │
│  │  │ Strip       │ │ Component   │ │ Component           ││   │
│  │  └─────────────┘ └─────────────┘ └─────────────────────┘│   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. PageCacheService

A new service to manage client-side image caching with LRU eviction.

```typescript
// frontend/src/services/pageCacheService.ts

interface CacheEntry {
  pageNumber: number;
  imageData: HTMLImageElement;
  size: number; // bytes
  lastAccessed: number; // timestamp
  isComposite: boolean; // true if contains inpainted patches
}

interface PageCacheConfig {
  maxSizeBytes: number; // 50MB default
  maxEntries: number; // 20 pages default
}

class PageCacheService {
  private cache: Map<string, CacheEntry>;
  private currentSize: number;
  private config: PageCacheConfig;
  
  // Core methods
  get(documentId: string, pageNumber: number): HTMLImageElement | null;
  set(documentId: string, pageNumber: number, image: HTMLImageElement, isComposite?: boolean): void;
  invalidate(documentId: string, pageNumber: number): void;
  clearDocument(documentId: string): void;
  clearAll(): void;
  
  // LRU eviction
  private evictLRU(): void;
  private calculateImageSize(image: HTMLImageElement): number;
}
```

### 2. CompositeImageService

Service to composite base image with all patches for inpainting operations.

```typescript
// frontend/src/services/compositeImageService.ts

interface CompositeResult {
  canvas: HTMLCanvasElement;
  dataUrl: string;
  base64: string;
}

class CompositeImageService {
  // Create composite from base image + patches
  createComposite(
    baseImage: HTMLImageElement,
    patches: InpaintedPatch[],
    patchImages: Map<string, HTMLImageElement>
  ): Promise<CompositeResult>;
  
  // Create composite and return as HTMLImageElement for caching
  createCompositeImage(
    baseImage: HTMLImageElement,
    patches: InpaintedPatch[],
    patchImages: Map<string, HTMLImageElement>
  ): Promise<HTMLImageElement>;
}
```

### 3. Mobile UI Components

#### ThumbnailStrip Component
```typescript
// frontend/src/components/mobile/ThumbnailStrip.tsx

interface ThumbnailStripProps {
  pages: Page[];
  currentPageNumber: number;
  totalPages: number;
  onPageSelect: (pageNumber: number) => void;
}

// Features:
// - Horizontal scrollable strip
// - Page indicator badge (e.g., "2/7")
// - "PAGE X" label under selected thumbnail
// - Rounded corners (8px) on thumbnails
// - Shadow/border highlight on selected
```

#### ZoomBar Component
```typescript
// frontend/src/components/mobile/ZoomBar.tsx

interface ZoomBarProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitScreen: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

// Layout: [−] [25%] [+] [FIT SCREEN] | [↩] [↪]
```

#### BottomToolbar Component
```typescript
// frontend/src/components/mobile/BottomToolbar.tsx

interface BottomToolbarProps {
  currentTool: ToolType;
  onToolChange: (tool: ToolType) => void;
}

// Layout: [VIEW 👋] | [✏️] | [T]
// - VIEW button with hand icon, brown accent when active
// - Eraser icon
// - Text icon
```

### 4. Enhanced RealisticText Component

Integrate the temp-text-rendering logic with improved ink color extraction.

```typescript
// frontend/src/services/inkColorExtractor.ts

interface InkColorResult {
  inkColor: string; // hex color
  paperColor: string; // hex color
  confidence: number; // 0-1
}

class InkColorExtractor {
  // K-means clustering for ink color detection
  extractInkColor(imageData: ImageData): InkColorResult;
  
  // Simplified k-means implementation
  private kMeansClustering(pixels: number[][], k: number, maxIterations: number): number[][];
}
```

## Data Models

### Updated PageState Interface
```typescript
interface PageState {
  pageNumber: number;
  imageUrl: string; // Original base image URL (never changes)
  compositeImageUrl?: string; // Cached composite URL after inpainting
  textElements: TextElement[];
  strokes: Stroke[];
  inpaintedPatches: InpaintedPatch[];
  patchImages: Array<{ id: string; url: string }>;
  historyStack: HistoryEntry[];
  historyIndex: number;
}
```

### Mobile Layout State
```typescript
interface MobileLayoutState {
  isMobile: boolean; // screen width < 768px
  isToolbarExpanded: boolean;
  thumbnailScrollPosition: number;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Cache Hit Performance
*For any* previously loaded page image, when the user switches to that page, the image SHALL load from cache within 100 milliseconds.
**Validates: Requirements 1.2**

### Property 2: Cache Size Limit Enforcement
*For any* cache state where total size exceeds 50MB, the cache SHALL evict least recently used entries until size is below limit.
**Validates: Requirements 1.3**

### Property 3: Cumulative Inpainting Preservation
*For any* sequence of N inpainting operations on the same page, the Nth operation SHALL use a composite image containing all N-1 previous patches as its source.
**Validates: Requirements 2.1, 2.2**

### Property 4: Patch Render Order
*For any* set of overlapping patches, patches SHALL render in chronological order (oldest first, newest on top).
**Validates: Requirements 2.3**

### Property 5: Undo Patch Isolation
*For any* undo operation on inpainting, only the most recent patch SHALL be removed while all earlier patches remain visible.
**Validates: Requirements 2.4**

### Property 6: Responsive Layout Breakpoint
*For any* viewport width W, if W < 768px then mobile layout SHALL be active, else desktop layout SHALL be active.
**Validates: Requirements 3.9, 3.10**

### Property 7: Touch Feedback Latency
*For any* tap on a toolbar button, visual feedback SHALL appear within 50 milliseconds.
**Validates: Requirements 3.8**

### Property 8: Realistic Text Blur Range
*For any* text element on a scanned document with realistic mode enabled, blur radius SHALL be between 0.3 and 0.5 pixels.
**Validates: Requirements 4.1**

### Property 9: Character Variation Uniqueness
*For any* text string with N characters rendered in realistic mode, each character SHALL have unique rotation, position offset, and scale values.
**Validates: Requirements 4.4, 4.5**

### Property 10: Ink Color Fallback
*For any* document where k-means clustering fails to detect distinct ink color (confidence < 0.3), the system SHALL use default color #2a2e34.
**Validates: Requirements 4.8**

## Error Handling

### Cache Errors
- **Memory pressure**: If browser memory is low, reduce cache size limit dynamically
- **Image load failure**: Remove failed entry from cache, retry from server

### Inpainting Errors
- **Composite creation failure**: Fall back to using base image, log error
- **Patch load failure**: Skip failed patch in composite, show warning to user

### UI Errors
- **Touch event conflicts**: Prevent default on canvas touch events to avoid scroll interference
- **Layout thrashing**: Debounce resize events to prevent excessive re-renders

## Testing Strategy

### Unit Testing
- PageCacheService: Test LRU eviction, size calculations, cache hit/miss
- CompositeImageService: Test patch compositing order, canvas operations
- InkColorExtractor: Test k-means clustering with known color distributions

### Property-Based Testing
Using fast-check library for property-based tests:

1. **Cache eviction property**: Generate random sequences of cache operations, verify size never exceeds limit
2. **Patch ordering property**: Generate random patch sequences, verify render order matches timestamps
3. **Responsive breakpoint property**: Generate random viewport widths, verify correct layout selection
4. **Character variation property**: Generate random text strings, verify all characters have unique transforms

### Integration Testing
- Full inpainting workflow: Upload → Inpaint → Inpaint again → Verify cumulative
- Page navigation: Load pages → Switch → Verify cache hits
- Mobile UI: Resize viewport → Verify layout changes

### Visual Regression Testing
- Capture screenshots of mobile UI at key breakpoints
- Compare realistic text rendering output against reference images
