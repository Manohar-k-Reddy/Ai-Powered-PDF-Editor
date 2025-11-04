# Implementation Plan: ScanScribe Bug Fixes & UI Enhancements V2

## Status Summary
**Completed:** Tasks 1-5 (Core bug fixes complete)

**Essential Remaining:** Tasks 6-8, 11, 14 (Font categorization, text formatting, UI styling, page state persistence)

**Optional Features:** Tasks 9-10, 12-13, 15 (Brush settings enhancements, history panel, selection feedback, highlight tool)

**Testing (Optional):** Tasks 16-17 (Unit and integration tests)

**Note:** Core functionality is working. Focus on essential tasks first, then optional features if desired.

---

- [x] 1. Replace red overlay with checkerboard mosaic pattern






  - [x] 1.1 Create checkerboard pattern generator

    - Create createCheckerboardPattern function that generates 8x8px canvas
    - Draw 4px black squares at (0,0) and (4,4)
    - Draw 4px gray (#808080) squares at (4,0) and (0,4)
    - Return canvas element for use as pattern
    - _Requirements: 5.1, 5.2, 5.3_
  

  - [x] 1.2 Initialize pattern in CanvasEditor

    - Add checkerboardPattern state to store pattern canvas
    - Call createCheckerboardPattern in useEffect on component mount
    - Store pattern in state for reuse
    - _Requirements: 5.1, 5.4_
  
  - [x] 1.3 Update stroke rendering to use pattern


    - Replace stroke="rgba(255, 0, 0, 0.5)" with fillPatternImage={checkerboardPattern}
    - Update both completed strokes and current drawing stroke
    - Remove red color references
    - Test pattern visibility on different backgrounds
    - _Requirements: 5.1, 5.2, 5.3, 5.5_

- [x] 2. Fix multiple inpainting operations per page





  - [x] 2.1 Update CanvasEditor state management for inpainting


    - Add `inpaintingHistory` state array to track all inpainting operations
    - Add `baseImageUrl` state to track current base image after inpainting
    - Add `hasUnappliedStrokes` boolean state
    - _Requirements: 1.1, 1.2, 1.3_
  
  - [x] 2.2 Modify handleApplyErase function


    - After successful inpainting, update `baseImageUrl` to the new inpainted image URL
    - Store inpainting operation details in `inpaintingHistory` array
    - Clear strokes array but preserve text elements
    - Update page state with new image URL
    - Do NOT clear history stack - only clear strokes
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  
  - [x] 2.3 Update page image loading logic


    - Load inpainted image as new base image after successful operation
    - Allow new strokes to be drawn on updated image
    - Ensure subsequent inpainting operations use current base image
    - _Requirements: 1.2, 1.3_
  
  - [x] 2.4 Add inpainting history tracking


    - Create InpaintingOperation interface with id, timestamp, originalImageUrl, resultImageUrl, maskData
    - Store each operation in history array
    - Display inpainting count in UI (optional)
    - _Requirements: 1.4_

- [x] 3. Implement text element deletion functionality






  - [x] 3.1 Add delete button to Toolbar

    - Show "Delete Text" button when a text element is selected
    - Add trash icon to button
    - Call handleDeleteText function on click
    - _Requirements: 2.1_
  


  - [x] 3.2 Create handleDeleteText function

    - Remove text element from textElements array by id
    - Clear selectedTextId and editingTextId states
    - Add deletion to history stack with proper snapshot
    - _Requirements: 2.1, 2.5_

  
  - [x] 3.3 Add keyboard shortcuts for deletion

    - Listen for Delete key press when text is selected
    - Listen for Backspace key press when text is selected
    - Prevent deletion when actively editing text content
    - Call handleDeleteText when shortcuts are triggered
    - _Requirements: 2.3, 2.4_
  

  - [x] 3.4 Update keyboard event handler

    - Distinguish between text editing mode and text selection mode
    - Only trigger deletion shortcuts when text is selected but not being edited
    - Prevent shortcuts from interfering with text input
    - _Requirements: 2.3, 2.4, 4.3, 4.5_

- [x] 4. Fix undo/redo functionality for text operations





  - [x] 4.1 Fix history snapshot mechanism


    - Ensure all addHistoryEntry calls include complete snapshot with strokes AND textElements
    - Deep clone snapshot data to prevent reference issues
    - Validate snapshot data before adding to history
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_
  
  - [x] 4.2 Update useHistory hook


    - Fix undo function to properly restore previous snapshot
    - Fix redo function to properly restore next snapshot
    - Ensure snapshot array stays in sync with history array
    - Handle edge cases (empty history, first/last action)
    - _Requirements: 3.2, 3.3_
  
  - [x] 4.3 Add history tracking for all text operations


    - Track text addition with snapshot
    - Track text deletion with snapshot
    - Track text content changes with snapshot
    - Track text position/transform changes with snapshot
    - Track text formatting changes with snapshot
    - _Requirements: 3.1, 3.4, 3.5, 3.6, 3.7, 3.8_
  
  - [x] 4.4 Update handleUndo and handleRedo in CanvasEditor


    - Apply returned snapshot to both strokes and textElements states
    - Handle null returns gracefully
    - Update UI to reflect restored state
    - _Requirements: 3.2, 3.3_

- [x] 5. Implement keyboard shortcuts for common operations




  - [x] 5.1 Add global keyboard shortcut handler

    - Create handleKeyboardShortcuts function
    - Listen for Ctrl+Z / Cmd+Z for undo
    - Listen for Ctrl+Y / Cmd+Shift+Z for redo
    - Listen for Escape to deselect text
    - Prevent shortcuts when editing text content
    - _Requirements: 4.1, 4.2, 4.4, 4.5_
  

  - [x] 5.2 Register keyboard event listeners
    - Add window keydown event listener in useEffect
    - Clean up listener on component unmount
    - Check editingTextId state before handling shortcuts
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

- [x] 6. Implement font categorization in Toolbar






  - [x] 6.1 Create font category constants

    - Define NORMAL_FONTS array with Arial, Times New Roman, Georgia, Helvetica, Verdana
    - Define HANDWRITTEN_FONTS array with Caveat, Indie Flower, Permanent Marker, Shadows Into Light, Kalam, Patrick Hand
    - Add to constants.ts or create new fonts.ts file
    - _Requirements: 6.1, 6.2, 6.3_
  

  - [x] 6.2 Update font selector in Toolbar

    - Replace single select with optgroup structure in Toolbar.tsx
    - Add "Normal Fonts" optgroup with normal fonts
    - Add "Handwritten Fonts" optgroup with handwritten fonts
    - Style optgroup labels with bold text
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 7. Enhance text formatting controls in Toolbar





  - [x] 7.1 Add text formatting buttons to Toolbar


    - Add Bold (B), Italic (I), and Underline (U) buttons in Text Settings section
    - Style as icon buttons in horizontal row
    - Add toggle state styling (active/inactive)
    - Wire up to handleTextFormattingChange function
    - _Requirements: 7.1, 7.7_
  
  - [x] 7.2 Add text alignment buttons to Toolbar


    - Add Align Left, Center, and Right buttons with icons
    - Style as icon buttons in horizontal row
    - Add toggle state styling
    - Wire up to handleTextFormattingChange function
    - _Requirements: 7.2, 7.7_
  
  - [x] 7.3 Update Toolbar interface to accept new props


    - Add selectedTextId prop to ToolbarProps interface
    - Add onDeleteText prop to ToolbarProps interface
    - Add selectedTextFormatting prop to show current formatting state
    - Update CanvasEditor to pass these props to Toolbar
    - _Requirements: 7.6, 7.7_
  
  - [x] 7.4 Add Delete Text button to Toolbar


    - Show "Delete Text" button when selectedTextId is not null
    - Add trash icon to button
    - Call onDeleteText when clicked
    - _Requirements: 2.1_
  
  - [x] 7.5 Enhance color picker in Toolbar


    - Display color swatches for quick selection (red, blue, teal, gray, black)
    - Keep existing color input as full color picker
    - Show "Recent" colors section below swatches
    - Track last 5 used colors in component state
    - _Requirements: 7.5, 7.7_
  
  - [x] 7.6 Update Toolbar to show current formatting state


    - Highlight active formatting buttons when text is selected
    - Display current font, size, color, and formatting in controls
    - Update controls when selection changes using selectedTextFormatting prop
    - _Requirements: 7.6_

- [x] 8. Modernize UI layout and styling







  - [x] 8.1 Apply modern color scheme to Toolbar.css

    - Update primary color from blue (#0d6efd) to teal/turquoise (#4FD1C5)
    - Update hover color to darker teal (#38B2AC)
    - Use light gray (#F7FAFC) for section backgrounds
    - Use dark gray (#2D3748) for text
    - Use light borders (#E2E8F0) between sections
    - Update all button colors to use teal theme
    - _Requirements: 8.4, 8.7_

  
  - [x] 8.2 Update toolbar section styling in Toolbar.css

    - Increase border-radius on buttons from 6px to 8px
    - Add more prominent section separators
    - Ensure toolbar-section-title uses uppercase and bold styling
    - Add better spacing between sections
    - _Requirements: 8.5, 8.6, 8.7_
  

  - [x] 8.3 Update page thumbnails styling in PageThumbnails.css

    - Style page thumbnails with rounded corners (8px)
    - Add hover effect on thumbnails (scale or shadow)
    - Highlight active page with teal border (#4FD1C5) instead of blue
    - Ensure page numbers are visible below thumbnails
    - _Requirements: 8.1_

- [x] 9. Enhance Export panel styling




  - [x] 9.1 Update Export section styling in Toolbar.css


    - Update "Export PDF" button background from blue (#0d6efd) to teal (#4FD1C5)
    - Update hover color to darker teal (#38B2AC)
    - Increase border-radius from 6px to 8px
    - Ensure button is full-width
    - Verify disabled styling uses appropriate gray
    - _Requirements: 11.1, 11.2, 11.5_

- [x] 10. Implement page state persistence




  - [x] 10.1 Create PageState interface


    - Define interface with pageNumber, imageUrl, textElements, strokes, inpaintingHistory, historyStack, historyIndex
    - Add to types/editor.ts
    - _Requirements: 14.1, 14.2, 14.3, 14.4_
  
  - [x] 10.2 Add page state management to App.tsx


    - Add pageStates Map<number, PageState> to App component state
    - Create savePageState function to store current page state
    - Create loadPageState function to retrieve saved page state
    - Pass these functions to CanvasEditor via props
    - Update CanvasEditorProps interface to include these functions
    - _Requirements: 14.1, 14.2_
  
  - [x] 10.3 Save page state when switching pages in CanvasEditor


    - Add useEffect cleanup function that saves state when page changes
    - Save baseImageUrl, textElements, strokes, inpaintingHistory, history, historyIndex
    - Call savePageState function passed from App
    - _Requirements: 14.1, 14.2_
  
  - [x] 10.4 Restore page state when loading page in CanvasEditor


    - Add useEffect that loads state when page.pageNumber changes
    - Call loadPageState function passed from App
    - Restore baseImageUrl, textElements, strokes, inpaintingHistory if saved state exists
    - Restore history stack using setInitialState or new restoreHistory function in useHistory hook
    - Initialize with default state if no saved state exists
    - _Requirements: 14.2, 14.3, 14.4_
  
  - [x] 10.5 Update export to use all page states


    - Modify handleExport in App.tsx to check pageStates Map
    - For each page, use saved baseImageUrl if available (for inpainted images)
    - Use saved textElements if available
    - Flatten and export all pages with their complete edits
    - _Requirements: 14.5_

---

## Optional Features (Not Essential for Core Functionality)

- [ ]* 11. Implement Brush Settings panel enhancements (optional)
  - [ ]* 11.1 Add brush style selector to Toolbar
    - Add dropdown with options: "Handwritten Script", "Round", "Square"
    - Style as modern dropdown matching the design
    - Position in Brush Settings section (currently shows when erase tool is active)
    - Store brush style in state (currently not implemented)
    - _Requirements: 9.2_
  
  - [ ]* 11.2 Add brush color picker with swatches
    - Display color swatches (red, blue, teal, gray, black) in Brush Settings
    - Add "+" button to open full color picker
    - Show "Recent" colors section below swatches
    - Track last 3-5 used colors in component state
    - Note: This is for future brush color feature (currently erase uses checkerboard pattern)
    - _Requirements: 9.4_

- [ ]* 12. Implement History panel with action list (optional - overkill)
  - [ ]* 12.1 Add description field to HistoryEntry interface
    - Update HistoryEntry in types/editor.ts to include description: string
    - _Requirements: 10.2, 10.3_
  
  - [ ]* 12.2 Create action description generator utility
    - Create generateActionDescription function in utils/history.ts
    - Generate readable descriptions for each action type
    - For text: "Added text: '[first 20 chars]...'"
    - For erase: "Brush Stroke"
    - For delete: "Deleted text"
    - For inpaint: "Erased content"
    - _Requirements: 10.2, 10.3_
  
  - [ ]* 12.3 Update history tracking to include descriptions
    - Modify all addHistoryEntry calls in CanvasEditor to include description
    - Use generateActionDescription to create descriptions
    - _Requirements: 10.2, 10.3_
  
  - [ ]* 12.4 Add History section to Toolbar
    - Create "History" section with title
    - Display undo/redo buttons horizontally at top
    - Display last 5 actions below buttons
    - Show action description and relative timestamp (e.g., "1 min ago")
    - Add hover effect to highlight items
    - Style to match screenshot
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_
  
  - **Note:** Keep the existing undo/redo buttons in the History section, just skip the action list below them

- [ ]* 13. Improve text element selection visual feedback (optional - not in screenshot)
  - [ ]* 13.1 Add selection border styling to text elements
    - Add stroke property to Text component when selected
    - Use 2px solid border with teal color (#4FD1C5)
    - Add shadow effect for depth
    - _Requirements: 12.1_
  
  - [ ]* 13.2 Add hover effect for text elements
    - Add onMouseEnter/onMouseLeave handlers to Text components
    - Show subtle highlight when hovering (light teal background with low opacity)
    - Only show when text tool is active
    - _Requirements: 12.2_
  
  - [ ]* 13.3 Update transformer styling
    - Customize Transformer component with teal color for handles
    - Make handles slightly larger (anchorSize prop)
    - Ensure rotation handle is visible above text
    - _Requirements: 12.5_

- [ ]* 14. Enhance error handling for inpainting (optional - already working)
  - [ ]* 14.1 Review and improve error messages in CanvasEditor
    - Verify "Network error. Please check your connection." shows for network failures
    - Verify "Inpainting failed. Please try again." shows for server errors
    - Add "Invalid erase area. Please draw on the document." for invalid masks
    - Ensure strokes are preserved on error (already implemented)
    - _Requirements: 13.1, 13.2, 13.3, 13.5_
  
  - [ ]* 14.2 Enhance loading overlay
    - Verify loading spinner shows "Applying AI inpainting..." message
    - Add progress percentage if API provides it
    - Ensure overlay is centered on canvas
    - _Requirements: 13.4_

- [ ]* 15. Add Highlight tool (optional new feature)
  - [ ]* 15.1 Update ToolType to include 'highlight'
    - Add 'highlight' to ToolType union in types/editor.ts
    - Update currentTool state to support highlight mode
    - _Requirements: 15.1, 15.2_
  
  - [ ]* 15.2 Add Highlight button to Toolbar
    - Add button in Tools section alongside Erase and Add Text
    - Use highlighter icon (SVG)
    - Style consistently with other tool buttons
    - Wire up to onToolChange handler
    - _Requirements: 15.1, 16.2_
  
  - [ ]* 15.3 Implement highlight drawing mode in CanvasEditor
    - Create highlight stroke type with color and opacity properties
    - Draw semi-transparent colored strokes (yellow default, 0.3 opacity)
    - Store highlight strokes separately from erase strokes in state
    - Add highlight strokes to history tracking
    - _Requirements: 15.2, 15.3_
  
  - [ ]* 15.4 Add Highlight Settings section to Toolbar
    - Show "Highlight Settings" section when highlight tool is active
    - Add color picker with preset highlight colors (yellow, green, pink, blue)
    - Use same color swatch UI pattern as planned for brush settings
    - Add opacity slider (20-80% range)
    - _Requirements: 15.4_
  
  - [ ]* 15.5 Render highlight strokes on canvas
    - Add highlight layer between base image and text layers
    - Render highlight strokes with semi-transparent color
    - Use Line component with stroke and opacity properties
    - Ensure highlights don't interfere with text selection
    - _Requirements: 15.2, 15.3_
  
  - [ ]* 15.6 Preserve highlights in export
    - Update getFlattenedImage function to include highlight layer
    - Render highlights below text layer but above base image
    - Ensure opacity is preserved in export
    - _Requirements: 15.5_

---

## Testing Tasks (Optional)

- [ ]* 16. Write unit tests for bug fixes
  - [ ]* 16.1 Test checkerboard pattern rendering
    - Test pattern generation creates correct 8x8px canvas
    - Verify black and gray squares are in correct positions
    - Test pattern is applied to strokes correctly
    - _Requirements: 5.1, 5.2, 5.3_
  
  - [ ]* 16.2 Test multiple inpainting operations
    - Test sequential inpainting on same page
    - Verify base image updates correctly
    - Test inpainting history tracking
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  
  - [ ]* 16.3 Test text deletion functionality
    - Test delete button click
    - Test Delete key press
    - Test Backspace key press
    - Verify history tracking
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  
  - [ ]* 16.4 Test undo/redo for text operations
    - Test undo after text addition
    - Test undo after text deletion
    - Test undo after text modification
    - Test redo for all operations
    - Verify state restoration
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_
  
  - [ ]* 16.5 Test keyboard shortcuts
    - Test Ctrl+Z / Cmd+Z for undo
    - Test Ctrl+Y / Cmd+Shift+Z for redo
    - Test Delete/Backspace for text deletion
    - Test Escape for deselection
    - Verify shortcuts don't interfere with text editing
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  
  - [ ]* 16.6 Test page state persistence
    - Test state saving on page switch
    - Test state restoration on page return
    - Test independent history per page
    - _Requirements: 13.1, 13.2, 13.3, 13.4_

- [ ]* 17. Write integration tests for complete workflows
  - [ ]* 17.1 Test complete editing workflow
    - Upload document
    - Perform multiple inpainting operations
    - Add multiple text elements
    - Delete some text elements
    - Test undo/redo throughout
    - Switch pages and verify persistence
    - Export final document
    - _Requirements: All requirements_
  
  - [ ]* 17.2 Test error recovery
    - Test inpainting failure handling
    - Verify state preservation on error
    - Test retry after error
    - _Requirements: 12.1, 12.2, 12.3, 12.5_
