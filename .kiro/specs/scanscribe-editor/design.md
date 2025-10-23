# Design Document: ScanScribe V1.0

## Overview

ScanScribe is a web-based application that enables users to erase unwanted content from scanned PDF documents using AI-powered inpainting and add new text with handwritten-style fonts. The system consists of three main components:

1. **Frontend Editor**: React + Konva.js canvas-based interface
2. **Backend API**: FastAPI service for PDF processing and orchestration
3. **AI Inpainting Service**: LaMa model for content removal and background restoration

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         Web Browser                              │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │              React Application (Frontend)                   │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌─────────────────┐  │ │
│  │  │   Document   │  │    Canvas    │  │   Toolbar       │  │ │
│  │  │   Upload     │  │   Editor     │  │   Controls      │  │ │
│  │  │   Component  │  │  (Konva.js)  │  │                 │  │ │
│  │  └──────────────┘  └──────────────┘  └─────────────────┘  │ │
│  └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP/REST API
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Backend Server (FastAPI)                      │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │                      API Endpoints                          │ │
│  │  /upload  /pages  /inpaint  /export  /session              │ │
│  └────────────────────────────────────────────────────────────┘ │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │                   Business Logic Layer                      │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌─────────────────┐  │ │
│  │  │ PDF Handler  │  │   Session    │  │  Export         │  │ │
│  │  │ (PyMuPDF)    │  │   Manager    │  │  Manager        │  │ │
│  │  └──────────────┘  └──────────────┘  └─────────────────┘  │ │
│  └────────────────────────────────────────────────────────────┘ │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │                  Temporary File Storage                     │ │
│  │              /tmp/scanscribe/{session_id}/                  │ │
│  └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ Internal API
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│              AI Inpainting Service (LaMa Model)                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │                    Model Inference                          │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌─────────────────┐  │ │
│  │  │ Image        │  │  LaMa Model  │  │  Post-          │  │ │
│  │  │ Preprocessing│  │  (ONNX)      │  │  processing     │  │ │
│  │  └──────────────┘  └──────────────┘  └─────────────────┘  │ │
│  └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### Technology Stack

**Frontend:**
- React 18+ (UI framework)
- Konva.js + react-konva (Canvas manipulation)
- TypeScript (Type safety)
- Axios (HTTP client)
- React Context API (State management)

**Backend:**
- FastAPI (Python web framework)
- PyMuPDF (PDF processing)
- Pillow (Image manipulation)
- ONNX Runtime (Model inference)
- aiofiles (Async file operations)

**AI Model:**
- LaMa (Large Mask Inpainting)
- ONNX format for deployment
- CPU-optimized inference

## Component Design

### 1. Frontend Components

#### 1.1 Document Upload Component

**Responsibilities:**
- Accept PDF, JPG, PNG files up to 10MB per page
- Validate file types and sizes
- Display upload progress
- Trigger PDF-to-PNG conversion

**Key Functions:**
```typescript
interface UploadComponentProps {
  onUploadComplete: (documentId: string, pages: PageInfo[]) => void;
  onError: (error: Error) => void;
}

interface PageInfo {
  pageNumber: number;
  imageUrl: string;
  width: number;
  height: number;
}
```

#### 1.2 Canvas Editor Component (Konva.js)

**Layer Structure:**
```
Stage (Konva.Stage)
  └─ Layer 1: Base Image Layer
       └─ Image (original page)
  └─ Layer 2: Erase Mask Layer
       └─ Line objects (red translucent strokes)
  └─ Layer 3: Text Layer
       └─ Text objects (editable text boxes)
  └─ Layer 4: UI Layer
       └─ Transformer (selection handles)
```

**Key Features:**
- Zoom: 25% to 400% with mouse wheel/pinch
- Pan: Drag when zoomed > 100%
- Brush tool: Circular cursor, adjustable 5-100px
- Text tool: Click-to-place, drag-to-reposition
- Undo/Redo: History stack (20 actions)

**State Management:**
```typescript
interface EditorState {
  currentTool: 'erase' | 'text' | 'select';
  brushSize: number;
  zoom: number;
  panOffset: { x: number; y: number };
  history: HistoryEntry[];
  historyIndex: number;
}

interface HistoryEntry {
  type: 'erase' | 'text' | 'delete';
  data: any;
  timestamp: number;
}
```

#### 1.3 Toolbar Component

**Controls:**
- Tool selection (Erase, Add Text, Select)
- Brush size slider (5-100px)
- Font selector (5+ handwritten fonts)
- Font size selector (8-72pt)
- Color picker
- Zoom controls (Fit to Screen, +, -)
- Undo/Redo buttons
- Apply Erase button
- Export PDF button

### 2. Backend API Design

#### 2.1 API Endpoints

**POST /api/upload**
```python
Request:
  - file: UploadFile (multipart/form-data)
  
Response:
  {
    "session_id": "uuid",
    "document_id": "uuid",
    "pages": [
      {
        "page_number": 1,
        "image_url": "/api/pages/{document_id}/1",
        "thumbnail_url": "/api/thumbnails/{document_id}/1",
        "width": 2480,
        "height": 3508
      }
    ]
  }
```

**GET /api/pages/{document_id}/{page_number}**
```python
Response:
  - PNG image (300 DPI)
  - Content-Type: image/png
```

**GET /api/thumbnails/{document_id}/{page_number}**
```python
Response:
  - PNG image (150px width)
  - Content-Type: image/png
```

**POST /api/inpaint**
```python
Request:
  {
    "document_id": "uuid",
    "page_number": 1,
    "mask_data": "base64_encoded_mask_image"
  }
  
Response:
  {
    "inpainted_image_url": "/api/pages/{document_id}/1/inpainted",
    "processing_time": 3.2
  }
```

**POST /api/export**
```python
Request:
  {
    "document_id": "uuid",
    "pages": [
      {
        "page_number": 1,
        "image_data": "base64_encoded_final_image"
      }
    ]
  }
  
Response:
  - PDF file download
  - Content-Type: application/pdf
  - Content-Disposition: attachment; filename="document_edited.pdf"
```

**DELETE /api/session/{session_id}**
```python
Response:
  {
    "deleted": true,
    "files_removed": 15
  }
```

#### 2.2 PDF Processing Module (PyMuPDF)

**Key Functions:**
```python
class PDFProcessor:
    def convert_pdf_to_images(
        self, 
        pdf_path: str, 
        output_dir: str,
        dpi: int = 300
    ) -> List[PageInfo]:
        """Convert PDF pages to PNG images at specified DPI."""
        
    def generate_thumbnail(
        self,
        image_path: str,
        max_width: int = 150
    ) -> str:
        """Generate thumbnail maintaining aspect ratio."""
        
    def compile_images_to_pdf(
        self,
        image_paths: List[str],
        output_path: str,
        original_filename: str
    ) -> str:
        """Compile edited images back into PDF."""
```

**Implementation Details:**
- Use `pymupdf.Matrix(300/72, 300/72)` for 300 DPI conversion
- Store images as PNG to preserve quality
- Maintain original page dimensions
- Add "_edited" suffix to output filename

#### 2.3 Session Management

**Session Lifecycle:**
```python
class SessionManager:
    def create_session(self) -> str:
        """Create new session with UUID and temp directory."""
        
    def get_session_path(self, session_id: str) -> Path:
        """Return path to session's temp directory."""
        
    def cleanup_session(self, session_id: str) -> int:
        """Delete all files in session directory."""
        
    def cleanup_old_sessions(self, max_age_hours: int = 24) -> int:
        """Remove sessions older than specified age."""
```

**Directory Structure:**
```
/tmp/scanscribe/
  ├─ {session_id_1}/
  │   ├─ original.pdf
  │   ├─ pages/
  │   │   ├─ page_001.png
  │   │   ├─ page_002.png
  │   ├─ thumbnails/
  │   │   ├─ thumb_001.png
  │   ├─ masks/
  │   │   ├─ mask_001.png
  │   ├─ inpainted/
  │       ├─ inpainted_001.png
  ├─ {session_id_2}/
```

### 3. AI Inpainting Service

#### 3.1 LaMa Model Integration

**Model Specifications:**
- Model: LaMa (Large Mask Inpainting)
- Format: ONNX for cross-platform deployment
- Input: RGB image + binary mask (white=inpaint, black=keep)
- Output: Inpainted RGB image
- Target inference time: < 4 seconds per page

**Inference Pipeline:**
```python
class InpaintingService:
    def __init__(self, model_path: str):
        """Initialize ONNX Runtime session."""
        self.session = onnxruntime.InferenceSession(
            model_path,
            providers=['CPUExecutionProvider']
        )
        
    def preprocess_image(
        self,
        image: np.ndarray,
        mask: np.ndarray
    ) -> Tuple[np.ndarray, np.ndarray]:
        """
        Prepare image and mask for model input.
        - Resize to model input size
        - Normalize pixel values
        - Convert to NCHW format
        """
        
    def inpaint(
        self,
        image_path: str,
        mask_path: str,
        output_path: str
    ) -> float:
        """
        Perform inpainting and return processing time.
        """
        
    def postprocess_output(
        self,
        output: np.ndarray,
        original_size: Tuple[int, int]
    ) -> np.ndarray:
        """
        Convert model output back to image format.
        - Denormalize
        - Resize to original dimensions
        - Convert to uint8
        """
```

**Performance Optimizations:**
- Use ONNX Runtime for optimized CPU inference
- Batch processing not required (single page at a time)
- Cache model in memory (load once at startup)
- Use async processing to avoid blocking API

## Data Models

### Frontend Data Models

```typescript
interface Document {
  id: string;
  sessionId: string;
  filename: string;
  pageCount: number;
  pages: Page[];
  uploadedAt: Date;
}

interface Page {
  pageNumber: number;
  imageUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  eraseMask?: EraseMask;
  textElements: TextElement[];
  isModified: boolean;
}

interface EraseMask {
  strokes: Stroke[];
  maskImageData?: string; // base64
}

interface Stroke {
  id: string;
  points: number[]; // [x1, y1, x2, y2, ...]
  brushSize: number;
  timestamp: number;
}

interface TextElement {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  color: string;
  rotation: number;
}
```

### Backend Data Models

```python
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

class PageInfo(BaseModel):
    page_number: int
    image_url: str
    thumbnail_url: str
    width: int
    height: int

class UploadResponse(BaseModel):
    session_id: str
    document_id: str
    pages: List[PageInfo]

class InpaintRequest(BaseModel):
    document_id: str
    page_number: int
    mask_data: str  # base64 encoded

class InpaintResponse(BaseModel):
    inpainted_image_url: str
    processing_time: float

class ExportPageData(BaseModel):
    page_number: int
    image_data: str  # base64 encoded

class ExportRequest(BaseModel):
    document_id: str
    pages: List[ExportPageData]

class Session(BaseModel):
    session_id: str
    created_at: datetime
    last_accessed: datetime
    document_ids: List[str]
```

## Error Handling

### Frontend Error Handling

**Error Categories:**
1. **Upload Errors**: File too large, unsupported format
2. **Network Errors**: Connection timeout, server unavailable
3. **Processing Errors**: Inpainting failed, export failed
4. **Validation Errors**: Invalid input, missing data

**Error Display Strategy:**
```typescript
interface ErrorState {
  type: 'upload' | 'network' | 'processing' | 'validation';
  message: string;
  dismissible: boolean;
  retryable: boolean;
}

// Error messages
const ERROR_MESSAGES = {
  FILE_TOO_LARGE: 'File size exceeds 10MB per page limit',
  UNSUPPORTED_FORMAT: 'Supported formats: PDF, JPG, PNG',
  NETWORK_ERROR: 'Connection error. Please check your internet.',
  INPAINTING_FAILED: 'AI processing failed. Please try again.',
  EXPORT_FAILED: 'PDF export failed. Please try again.'
};
```

### Backend Error Handling

**HTTP Status Codes:**
- 200: Success
- 400: Bad Request (invalid input)
- 413: Payload Too Large (file size exceeded)
- 415: Unsupported Media Type (wrong file format)
- 500: Internal Server Error (processing failure)
- 503: Service Unavailable (inpainting service down)

**Error Response Format:**
```python
class ErrorResponse(BaseModel):
    error: str
    message: str
    details: Optional[dict] = None
    timestamp: datetime
```

## Testing Strategy

### Unit Tests

**Frontend:**
- Component rendering tests (React Testing Library)
- Canvas operations tests (Konva.js mocks)
- State management tests (Context API)
- Utility function tests

**Backend:**
- API endpoint tests (FastAPI TestClient)
- PDF processing tests (PyMuPDF operations)
- Session management tests
- Inpainting service tests (mocked model)

### Integration Tests

- End-to-end upload → edit → export workflow
- Multi-page document handling
- Concurrent session management
- Error recovery scenarios

### Performance Tests

- Inpainting latency (target: < 4 seconds)
- PDF conversion time (300 DPI)
- Canvas rendering performance (30+ FPS)
- Memory usage under load

## Security Considerations

### Input Validation

- File type validation (magic number check, not just extension)
- File size limits enforced at multiple layers
- Sanitize filenames to prevent path traversal
- Validate image dimensions to prevent memory exhaustion

### Session Security

- Use cryptographically secure UUIDs for session IDs
- Implement session timeout (24 hours)
- Isolate session directories (no cross-session access)
- Clean up temporary files immediately after export

### API Security

- Rate limiting on upload endpoint
- CORS configuration for allowed origins
- Input sanitization for all user data
- No sensitive data in logs

## Deployment Considerations

### Frontend Deployment

- Build optimized production bundle
- Serve static assets via CDN
- Enable gzip compression
- Configure proper cache headers

### Backend Deployment

- Use ASGI server (Uvicorn with Gunicorn)
- Configure worker processes based on CPU cores
- Set up health check endpoint
- Implement graceful shutdown for cleanup

### Model Deployment

- Package ONNX model with application
- Verify model file integrity on startup
- Monitor inference performance
- Implement fallback for model failures

## Performance Optimization

### Frontend Optimizations

- Lazy load pages (render only visible thumbnails)
- Debounce brush stroke rendering
- Use Web Workers for image processing
- Implement virtual scrolling for page list

### Backend Optimizations

- Use async file operations (aiofiles)
- Implement connection pooling
- Cache frequently accessed data
- Compress API responses

### Inpainting Optimizations

- Use ONNX Runtime optimizations
- Process at optimal resolution (may downscale large images)
- Implement request queuing to prevent overload
- Monitor and log inference times

## Monitoring and Logging

### Metrics to Track

- Upload success/failure rate
- Average inpainting time
- Export success rate
- Session cleanup statistics
- API response times
- Error rates by type

### Logging Strategy

- Structured logging (JSON format)
- Log levels: DEBUG, INFO, WARNING, ERROR
- Include session_id and document_id in all logs
- Rotate logs daily
- No PII in logs

## Future Enhancements (Post-MVP)

1. **Magic Select (SAM)**: One-click AI selection for auto-masking
2. **Magic Pen**: AI-generated text matching handwriting style
3. **Collaboration**: Multi-user live editing
4. **Mobile Support**: Touch-optimized interface
5. **Cloud Storage**: Save/load documents from cloud
6. **Batch Processing**: Process multiple documents
7. **Advanced Editing**: Rotate, crop, adjust brightness/contrast
8. **Template Library**: Pre-made text templates
9. **OCR Integration**: Extract and edit existing text
10. **Version History**: Track document changes

## Conclusion

This design provides a solid foundation for the ScanScribe MVP, focusing on the core "AI White-Out" functionality with manual text addition. The architecture is modular, allowing for easy extension with future features while maintaining performance and usability standards defined in the requirements.
