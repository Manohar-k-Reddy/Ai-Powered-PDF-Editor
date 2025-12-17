# Design Document: Page Caching Optimization

## Overview

This design addresses performance issues in ScanScribe's page image loading system. The current implementation has two main problems:

1. **Dual network requests**: Each page load triggers two requests - one from App.tsx and another from CanvasEditor.tsx with a cache-busting timestamp
2. **Ineffective caching**: The PageCacheService stores HTMLImageElement objects but the cached images are not actually reused

The existing `pageCacheService` already supports storing both original and inpainted images (via the `isComposite` flag). The fix is simply to use the cached images properly instead of passing URL strings around.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Current Flow (Broken)                     │
├─────────────────────────────────────────────────────────────────┤
│  App.tsx                          CanvasEditor.tsx               │
│  ┌─────────────┐                  ┌─────────────────┐           │
│  │ loadPage()  │──URL string──────│ useEffect()     │           │
│  │ fetches img │                  │ fetches img     │           │
│  │ stores in   │                  │ with ?t=...     │           │
│  │ cache       │                  │ (DUPLICATE!)    │           │
│  └─────────────┘                  └─────────────────┘           │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                        New Flow (Fixed)                          │
├─────────────────────────────────────────────────────────────────┤
│  App.tsx                          CanvasEditor.tsx               │
│  ┌─────────────┐                  ┌─────────────────┐           │
│  │ loadPage()  │──HTMLImageElement│ receives image  │           │
│  │ checks cache│                  │ directly, no    │           │
│  │ fetches if  │                  │ network request │           │
│  │ miss only   │                  │                 │           │
│  └─────────────┘                  └─────────────────┘           │
│        │                                                         │
│        ▼                                                         │
│  ┌─────────────────────────────────────────────────┐            │
│  │ pageCacheService (existing)                      │            │
│  │ - Stores original images (isComposite=false)     │            │
│  │ - Stores inpainted images (isComposite=true)     │            │
│  │ - LRU eviction at 50MB                           │            │
│  └─────────────────────────────────────────────────┘            │
└─────────────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. PageCacheService (Existing - No Changes Needed)

The existing service already supports everything we need:

```typescript
// Already exists and works correctly
pageCacheService.get(documentId, pageNumber): HTMLImageElement | null
pageCacheService.set(documentId, pageNumber, image, isComposite): void
pageCacheService.clearDocument(documentId): void
```

### 2. Modified App.tsx State

```typescript
// BEFORE: URL string
const [currentPageImage, setCurrentPageImage] = useState<string | null>(null);

// AFTER: HTMLImageElement directly
const [currentPageImage, setCurrentPageImage] = useState<HTMLImageElement | null>(null);
```

### 3. Modified CanvasEditor Props

```typescript
interface CanvasEditorProps {
  pageImage?: HTMLImageElement;  // NEW: Receive image directly
  page: Page;
  // ... existing props unchanged
}
```

### 4. Modified loadPage Function

```typescript
const loadPage = async (documentId: string, pageNumber: number, imageUrl: string) => {
  // Check cache first
  const cachedImage = pageCacheService.get(documentId, pageNumber);
  
  if (cachedImage) {
    // Cache hit - use directly, NO network request
    setCurrentPageImage(cachedImage);
    setIsLoadingPage(false);
    return;
  }
  
  // Cache miss - fetch from server
  const img = new Image();
  img.src = getAbsoluteApiUrl(imageUrl);  // NO ?t= timestamp
  
  img.onload = () => {
    pageCacheService.set(documentId, pageNumber, img, false);
    setCurrentPageImage(img);  // Pass image, not URL
    setIsLoadingPage(false);
  };
};
```

## Data Models

No new data models needed. The existing `CacheEntry` in `pageCacheService` handles everything:

```typescript
interface CacheEntry {
  pageNumber: number;
  imageData: HTMLImageElement;
  size: number;
  lastAccessed: number;
  isComposite: boolean;  // true for inpainted images
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Cache retrieval is fast
*For any* cached page image, retrieving it from PageCacheService SHALL complete within 100ms
**Validates: Requirements 1.1**

### Property 2: Cache hit prevents network request
*For any* page that exists in the cache, navigating to that page SHALL NOT trigger a network request for the page image
**Validates: Requirements 1.2, 2.1**

### Property 3: Cache stores loaded images
*For any* page image loaded from the server, the image SHALL be stored in PageCacheService immediately after loading
**Validates: Requirements 1.3**

### Property 4: No cache-busting on initial load
*For any* initial page load, the image URL SHALL NOT contain a timestamp query parameter
**Validates: Requirements 2.2**

### Property 5: Inpainted images are cached
*For any* completed inpainting operation, the result SHALL be stored in PageCacheService with isComposite=true
**Validates: Requirements 3.1**

### Property 6: Initial load is bounded
*For any* document upload, the number of page images fetched initially SHALL be at most 5
**Validates: Requirements 4.1**

## Error Handling

### Cache Miss
- Show loading spinner while fetching
- Store fetched image in cache for future use
- Retry failed fetches up to 3 times with exponential backoff

### Image Load Failure
- Display error toast to user
- Allow retry by re-selecting the page
- Don't cache failed loads

## Testing Strategy

### Unit Tests
- PageCacheService: Verify get/set/evict operations work correctly
- URL construction: Verify no cache-busting timestamps on initial loads

### Property-Based Tests
Using Vitest with fast-check:

- **Cache retrieval timing**: Generate random cache entries, verify retrieval < 100ms
- **Network request counting**: Mock fetch, verify single request per uncached page
- **Lazy loading bounds**: Upload documents of various sizes, verify initial load count ≤ 5

### Manual Testing
- Open DevTools Network tab
- Navigate between pages
- Verify only ONE request per page (no `?t=...` duplicates)
- Verify revisiting pages shows NO new requests
