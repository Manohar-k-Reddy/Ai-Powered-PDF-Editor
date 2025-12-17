# Implementation Plan

- [ ] 1. Fix dual request bug
  - [ ] 1.1 Remove cache-busting timestamp from CanvasEditor
    - In `CanvasEditor.tsx`, remove `?t=${Date.now()}` from image URL construction
    - The line `const cacheBustUrl = \`${absoluteUrl}?t=${Date.now()}\`;` should just use `absoluteUrl`
    - _Requirements: 2.1, 2.2_
  - [ ]* 1.2 Write property test for no cache-busting on initial load
    - **Property 4: No cache-busting on initial load**
    - **Validates: Requirements 2.2**

- [ ] 2. Make cache effective by passing images directly
  - [ ] 2.1 Modify App.tsx to pass cached image to CanvasEditor
    - Change `currentPageImage` state type from `string | null` to `HTMLImageElement | null`
    - Update `loadPage()` to set the HTMLImageElement in state (not URL string)
    - When cache hits, use cached image directly without any fetch
    - Pass image as new `pageImage` prop to CanvasEditor
    - _Requirements: 1.2, 2.1, 2.3_
  - [ ] 2.2 Modify CanvasEditor to use passed image
    - Add `pageImage?: HTMLImageElement` prop
    - When `pageImage` is provided, use it directly instead of loading from URL
    - Remove the useEffect that loads image from URL when `pageImage` is available
    - _Requirements: 1.2, 2.3_
  - [ ]* 2.3 Write property test for cache hit preventing network request
    - **Property 2: Cache hit prevents network request**
    - **Validates: Requirements 1.2, 2.1**

- [ ] 3. Checkpoint - Verify cache fix
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Implement lazy loading for large documents
  - [ ] 4.1 Add lazy loading to App.tsx
    - Track loaded pages with a Set
    - On upload, only load first 5 page images
    - Fetch on-demand when user navigates to unloaded page
    - Preload adjacent pages (n-1, n+1) in background
    - _Requirements: 4.1, 4.2, 4.3_
  - [ ]* 4.2 Write property test for initial load bounds
    - **Property 6: Initial load is bounded**
    - **Validates: Requirements 4.1**

- [ ] 5. Final Checkpoint
  - Ensure all tests pass, ask the user if questions arise.
