# Requirements Document: ScanScribe Bug Fixes & UI Enhancements V2

## Introduction

This specification addresses critical bugs in the ScanScribe editor and introduces UI/UX improvements based on user feedback and mockups. The primary issues include: inability to perform multiple inpainting operations on a single page, broken text tool functionality (deletion, undo/redo), and the need for better font categorization and UI modernization.

## Glossary

- **ScanScribe System**: The complete web application including frontend editor, backend API, and AI inpainting service
- **Editor Canvas**: The interactive web-based canvas interface where users perform document editing operations
- **Inpainting Session**: A single AI-powered content removal operation that processes marked regions
- **Text Element**: An individual text box added to the document canvas
- **History Stack**: The undo/redo mechanism that tracks user actions
- **Font Category**: Classification of fonts as either "Normal" (standard fonts) or "Handwritten" (script/cursive fonts)
- **Toolbar Panel**: The right-side control panel containing tool settings and formatting options

## Requirements

### Requirement 1: Multiple Inpainting Operations Per Page

**User Story:** As a user, I want to perform multiple erase and inpaint operations on the same page, so that I can remove multiple unwanted elements without limitations.

#### Acceptance Criteria

1. WHEN a user completes an inpainting operation, THE ScanScribe System SHALL preserve the inpainted result as the new base image
2. WHEN a user draws new erase strokes after a successful inpainting, THE Editor Canvas SHALL allow marking new regions on the updated image
3. WHEN a user clicks "Apply Erase" after a previous inpainting, THE Inpainting Service SHALL process the new mask on the current page state
4. THE ScanScribe System SHALL maintain a history of all inpainting operations performed on a page
5. WHEN switching between pages, THE ScanScribe System SHALL preserve all inpainting results for each page independently

### Requirement 2: Text Element Deletion

**User Story:** As a user, I want to delete text elements I've added, so that I can remove mistakes or unwanted text boxes.

#### Acceptance Criteria

1. WHEN a user selects a text element, THE Toolbar SHALL display a "Delete" button
2. WHEN a user clicks the "Delete" button, THE Editor Canvas SHALL remove the selected text element immediately
3. WHEN a user presses the Delete key while a text element is selected, THE Editor Canvas SHALL remove that text element
4. WHEN a user presses the Backspace key while a text element is selected, THE Editor Canvas SHALL remove that text element
5. THE ScanScribe System SHALL add text deletion to the undo history stack

### Requirement 3: Text Tool Undo/Redo Functionality

**User Story:** As a user, I want undo and redo to work correctly with text operations, so that I can easily revert or reapply text changes.

#### Acceptance Criteria

1. WHEN a user adds a new text element, THE ScanScribe System SHALL record this action in the history stack
2. WHEN a user clicks "Undo" after adding text, THE Editor Canvas SHALL remove the most recently added text element
3. WHEN a user clicks "Redo" after undoing text addition, THE Editor Canvas SHALL restore the removed text element
4. WHEN a user modifies text content, THE ScanScribe System SHALL record the change in the history stack
5. WHEN a user moves or transforms a text element, THE ScanScribe System SHALL record the position change in the history stack
6. WHEN a user deletes a text element, THE ScanScribe System SHALL record the deletion in the history stack
7. WHEN a user clicks "Undo" after deleting text, THE Editor Canvas SHALL restore the deleted text element
8. THE ScanScribe System SHALL support undo/redo for text formatting changes (font, size, color)

### Requirement 4: Keyboard Shortcuts for Text Operations

**User Story:** As a user, I want to use keyboard shortcuts for common text operations, so that I can work more efficiently.

#### Acceptance Criteria

1. WHEN a user presses Ctrl+Z (or Cmd+Z on Mac), THE ScanScribe System SHALL perform an undo operation
2. WHEN a user presses Ctrl+Y (or Cmd+Shift+Z on Mac), THE ScanScribe System SHALL perform a redo operation
3. WHEN a user presses Delete or Backspace with a text element selected, THE Editor Canvas SHALL delete that text element
4. WHEN a user presses Escape while editing text, THE Editor Canvas SHALL deselect the text element
5. THE ScanScribe System SHALL prevent keyboard shortcuts from interfering with text input when editing

### Requirement 5: Mosaic Pattern for Erase Brush

**User Story:** As a user, I want to see a mosaic/checkerboard pattern when marking areas to erase, so that I have clear visual feedback about what will be removed.

#### Acceptance Criteria

1. WHEN a user draws with the erase tool, THE Editor Canvas SHALL display a black and gray checkerboard pattern along the brush path
2. THE checkerboard pattern SHALL use 4-pixel squares alternating between black and gray colors
3. THE checkerboard pattern SHALL replace the current red translucent overlay
4. THE Editor Canvas SHALL render the checkerboard pattern with minimal CPU overhead
5. THE checkerboard pattern SHALL clearly indicate regions marked for AI inpainting

### Requirement 6: Font Categorization

**User Story:** As a user, I want fonts organized into "Normal" and "Handwritten" categories, so that I can easily find the appropriate font style for my document.

#### Acceptance Criteria

1. THE Toolbar SHALL display font options in two distinct sections: "Normal Fonts" and "Handwritten Fonts"
2. THE "Normal Fonts" section SHALL include at least 5 standard serif and sans-serif fonts
3. THE "Handwritten Fonts" section SHALL include at least 6 script and cursive fonts
4. WHEN a user selects a font category, THE Toolbar SHALL display only fonts from that category
5. THE ScanScribe System SHALL clearly label each font category with a heading

### Requirement 7: Enhanced Text Formatting Toolbar

**User Story:** As a user, I want a comprehensive text formatting toolbar with visual controls, so that I can format text like in modern document editors.

#### Acceptance Criteria

1. THE Toolbar SHALL display formatting buttons for Bold, Italic, and Underline text styles
2. THE Toolbar SHALL display text alignment buttons (Left, Center, Right)
3. THE Toolbar SHALL display a font family dropdown with categorized fonts
4. THE Toolbar SHALL display a font size selector with common sizes
5. THE Toolbar SHALL display a color picker for text color selection
6. WHEN a user selects a text element, THE Toolbar SHALL highlight the current formatting options
7. WHEN a user changes formatting, THE Editor Canvas SHALL apply changes within 200 milliseconds

### Requirement 8: Modernized UI Layout

**User Story:** As a user, I want a clean, modern interface layout, so that the editor is intuitive and visually appealing.

#### Acceptance Criteria

1. THE ScanScribe System SHALL display a left sidebar for document pages and thumbnails
2. THE ScanScribe System SHALL display a right sidebar (Toolbar) for tool settings and formatting
3. THE ScanScribe System SHALL display the canvas editor in the center area
4. THE ScanScribe System SHALL use a consistent color scheme with teal/turquoise accent colors
5. THE ScanScribe System SHALL display tool sections with clear headings and visual separation
6. THE Toolbar SHALL group related controls together (Text Settings, Brush Settings, History)
7. THE ScanScribe System SHALL use modern, rounded buttons with hover effects

### Requirement 9: Brush Settings Panel

**User Story:** As a user, I want a dedicated brush settings panel with visual feedback, so that I can precisely control the erase tool.

#### Acceptance Criteria

1. THE Toolbar SHALL display a "Brush Settings" section when the erase tool is active
2. THE Brush Settings SHALL include a font family dropdown for brush style selection (e.g., "Handwritten Script")
3. THE Brush Settings SHALL include a size slider with numeric value display
4. THE Brush Settings SHALL include a color picker showing recent colors
5. THE Brush Settings SHALL display a visual preview of the current brush settings
6. WHEN a user adjusts brush size, THE Editor Canvas SHALL update the brush cursor within 100 milliseconds

### Requirement 10: History Panel with Action List

**User Story:** As a user, I want to see a list of my recent actions, so that I can understand what will be undone or redone.

#### Acceptance Criteria

1. THE Toolbar SHALL display a "History" section showing recent actions
2. THE History section SHALL list the last 5 actions with timestamps (e.g., "Added text: 'Project...' 1 min ago")
3. THE History section SHALL display action types (Added text, Brush Stroke, Erased content, etc.)
4. THE History section SHALL include Undo and Redo buttons with icons
5. WHEN a user hovers over an action, THE History section SHALL highlight that action

### Requirement 11: Export Panel Enhancement

**User Story:** As a user, I want a clear export section with progress feedback, so that I know when my document is ready to download.

#### Acceptance Criteria

1. THE Toolbar SHALL display an "Export" section at the bottom
2. THE Export section SHALL include a prominent "Export PDF" button with an icon
3. WHEN export is in progress, THE Export button SHALL display a progress indicator
4. WHEN export completes, THE ScanScribe System SHALL display a success message
5. THE Export button SHALL be disabled when no document is loaded

### Requirement 12: Text Element Selection Improvements

**User Story:** As a user, I want better visual feedback when selecting and editing text, so that I know which text element is active.

#### Acceptance Criteria

1. WHEN a user selects a text element, THE Editor Canvas SHALL display a blue selection border
2. WHEN a user hovers over a text element, THE Editor Canvas SHALL display a subtle highlight
3. WHEN a user is editing text, THE Editor Canvas SHALL display a blinking cursor
4. WHEN a user clicks outside a text element, THE Editor Canvas SHALL deselect the text
5. THE Editor Canvas SHALL display transformation handles (resize, rotate) when text is selected

### Requirement 13: Improved Error Handling for Inpainting

**User Story:** As a user, I want clear error messages when inpainting fails, so that I understand what went wrong and how to fix it.

#### Acceptance Criteria

1. WHEN inpainting fails due to network error, THE ScanScribe System SHALL display "Network error. Please check your connection."
2. WHEN inpainting fails due to server error, THE ScanScribe System SHALL display "Inpainting failed. Please try again."
3. WHEN inpainting fails due to invalid mask, THE ScanScribe System SHALL display "Invalid erase area. Please draw on the document."
4. WHEN inpainting is in progress, THE ScanScribe System SHALL display a loading overlay with progress message
5. THE ScanScribe System SHALL preserve the current page state when inpainting fails

### Requirement 14: Page State Persistence

**User Story:** As a user, I want my edits to persist when switching between pages, so that I don't lose my work.

#### Acceptance Criteria

1. WHEN a user switches to a different page, THE ScanScribe System SHALL save the current page state
2. WHEN a user returns to a previously edited page, THE Editor Canvas SHALL restore all text elements
3. WHEN a user returns to a previously edited page, THE Editor Canvas SHALL restore the inpainted image state
4. THE ScanScribe System SHALL maintain separate history stacks for each page
5. WHEN exporting, THE ScanScribe System SHALL include all edits from all pages

### Requirement 15: Highlight Tool Addition

**User Story:** As a user, I want a highlight tool to mark important areas, so that I can annotate documents without erasing content.

#### Acceptance Criteria

1. THE Toolbar SHALL include a "Highlight" button in the Tools section
2. WHEN a user clicks "Highlight", THE Editor Canvas SHALL activate highlight mode
3. WHILE highlight mode is active, THE Editor Canvas SHALL draw semi-transparent colored strokes
4. THE Toolbar SHALL display a color picker for highlight color selection
5. THE ScanScribe System SHALL preserve highlight strokes when exporting

### Requirement 16: Text Settings Panel Organization

**User Story:** As a user, I want text formatting controls organized logically, so that I can quickly find the options I need.

#### Acceptance Criteria

1. THE Toolbar SHALL display "Text Settings" as a collapsible section header
2. THE Text Settings SHALL include a "Highlight" button for text highlighting
3. THE Text Settings SHALL include an "Add Text" button with a plus icon
4. THE Text Settings SHALL include formatting buttons (B, I, U) in a horizontal row
5. THE Text Settings SHALL include alignment buttons in a horizontal row
6. THE Text Settings SHALL display font and color selectors below formatting buttons

