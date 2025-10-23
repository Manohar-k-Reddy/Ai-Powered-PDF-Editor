# Implementation Plan

- [x] 1. Set up project structure and development environment




  - Create backend directory with FastAPI project structure (app/, models/, services/, api/)
  - Create frontend directory with React + TypeScript project using Vite
  - Configure Python virtual environment and install dependencies (fastapi, uvicorn, pymupdf, pillow, onnxruntime, aiofiles)
  - Configure Node.js project and install dependencies (react, konva, react-konva, axios, typescript)
  - Set up CORS configuration in FastAPI for local development
  - Create .gitignore files for both frontend and backend
  - _Requirements: 13.1, 13.2, 13.3, 13.4_

- [x] 2. Implement backend session management




  - [x] 2.1 Create SessionManager class with UUID generation


    - Implement create_session() method that generates UUID and creates temp directory structure
    - Implement get_session_path() method to return Path object for session directory
    - Implement cleanup_session() method to delete all files in session directory
    - Implement cleanup_old_sessions() method with 24-hour age check
    - _Requirements: 11.1, 11.2, 11.3, 11.4_
  - [x] 2.2 Create session cleanup background task


    - Implement FastAPI background task that runs every 5 minutes
    - Call cleanup_old_sessions() to remove expired sessions
    - Add logging for cleanup operations
    - _Requirements: 11.2, 11.4, 11.5_

- [x] 3. Implement PDF processing module





  - [x] 3.1 Create PDFProcessor class with PyMuPDF


    - Implement convert_pdf_to_images() method with 300 DPI conversion using pymupdf.Matrix
    - Save converted pages as PNG files in session pages/ directory
    - Return list of PageInfo objects with dimensions and URLs
    - _Requirements: 1.4, 2.1_
  - [x] 3.2 Implement thumbnail generation

    - Create generate_thumbnail() method that resizes to 150px width maintaining aspect ratio
    - Save thumbnails in session thumbnails/ directory
    - _Requirements: 2.2, 12.3_
  - [x] 3.3 Implement PDF compilation for export

    - Create compile_images_to_pdf() method that converts PNG images back to PDF
    - Append "_edited" suffix to original filename
    - Maintain original page dimensions
    - _Requirements: 10.3, 10.5_

- [x] 4. Implement file upload API endpoint





  - [x] 4.1 Create POST /api/upload endpoint


    - Accept multipart/form-data with file upload
    - Validate file type (PDF, JPG, PNG) using magic number check
    - Validate file size (10MB per page limit)
    - Create new session and save uploaded file
    - _Requirements: 1.1, 1.2, 1.3, 14.2, 14.4_

  - [x] 4.2 Process uploaded file and generate response




    - Call PDFProcessor to convert PDF to images or process image file
    - Generate thumbnails for all pages
    - Return UploadResponse with session_id, document_id, and page info
    - Display confirmation within 2 seconds


    - _Requirements: 1.5, 2.1, 2.2_
  - [x] 4.3 Implement error handling for upload





    - Return 413 status for files exceeding size limit
    - Return 415 status for unsupported file formats
    - Return 400 status for invalid requests
    - Include descriptive error messages
    - _Requirements: 14.1, 14.2, 14.4_

- [x] 5. Implement page serving API endpoints





  - [x] 5.1 Create GET /api/pages/{document_id}/{page_number} endpoint


    - Serve full-resolution PNG images (300 DPI)
    - Set Content-Type: image/png header
    - Return 404 if page not found
    - _Requirements: 2.3_
  - [x] 5.2 Create GET /api/thumbnails/{document_id}/{page_number} endpoint

    - Serve thumbnail PNG images (150px width)
    - Set Content-Type: image/png header
    - Return 404 if thumbnail not found
    - _Requirements: 2.1, 2.2_

- [x] 6. Implement AI inpainting service





  - [x] 6.1 Create InpaintingService class with ONNX Runtime


    - Initialize ONNX Runtime session with LaMa model
    - Use CPUExecutionProvider for inference
    - Load model once at application startup
    - _Requirements: 6.2, 12.4_
  - [x] 6.2 Implement image preprocessing


    - Create preprocess_image() method to resize and normalize input
    - Convert image and mask to NCHW format
    - Ensure mask is binary (white=inpaint, black=keep)
    - _Requirements: 6.1_
  - [x] 6.3 Implement inpainting inference


    - Create inpaint() method that runs model inference
    - Measure and return processing time
    - Target inference time under 4 seconds
    - _Requirements: 6.3, 12.4_
  - [x] 6.4 Implement output postprocessing


    - Create postprocess_output() method to denormalize and resize
    - Convert output back to uint8 format
    - Resize to original image dimensions
    - _Requirements: 6.4_

- [x] 7. Implement inpainting API endpoint





  - [x] 7.1 Create POST /api/inpaint endpoint


    - Accept InpaintRequest with document_id, page_number, and base64 mask_data
    - Decode base64 mask image
    - Load original page image from session directory
    - _Requirements: 6.1_
  - [x] 7.2 Process inpainting request


    - Call InpaintingService.inpaint() with image and mask
    - Save inpainted result to session inpainted/ directory
    - Return InpaintResponse with inpainted_image_url and processing_time
    - _Requirements: 6.2, 6.3, 6.4_
  - [x] 7.3 Implement error handling for inpainting


    - Return 500 status if inpainting fails
    - Display error message and preserve original image
    - Return 503 status if service is unavailable
    - _Requirements: 6.5, 14.3_

- [x] 8. Implement export API endpoint





  - [x] 8.1 Create POST /api/export endpoint


    - Accept ExportRequest with document_id and list of page image data
    - Decode base64 image data for each page
    - Save final images to temporary directory
    - _Requirements: 10.1, 10.2_


  - [x] 8.2 Compile and serve PDF


    - Call PDFProcessor.compile_images_to_pdf() to create final PDF
    - Return PDF file with Content-Disposition: attachment header
    - Complete export within 3 seconds
    - _Requirements: 10.3, 10.4, 10.5_

- [x] 9. Implement session cleanup endpoint





  - Create DELETE /api/session/{session_id} endpoint
  - Call SessionManager.cleanup_session() to remove files
  - Return count of files removed
  - _Requirements: 11.3_

- [x] 10. Create React application structure




  - [x] 10.1 Set up React app with TypeScript and Vite


    - Create src/ directory with components/, contexts/, hooks/, types/, utils/ subdirectories
    - Configure TypeScript with strict mode
    - Set up Axios instance with base URL configuration
    - _Requirements: 13.1, 13.2, 13.3_

  - [x] 10.2 Create data models and TypeScript interfaces

    - Define Document, Page, EraseMask, Stroke, TextElement interfaces
    - Define API request/response types
    - Define EditorState and HistoryEntry types
    - _Requirements: All requirements_

- [x] 11. Implement document upload component






  - [x] 11.1 Create DocumentUpload component UI

    - Create file input with drag-and-drop support
    - Display upload progress indicator
    - Show file validation errors
    - _Requirements: 1.1, 1.2, 1.3, 14.1, 14.2, 14.4_
  - [x] 11.2 Implement file upload logic


    - Validate file type and size on client side
    - Call POST /api/upload with FormData
    - Handle upload response and update application state
    - Display confirmation message within 2 seconds
    - _Requirements: 1.4, 1.5_

- [x] 12. Implement page navigation component





  - [x] 12.1 Create PageThumbnails component


    - Display thumbnail grid with page numbers
    - Highlight currently active page
    - Implement click handler to switch pages
    - _Requirements: 2.1, 2.4, 2.5_
  - [x] 12.2 Implement lazy loading for thumbnails

    - Load thumbnails progressively (500ms per thumbnail)
    - Display loading placeholders
    - _Requirements: 12.3_
  - [x] 12.3 Implement page switching


    - Load full-resolution page image when thumbnail clicked
    - Complete page load within 1 second
    - Update editor canvas with new page
    - _Requirements: 2.3_

- [x] 13. Implement Konva.js canvas editor





  - [x] 13.1 Create CanvasEditor component with Konva Stage


    - Set up Konva Stage with responsive sizing
    - Create 4 layers: Base Image, Erase Mask, Text, UI
    - Initialize stage with page image
    - _Requirements: 13.4_
  - [x] 13.2 Implement zoom and pan functionality


    - Add mouse wheel event handler for zoom (25% to 400%)
    - Implement zoom in 10% increments
    - Enable pan via drag when zoom > 100%
    - Display current zoom percentage in toolbar
    - Add "Fit to Screen" button
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [x] 13.3 Optimize canvas rendering performance


    - Implement debouncing for brush strokes
    - Target 30+ FPS during zoom/pan operations
    - Maintain 50ms max latency for brush rendering
    - _Requirements: 12.1, 12.2_

- [x] 14. Implement erase tool functionality





  - [x] 14.1 Create erase tool activation and UI

    - Add "Erase" button to toolbar
    - Display circular brush cursor that follows mouse
    - Create brush size slider (5-100px)
    - Display current brush size value
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 14.2 Implement brush stroke drawing

    - Handle mouse down/move/up events for drawing
    - Draw translucent red overlay on Erase Mask layer
    - Render strokes with anti-aliasing
    - Store stroke data in separate layer
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  - [x] 14.3 Implement erase mask generation

    - Create "Apply Erase" button in toolbar
    - Generate binary mask image from stroke data (white=erase, black=keep)
    - Convert mask to base64 for API transmission
    - _Requirements: 6.1_
  - [x] 14.4 Implement apply erase functionality

    - Call POST /api/inpaint with mask data
    - Display loading indicator during processing
    - Replace masked regions with inpainted result
    - Clear erase mask layer after successful inpainting
    - _Requirements: 6.2, 6.3, 6.4, 12.5_
  - [x] 14.5 Handle inpainting errors

    - Display error message if inpainting fails
    - Preserve original image on failure
    - Allow user to retry operation
    - _Requirements: 6.5, 14.3_

- [x] 15. Implement text tool functionality





  - [x] 15.1 Create text tool activation and placement


    - Add "Add Text" button to toolbar
    - Handle canvas click to create text box at click location
    - Display blinking cursor in text box
    - Focus keyboard input to active text box
    - Finalize text when clicking outside text box
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [x] 15.2 Implement text formatting controls


    - Create font selector dropdown with 5+ handwritten fonts
    - Create font size selector (8-72pt)
    - Create color picker for text color
    - Apply formatting changes within 200ms
    - Display current formatting in toolbar when text selected
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
  - [x] 15.3 Implement text positioning and manipulation


    - Display selection handles around selected text box
    - Enable drag-to-move functionality
    - Update position in real-time at 60 FPS
    - Constrain text box to page boundaries
    - Finalize position on mouse release
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 16. Implement undo/redo functionality





  - [x] 16.1 Create history management system

    - Implement history stack with 20 action limit
    - Store HistoryEntry objects for each action
    - Track current history index
    - _Requirements: 15.1_
  - [x] 16.2 Implement undo/redo operations


    - Create "Undo" button that reverts last action within 200ms
    - Create "Redo" button that reapplies undone action within 200ms
    - Disable buttons when no actions available
    - Support undo for erase strokes and text additions
    - _Requirements: 5.5, 15.2, 15.3, 15.4, 15.5_

- [x] 17. Implement toolbar component





  - Create Toolbar component with all control elements
  - Group controls logically (tools, formatting, actions)
  - Update toolbar state based on active tool and selection
  - Ensure responsive layout for different screen sizes
  - _Requirements: 4.1, 7.1, 8.1, 8.2, 8.3, 10.1, 15.1_

- [x] 18. Implement PDF export functionality





  - [x] 18.1 Create export button and flattening logic


    - Add "Export PDF" button to toolbar
    - Flatten all Konva layers into final image for each page
    - Convert flattened images to base64
    - _Requirements: 10.1, 10.2_

  - [x] 18.2 Call export API and trigger download

    - Call POST /api/export with all page data
    - Initiate browser download within 3 seconds
    - Display success message after download starts
    - _Requirements: 10.3, 10.4, 10.5_

- [x] 19. Implement error handling and user feedback





  - [x] 19.1 Create error display component


    - Create toast/notification component for error messages
    - Display error type and descriptive message
    - Add dismiss button for all errors
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_
  - [x] 19.2 Implement loading indicators


    - Display loading spinner for operations exceeding 1 second
    - Show progress for file upload
    - Show processing indicator during inpainting
    - _Requirements: 12.5_

- [x] 20. Implement browser compatibility checks





  - Create browser detection utility
  - Display compatibility warning for unsupported browsers
  - Test on Chrome 120+, Firefox 120+, Safari 17+
  - _Requirements: 13.1, 13.2, 13.3, 13.5_

- [x] 21. Set up development and build scripts





  - Configure backend startup script with Uvicorn
  - Configure frontend dev server with Vite
  - Create production build scripts for both frontend and backend
  - Set up environment variable configuration
  - _Requirements: All requirements_

- [ ]* 22. Create integration tests
  - [ ]* 22.1 Write end-to-end workflow tests
    - Test complete upload → edit → export workflow
    - Test multi-page document handling
    - Test error recovery scenarios
    - _Requirements: All requirements_
  - [ ]* 22.2 Write API integration tests
    - Test all API endpoints with FastAPI TestClient
    - Test session management and cleanup
    - Test concurrent requests
    - _Requirements: All requirements_

- [ ]* 23. Implement performance monitoring
  - [ ]* 23.1 Add logging to backend
    - Implement structured JSON logging
    - Log session operations and cleanup
    - Log inpainting processing times
    - Log API response times
    - _Requirements: 11.5, 12.4_
  - [ ]* 23.2 Add performance metrics tracking
    - Track upload success/failure rates
    - Track average inpainting time
    - Track export success rate
    - Monitor error rates by type
    - _Requirements: 12.1, 12.2, 12.3, 12.4_
