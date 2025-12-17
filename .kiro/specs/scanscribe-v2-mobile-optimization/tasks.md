# Implementation Plan

- [-] 1. Implement Client-Side Page Caching


  - [x] 1.1 Create PageCacheService class


    - Implement LRU cache with Map, 50MB limit, get/set/invalidate/clear methods
    - _Requirements: 1.1, 1.2, 1.3, 1.5_
  - [x] 1.2 Integrate cache into App.tsx


    - Update loadPage() to check cache first, store loaded images in cache
    - _Requirements: 1.1, 1.2_
  - [x] 1.3 Update cache on inpainting



    - After successful inpaint, update cached image with composite result
    - _Requirements: 1.4_
  - [ ] 1.4 Write property test for cache eviction

    - **Property 2: Cache Size Limit Enforcement**
    - **Validates: Requirements 1.3**

- [x] 2. Fix Cumulative Inpainting Bug




  - [x] 2.1 Create CompositeImageService

    - Implement createComposite() to merge base image + all patches onto canvas
    - _Requirements: 2.1, 2.3_
  - [x] 2.2 Update inpaint API call in CanvasEditor

    - Before calling /inpaint, create composite image from base + existing patches
    - Send composite as source instead of original base image
    - _Requirements: 2.1, 2.2_
  - [x] 2.3 Fix patch rendering order

    - Ensure patches render in timestamp order (oldest first)
    - _Requirements: 2.3_
  - [x] 2.4 Update undo logic for patches

    - Remove only most recent patch on undo, preserve earlier patches
    - _Requirements: 2.4_
  - [x] 2.5 Update export flattening

    - Ensure getFlattenedImage() composites all patches in correct order
    - _Requirements: 2.5_
  - [x] 2.6 Write property test for cumulative inpainting



    - **Property 3: Cumulative Inpainting Preservation**
    - **Validates: Requirements 2.1, 2.2**

- [x] 3. Checkpoint - Verify caching and inpainting fixes





  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Create Mobile ThumbnailStrip Component





  - [x] 4.1 Create ThumbnailStrip.tsx component


    - Horizontal scrollable strip, page indicator badge (2/7), "PAGE X" label
    - _Requirements: 3.1, 3.2, 3.3_
  - [x] 4.2 Style ThumbnailStrip with warm theme


    - Rounded corners (8px), shadow on selected, beige background
    - _Requirements: 5.4, 5.5_
  - [x] 4.3 Integrate ThumbnailStrip into App.tsx for mobile


    - Show at top on mobile (<768px), hide sidebar thumbnails
    - _Requirements: 3.9_


- [x] 5. Create Mobile ZoomBar Component



  - [x] 5.1 Create ZoomBar.tsx component


    - Layout: [−] [25%] [+] [FIT SCREEN] [↩] [↪]
    - _Requirements: 3.4, 3.5_
  - [x] 5.2 Style ZoomBar with warm theme


    - Rounded buttons (12px), brown accent color (#8b7355)
    - _Requirements: 5.2, 5.3_


- [x] 6. Create Mobile BottomToolbar Component



  - [x] 6.1 Create BottomToolbar.tsx component


    - VIEW (hand icon), Eraser, Text buttons with icons
    - _Requirements: 3.6_
  - [x] 6.2 Implement active state styling


    - Brown accent (#8b7355) on active tool, 50ms tap feedback
    - _Requirements: 3.7, 3.8_
  - [x] 6.3 Style BottomToolbar with warm theme


    - Rounded pill shape, beige background (#f5f0e8)
    - _Requirements: 5.1, 5.2, 5.3_


- [-] 7. Integrate Mobile Layout

  - [x] 7.1 Update App.tsx with responsive layout


    - Mobile: ThumbnailStrip top, ZoomBar middle, BottomToolbar bottom
    - Desktop: Sidebar thumbnails, existing toolbar
    - _Requirements: 3.9, 3.10_
  - [x] 7.2 Update App.css with mobile-first styles



    - Breakpoint at 768px, warm color scheme throughout
    - _Requirements: 5.1_
  - [ ] 7.3 Write property test for responsive breakpoint


    - **Property 6: Responsive Layout Breakpoint**
    - **Validates: Requirements 3.9, 3.10**


- [x] 8. Checkpoint - Verify mobile UI



  - Ensure all tests pass, ask the user if questions arise.


- [x] 9. Implement Ink Color Extraction



  - [x] 9.1 Create InkColorExtractor service


    - K-means clustering (k=3) to detect ink vs paper colors
    - _Requirements: 4.6_
  - [x] 9.2 Integrate ink extraction into documentAnalyzer


    - Replace current color detection with k-means approach
    - Add fallback to #2a2e34 on low confidence
    - _Requirements: 4.6, 4.7, 4.8_

  - [x] 9.3 Write property test for ink color fallback



    - **Property 10: Ink Color Fallback**
    - **Validates: Requirements 4.8**
 


- [x] 10. Enhance Realistic Text Rendering



  - [x] 10.1 Update RealisticText blur radius


    - Ensure blur is between 0.3-0.5px for scanned documents
    - _Requirements: 4.1_
  - [x] 10.2 Verify multiply blend mode


    - Confirm globalCompositeOperation='multiply' is applied
    - _Requirements: 4.2_
  - [x] 10.3 Verify noise filter application


    - Confirm Konva.Filters.Noise is applied with cache()
    - _Requirements: 4.3_
  - [x] 10.4 Verify character-level variations


    - Ensure each character has unique rotation/position/scale

    - _Requirements: 4.4, 4.5_


  - [x] 10.5 Write property test for character variations



    - **Property 9: Character Variation Uniqueness**
    - **Validates: Requirements 4.4, 4.5**


- [x] 11. Implement Touch Optimization




  - [x] 11.1 Add pinch-to-zoom gesture handler


    - Smooth 60 FPS zoom on pinch gesture
    - _Requirements: 6.1_
  - [x] 11.2 Add two-finger pan gesture handler

    - Smooth 60 FPS pan on two-finger drag
    - _Requirements: 6.2_
  - [x] 11.3 Optimize touch event handling

    - Prevent default on canvas touches, debounce resize
    - _Requirements: 6.3, 6.4_
  - [x] 11.4 Add long-press context menu for text

    - Show edit options on long-press (500ms)
    - _Requirements: 6.5_

- [ ] 12. Final Checkpoint
  - Ensure all tests pass, ask the user if questions arise.
