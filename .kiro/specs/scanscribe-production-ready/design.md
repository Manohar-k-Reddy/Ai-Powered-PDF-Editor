# Design Document: ScanScribe Production Readiness & Enhancements

## Overview

This design document outlines the technical approach for addressing critical production readiness issues in ScanScribe, including two critical bug fixes (image clarity degradation and file size explosion), a PDF rendering bug fix, compressed export functionality, and deployment optimizations for Azure Container Apps (backend) and Vercel (frontend).

## Critical Bug Fixes

### Bug Fix 1: Image Clarity Degradation ("144p Bug")

#### 1.1 Problem Analysis

**Current Destructive Workflow**:
1. Frontend sends full 300 DPI image (e.g., 2550x3300px) and mask to backend
2. Backend resizes entire image down to 512x512 (makes text blurry)
3. Runs inpainting on 512x512 blurry image
4. Resizes 512x512 result back up to 2550x3300px
5. Saves upscaled blurry image as new base image
6. Each subsequent inpainting compounds the quality loss

**Impact**: After one inpainting operation, digital text becomes unreadable ("144p quality"). A second operation makes it worse.

#### 1.2 Solution Design: Non-Destructive Patch-Based Workflow

**Architecture Overview**:

```mermaid
graph TD
    A[Original 300 DPI Base Image<br>NEVER MODIFIED] --> B[User draws mask]
    B --> C[Calculate bounding box<br>of mask region]
    C --> D[Crop small region from<br>original image with padding]
    D --> E[Crop corresponding<br>mask region]
    E --> F[Resize ONLY crop<br>to 512x512]
    F --> G[Run LaMa inpainting<br>on 512x512 crop]
    G --> H[Resize 512x512 result<br>back to crop size]
    H --> I[Return patch + x,y coords]
    I --> J[Frontend layers patch<br>on top of original]
    A --> J
    J --> K[Pristine quality maintained!]
```

**Key Principles**:
1. Original base image is immutable
2. Only process the minimal required region
3. Store inpainted results as separate patches with coordinates
4. Render by layering patches on top of original

#### 1.3 Backend Implementation

**Updated Inpainting Service** (`backend/app/services/inpainting_service.py`):

```python
import numpy as np
from PIL import Image
from typing import Tuple, Dict
import logging

logger = logging.getLogger(__name__)

class InpaintingService:
    def __init__(self, model_path: str):
        # Existing initialization code
        pass
    
    def calculate_bounding_box(self, mask: np.ndarray, padding: int = 20) -> Tuple[int, int, int, int]:
        """
        Calculate bounding box of non-zero pixels in mask with padding.
        
        Args:
            mask: Binary mask array (0 = keep, 255 = inpaint)
            padding: Pixels to add around bounding box
            
        Returns:
            Tuple of (x_min, y_min, x_max, y_max)
        """
        # Find all non-zero pixels
        rows = np.any(mask > 0, axis=1)
        cols = np.any(mask > 0, axis=0)
        
        if not np.any(rows) or not np.any(cols):
            # No mask pixels found
            return None
        
        y_min, y_max = np.where(rows)[0][[0, -1]]
        x_min, x_max = np.where(cols)[0][[0, -1]]
        
        # Add padding
        height, width = mask.shape
        x_min = max(0, x_min - padding)
        y_min = max(0, y_min - padding)
        x_max = min(width, x_max + padding)
        y_max = min(height, y_max + padding)
        
        logger.info(f"Bounding box: ({x_min}, {y_min}) to ({x_max}, {y_max})")
        
        return (x_min, y_min, x_max, y_max)
    
    def inpaint_patch(
        self,
        image_path: str,
        mask_path: str,
        output_path: str
    ) -> Dict:
        """
        Perform patch-based inpainting that preserves original image quality.
        
        Args:
            image_path: Path to original high-res image
            mask_path: Path to mask image
            output_path: Path to save inpainted patch
            
        Returns:
            Dict with patch_path, x, y, width, height, processing_time
        """
        import time
        start_time = time.time()
        
        # Load original image and mask
        original_img = Image.open(image_path).convert('RGB')
        mask_img = Image.open(mask_path).convert('L')
        
        logger.info(f"Original image size: {original_img.size}")
        logger.info(f"Mask size: {mask_img.size}")
        
        # Convert to numpy arrays
        original_array = np.array(original_img)
        mask_array = np.array(mask_img)
        
        # Calculate bounding box of mask
        bbox = self.calculate_bounding_box(mask_array, padding=20)
        
        if bbox is None:
            raise ValueError("No mask pixels found")
        
        x_min, y_min, x_max, y_max = bbox
        crop_width = x_max - x_min
        crop_height = y_max - y_min
        
        logger.info(f"Crop size: {crop_width}x{crop_height}")
        
        # Crop the region from original image
        cropped_img = original_img.crop((x_min, y_min, x_max, y_max))
        cropped_mask = mask_img.crop((x_min, y_min, x_max, y_max))
        
        # Resize ONLY the crop to 512x512 for LaMa model
        model_size = 512
        cropped_img_resized = cropped_img.resize((model_size, model_size), Image.Resampling.LANCZOS)
        cropped_mask_resized = cropped_mask.resize((model_size, model_size), Image.Resampling.LANCZOS)
        
        logger.info(f"Resized crop to {model_size}x{model_size} for model")
        
        # Convert to numpy for model
        img_array = np.array(cropped_img_resized)
        mask_array = np.array(cropped_mask_resized)
        
        # Run LaMa inpainting on 512x512 crop
        inpainted_array = self._run_lama_model(img_array, mask_array)
        
        # Resize inpainted result back to original crop size
        inpainted_img = Image.fromarray(inpainted_array)
        inpainted_patch = inpainted_img.resize((crop_width, crop_height), Image.Resampling.LANCZOS)
        
        logger.info(f"Resized result back to {crop_width}x{crop_height}")
        
        # Save the patch
        inpainted_patch.save(output_path, 'PNG')
        
        processing_time = time.time() - start_time
        
        logger.info(f"Patch-based inpainting completed in {processing_time:.3f}s")
        
        return {
            'patch_path': output_path,
            'x': x_min,
            'y': y_min,
            'width': crop_width,
            'height': crop_height,
            'processing_time': processing_time
        }
    
    def _run_lama_model(self, image: np.ndarray, mask: np.ndarray) -> np.ndarray:
        """
        Run LaMa model on 512x512 image and mask.
        
        Args:
            image: RGB image array (512x512x3)
            mask: Grayscale mask array (512x512)
            
        Returns:
            Inpainted RGB image array (512x512x3)
        """
        # Existing LaMa model inference code
        # This should already work with 512x512 inputs
        pass
```

**Updated Inpaint API Endpoint** (`backend/app/api/inpaint.py`):

```python
@router.post("/inpaint")
async def inpaint_page(request: InpaintRequest) -> InpaintResponse:
    """
    Apply patch-based AI inpainting to remove content from a page.
    Returns inpainted patch with coordinates for frontend layering.
    """
    try:
        # Existing validation code...
        
        # Get paths to original page and mask
        page_path = session_path / "pages" / f"page_{request.page_number:03d}.png"
        mask_path = session_path / "masks" / f"mask_{request.page_number:03d}.png"
        
        # Create patches directory
        patches_dir = session_path / "patches"
        patches_dir.mkdir(exist_ok=True)
        
        # Generate unique patch filename
        patch_filename = f"patch_{request.page_number:03d}_{int(time.time())}.png"
        patch_path = patches_dir / patch_filename
        
        # Call patch-based inpainting
        result = inpainting_service.inpaint_patch(
            image_path=str(page_path),
            mask_path=str(mask_path),
            output_path=str(patch_path)
        )
        
        # Return patch URL and coordinates
        patch_url = f"/api/patches/{request.document_id}/{request.page_number}/{patch_filename}"
        
        return InpaintResponse(
            patch_url=patch_url,
            patch_x=result['x'],
            patch_y=result['y'],
            patch_width=result['width'],
            patch_height=result['height'],
            processing_time=result['processing_time']
        )
        
    except Exception as e:
        logger.error(f"Inpainting failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))
```

**New Patch Serving Endpoint** (`backend/app/api/pages.py`):

```python
@router.get("/patches/{document_id}/{page_number}/{filename}")
async def get_patch(document_id: str, page_number: int, filename: str):
    """
    Serve an inpainted patch image.
    """
    session_id = document_registry.get_session_id(document_id)
    if not session_id:
        raise HTTPException(status_code=404, detail="Document not found")
    
    session_path = session_manager.get_session_path(session_id)
    patch_path = session_path / "patches" / filename
    
    if not patch_path.exists():
        raise HTTPException(status_code=404, detail="Patch not found")
    
    return FileResponse(patch_path, media_type="image/png")
```

#### 1.4 Frontend Implementation

**Updated State Management** (`frontend/src/components/CanvasEditor.tsx`):

```typescript
interface InpaintedPatch {
  id: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  timestamp: number;
}

const CanvasEditor = ({ page, ... }: CanvasEditorProps) => {
  // Store original base image URL (never changes)
  const [originalBaseImageUrl] = useState<string>(page.imageUrl);
  
  // Store array of inpainted patches
  const [inpaintedPatches, setInpaintedPatches] = useState<InpaintedPatch[]>([]);
  
  // Load original base image
  const [baseImage, setBaseImage] = useState<HTMLImageElement | null>(null);
  
  // Load patch images
  const [patchImages, setPatchImages] = useState<Map<string, HTMLImageElement>>(new Map());
  
  // ... rest of state
```

**Updated Inpainting Handler**:

```typescript
const handleApplyErase = async () => {
  if (strokes.length === 0) {
    setErrorMessage('Please draw on the areas you want to erase first.');
    return;
  }

  if (!baseImage) return;

  setIsApplyingErase(true);

  try {
    // Generate mask from strokes (same as before)
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = baseImage.width;
    maskCanvas.height = baseImage.height;
    const ctx = maskCanvas.getContext('2d');
    
    // ... mask generation code ...
    
    const maskBase64 = maskCanvas.toDataURL('image/png').split(',')[1];
    
    // Extract document_id from original page URL
    const urlParts = page.imageUrl.split('/');
    const documentId = urlParts[3];
    
    // Call patch-based inpainting API
    const response = await api.post('/inpaint', {
      document_id: documentId,
      page_number: page.pageNumber,
      mask_data: maskBase64,
    });
    
    // Response now contains patch data
    const { patch_url, patch_x, patch_y, patch_width, patch_height, processing_time } = response.data;
    
    // Load the patch image
    const patchImg = new window.Image();
    const cacheBustUrl = `${patch_url}?t=${Date.now()}`;
    patchImg.src = cacheBustUrl;
    
    await new Promise<void>((resolve, reject) => {
      patchImg.onload = () => {
        console.log('[CanvasEditor] Patch loaded:', patch_width, 'x', patch_height);
        
        // Add patch to array
        const newPatch: InpaintedPatch = {
          id: `patch-${Date.now()}`,
          url: cacheBustUrl,
          x: patch_x,
          y: patch_y,
          width: patch_width,
          height: patch_height,
          timestamp: Date.now()
        };
        
        setInpaintedPatches(prev => [...prev, newPatch]);
        
        // Store patch image
        setPatchImages(prev => new Map(prev).set(newPatch.id, patchImg));
        
        // Clear strokes
        setStrokes([]);
        
        // Add to history
        addHistoryEntry('inpaint', {
          patch: newPatch,
          snapshot: {
            strokes: [],
            textElements: textElements,
            patches: [...inpaintedPatches, newPatch]
          }
        });
        
        resolve();
      };
      
      patchImg.onerror = reject;
    });
    
    console.log(`✓ Inpainting completed in ${processing_time.toFixed(2)}s`);
    
  } catch (error) {
    console.error('Inpainting error:', error);
    setErrorMessage('Inpainting failed. Please try again.');
  } finally {
    setIsApplyingErase(false);
  }
};
```

**Updated Canvas Rendering**:

```typescript
<Stage ...>
  {/* Layer 1: Original Base Image (NEVER CHANGES) */}
  <Layer name="baseImage" listening={false}>
    {baseImage && (
      <KonvaImage
        image={baseImage}
        x={0}
        y={0}
        width={baseImage.width}
        height={baseImage.height}
      />
    )}
  </Layer>

  {/* Layer 2: Inpainted Patches (layered on top) */}
  <Layer name="patches" listening={false}>
    {inpaintedPatches.map((patch) => {
      const patchImg = patchImages.get(patch.id);
      if (!patchImg) return null;
      
      return (
        <KonvaImage
          key={patch.id}
          image={patchImg}
          x={patch.x}
          y={patch.y}
          width={patch.width}
          height={patch.height}
        />
      );
    })}
  </Layer>

  {/* Layer 3: Erase Mask Layer */}
  <Layer name="eraseMask">
    {/* ... existing stroke rendering ... */}
  </Layer>

  {/* Layer 4: Text Layer */}
  <Layer name="text">
    {/* ... existing text rendering ... */}
  </Layer>
</Stage>
```

**Updated Export Function**:

```typescript
const getFlattenedImage = useCallback(async (): Promise<string> => {
  if (!baseImage) {
    throw new Error('Base image not available');
  }

  // Create canvas
  const canvas = document.createElement('canvas');
  canvas.width = baseImage.width;
  canvas.height = baseImage.height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('Failed to create canvas context');
  }

  // 1. Draw original base image
  ctx.drawImage(baseImage, 0, 0);

  // 2. Draw all inpainted patches on top
  for (const patch of inpaintedPatches) {
    const patchImg = patchImages.get(patch.id);
    if (patchImg) {
      ctx.drawImage(patchImg, patch.x, patch.y, patch.width, patch.height);
    }
  }

  // 3. Draw text elements on top
  textElements.forEach((textElement) => {
    // ... existing text rendering code ...
  });

  // Convert to base64
  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1];

  return base64;
}, [baseImage, inpaintedPatches, patchImages, textElements]);
```

#### 1.5 Benefits

1. **Zero Quality Loss**: Original 300 DPI image never modified
2. **Efficient Processing**: Only process the minimal required region
3. **Faster Performance**: Smaller crops = faster processing
4. **Multiple Operations**: Can inpaint 10+ times without quality degradation
5. **Smaller Network Transfer**: Only send patches, not full images

---

### Bug Fix 2: File Size Explosion ("108MB Export Bug")

#### 2.1 Problem Analysis

**Current Workflow**:
1. User uploads 20KB scanned PDF (1-bit B&W with G4 CCITT compression)
2. PyMuPDF converts to 32-bit RGBA PNG at 300 DPI (15-20MB per page)
3. Export wraps these massive PNGs into PDF without recompression
4. Result: 108MB PDF (5000x size increase)

**Root Cause**: Inefficient colorspace conversion and lack of compression.

#### 2.2 Solution Design: Smart Colorspace Detection + JPEG Compression

**Architecture Overview**:

```mermaid
graph TD
    A[Upload 20KB Scanned PDF<br>1-bit B&W] --> B[Detect Document Type]
    B --> C{Is B&W/Grayscale?}
    C -->|Yes| D[Convert to 8-bit Grayscale<br>4x smaller than RGBA]
    C -->|No| E[Convert to RGB<br>Still better than RGBA]
    D --> F[Save as PNG for editing]
    E --> F
    F --> G[User edits document]
    G --> H[Export: Compile to PDF]
    H --> I[Convert PNG to RGB/L]
    I --> J[Compress to JPEG 85% quality]
    J --> K[Insert into PDF]
    K --> L[Result: 5-10MB PDF<br>10-20x reduction!]
```

#### 2.3 Backend Implementation

**Updated PDF Processor** (`backend/app/services/pdf_processor.py`):

```python
import fitz  # PyMuPDF
from PIL import Image
import logging

logger = logging.getLogger(__name__)

class PDFProcessor:
    
    def detect_colorspace(self, page: fitz.Page) -> str:
        """
        Detect optimal colorspace for a PDF page.
        
        Args:
            page: PyMuPDF page object
            
        Returns:
            'gray' for B&W/grayscale, 'rgb' for color
        """
        # Get page pixmap at low resolution for analysis
        pix = page.get_pixmap(dpi=72)
        
        # Check if page has color
        if pix.n == 1:  # Already grayscale
            return 'gray'
        elif pix.n == 3:  # RGB
            # Sample pixels to check if actually grayscale
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            # Convert to numpy for analysis
            import numpy as np
            arr = np.array(img)
            
            # Check if R==G==B for all pixels (grayscale)
            is_gray = np.all(arr[:,:,0] == arr[:,:,1]) and np.all(arr[:,:,1] == arr[:,:,2])
            
            return 'gray' if is_gray else 'rgb'
        else:
            return 'rgb'  # Default to RGB for other cases
    
    def convert_pdf_to_images(
        self,
        pdf_path: str,
        output_dir: str,
        dpi: int = 300
    ) -> List[PageInfo]:
        """
        Convert PDF pages to PNG images with optimal colorspace.
        
        Args:
            pdf_path: Path to input PDF
            output_dir: Directory to save images
            dpi: Resolution (default: 300)
            
        Returns:
            List of PageInfo objects
        """
        pdf_path = Path(pdf_path)
        output_dir = Path(output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)
        
        page_infos = []
        
        try:
            doc = fitz.open(pdf_path)
            logger.info(f"Converting PDF with {len(doc)} pages at {dpi} DPI")
            
            zoom = dpi / 72.0
            matrix = fitz.Matrix(zoom, zoom)
            
            for page_num in range(len(doc)):
                page = doc[page_num]
                
                # Detect optimal colorspace
                colorspace = self.detect_colorspace(page)
                logger.info(f"Page {page_num + 1}: Using {colorspace} colorspace")
                
                # Render with optimal colorspace
                # Use 'gray' for B&W documents (8-bit = 4x smaller than RGBA)
                # Use 'rgb' for color documents (24-bit = 25% smaller than RGBA)
                pix = page.get_pixmap(matrix=matrix, colorspace=colorspace)
                
                # Log size reduction
                original_size = pix.width * pix.height * 4  # RGBA size
                actual_size = len(pix.samples)
                reduction = (1 - actual_size / original_size) * 100
                logger.info(f"Size reduction: {reduction:.1f}% ({original_size} -> {actual_size} bytes)")
                
                # Save as PNG
                page_filename = f"page_{page_num + 1:03d}.png"
                page_path = output_dir / page_filename
                pix.save(page_path)
                
                page_info = PageInfo(
                    page_number=page_num + 1,
                    image_url=f"/api/pages/{{document_id}}/{page_num + 1}",
                    thumbnail_url=f"/api/thumbnails/{{document_id}}/{page_num + 1}",
                    width=pix.width,
                    height=pix.height
                )
                page_infos.append(page_info)
            
            doc.close()
            logger.info(f"Successfully converted {len(page_infos)} pages")
            
        except Exception as e:
            logger.error(f"Error converting PDF: {e}", exc_info=True)
            raise
        
        return page_infos
    
    def compile_images_to_pdf(
        self,
        image_paths: List[str],
        output_path: str,
        original_filename: str,
        compress: bool = True
    ) -> str:
        """
        Compile images to PDF with JPEG compression.
        
        Args:
            image_paths: List of image paths
            output_path: Output directory
            original_filename: Original PDF name
            compress: Whether to apply JPEG compression
            
        Returns:
            Path to compiled PDF
        """
        output_path = Path(output_path)
        output_path.mkdir(parents=True, exist_ok=True)
        
        output_filename = f"{original_filename}_edited.pdf"
        pdf_path = output_path / output_filename
        
        try:
            doc = fitz.open()
            
            logger.info(f"Compiling {len(image_paths)} images to PDF (compress={compress})")
            
            total_original_size = 0
            total_compressed_size = 0
            
            for idx, image_path in enumerate(image_paths):
                image_path = Path(image_path)
                
                if not image_path.exists():
                    logger.warning(f"Image not found: {image_path}")
                    continue
                
                # Open image with PIL
                img = Image.open(image_path)
                img_width, img_height = img.size
                
                total_original_size += image_path.stat().st_size
                
                if compress:
                    # Convert to PDF-friendly format
                    if img.mode == 'RGBA':
                        # Create white background for RGBA
                        background = Image.new('RGB', img.size, (255, 255, 255))
                        background.paste(img, mask=img.split()[3])
                        img = background
                    elif img.mode == 'LA':
                        # Convert LA to L (grayscale)
                        img = img.convert('L')
                    elif img.mode not in ('RGB', 'L'):
                        # Convert other modes to RGB
                        img = img.convert('RGB')
                    
                    # Compress to JPEG in memory
                    import io
                    jpeg_buffer = io.BytesIO()
                    img.save(jpeg_buffer, format='JPEG', quality=85, optimize=True)
                    jpeg_data = jpeg_buffer.getvalue()
                    
                    total_compressed_size += len(jpeg_data)
                    
                    # Create PDF page
                    page_width = img_width * 72 / 300
                    page_height = img_height * 72 / 300
                    page = doc.new_page(width=page_width, height=page_height)
                    
                    # Insert compressed JPEG
                    page.insert_image(
                        fitz.Rect(0, 0, page_width, page_height),
                        stream=jpeg_data
                    )
                    
                    logger.debug(f"Page {idx + 1}: Compressed JPEG ({len(jpeg_data)} bytes)")
                else:
                    # Insert without compression (original behavior)
                    page_width = img_width * 72 / 300
                    page_height = img_height * 72 / 300
                    page = doc.new_page(width=page_width, height=page_height)
                    
                    page.insert_image(
                        fitz.Rect(0, 0, page_width, page_height),
                        filename=str(image_path)
                    )
            
            # Save PDF
            doc.save(pdf_path)
            doc.close()
            
            # Log compression statistics
            if compress:
                compression_ratio = (1 - total_compressed_size / total_original_size) * 100
                logger.info(
                    f"Compression: {total_original_size} -> {total_compressed_size} bytes "
                    f"({compression_ratio:.1f}% reduction)"
                )
            
            logger.info(f"Successfully compiled PDF: {pdf_path}")
            
            return str(pdf_path)
            
        except Exception as e:
            logger.error(f"Error compiling PDF: {e}", exc_info=True)
            raise
```

#### 2.4 Benefits

1. **Massive Size Reduction**: 20KB → 5-10MB instead of 108MB (10-20x improvement)
2. **Smart Detection**: Automatically uses optimal colorspace
3. **Quality Preservation**: 85% JPEG quality maintains readability
4. **Backward Compatible**: Works with existing export flow

#### 2.5 Expected Results

| Document Type | Original | Old Export | New Export | Improvement |
|--------------|----------|------------|------------|-------------|
| Scanned B&W PDF | 20 KB | 108 MB | 5-8 MB | 13-21x smaller |
| Digital Color PDF | 500 KB | 45 MB | 8-12 MB | 3-5x smaller |
| Mixed Content | 200 KB | 75 MB | 10-15 MB | 5-7x smaller |

---

## 1. PDF Canvas Rendering Fix
## 1. PDF Canvas Rendering Fix

### 1.1 Problem Analysis

The PDF image is not displaying in the canvas component. Based on the code analysis:

**Root Cause**: The issue appears to be in the image loading and layer rendering sequence in `CanvasEditor.tsx`. The component loads the PDF image but may not be forcing a proper redraw of the canvas layers.

**Current Implementation**:
```typescript
// In CanvasEditor.tsx useEffect for page loading
const img = new window.Image();
img.src = imageUrlToLoad;
img.onload = () => {
  setPageImage(img);
  fitToScreen(img.width, img.height);
};
```

### 1.2 Solution Design

**Fix Strategy**:
1. Add explicit layer redraw after image load
2. Ensure proper image URL handling for inpainted content
3. Add cache-busting for image URLs
4. Implement error logging for debugging

**Implementation**:

```typescript
// Enhanced image loading in CanvasEditor.tsx
useEffect(() => {
  const savedState = loadPageState ? loadPageState(page.pageNumber) : null;
  
  const img = new window.Image();
  const imageUrlToLoad = savedState?.imageUrl || page.imageUrl;
  
  // Add cache-busting timestamp
  const cacheBustUrl = `${imageUrlToLoad}?t=${Date.now()}`;
  
  console.log('[CanvasEditor] Loading image:', cacheBustUrl);
  img.src = cacheBustUrl;
  
  img.onload = () => {
    console.log('[CanvasEditor] Image loaded successfully:', img.width, 'x', img.height);
    setPageImage(img);
    fitToScreen(img.width, img.height);
    
    // Force layer redraw after image loads
    setTimeout(() => {
      if (baseImageLayerRef.current) {
        baseImageLayerRef.current.batchDraw();
      }
    }, 0);
  };
  
  img.onerror = (error) => {
    console.error('[CanvasEditor] Image failed to load:', cacheBustUrl, error);
    // Show error toast to user
    setErrorMessage('Failed to load PDF page. Please try again.');
  };
}, [page.pageNumber, page.imageUrl]);
```

### 1.3 Testing Strategy

- Test with various PDF sizes and formats
- Test page switching to ensure images persist
- Test with inpainted images
- Verify cache-busting works correctly

## 2. Compressed PDF Export

### 2.1 Architecture Overview

```mermaid
graph TD
    A[User clicks Export] --> B{Show Export Options Modal}
    B --> C[Download Normal]
    B --> D[Download Compressed]
    
    C --> E[Call /export endpoint<br>with compress=false]
    D --> F[Call /export endpoint<br>with compress=true]
    
    E --> G[Backend: Generate PDF<br>Original Quality]
    F --> H[Backend: Generate PDF<br>with Image Compression]
    
    H --> I[Compress images to<br>85% JPEG quality]
    I --> J[Reduce image dimensions<br>if needed]
    
    G --> K[Return PDF to client]
    J --> K
    
    K --> L[Show file size and<br>compression ratio]
```

### 2.2 Frontend Implementation

**Export Options Modal** (new component):

```typescript
// frontend/src/components/ExportOptionsModal.tsx
import React from 'react';
import './ExportOptionsModal.css';

interface ExportOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportNormal: () => void;
  onExportCompressed: () => void;
  isExporting: boolean;
}

const ExportOptionsModal: React.FC<ExportOptionsModalProps> = ({
  isOpen,
  onClose,
  onExportNormal,
  onExportCompressed,
  isExporting
}) => {
  if (!isOpen) return null;

  return (
    <div className="export-modal-overlay" onClick={onClose}>
      <div className="export-modal-content" onClick={(e) => e.stopPropagation()}>
        <h2>Export Options</h2>
        <p>Choose how you want to export your PDF:</p>
        
        <div className="export-options">
          <button
            className="export-option-btn normal"
            onClick={onExportNormal}
            disabled={isExporting}
          >
            <div className="option-icon">ðŸ“„</div>
            <div className="option-title">Download Normal</div>
            <div className="option-description">
              Original quality, larger file size
            </div>
          </button>
          
          <button
            className="export-option-btn compressed"
            onClick={onExportCompressed}
            disabled={isExporting}
          >
            <div className="option-icon">ðŸ—œï¸</div>
            <div className="option-title">Download Compressed</div>
            <div className="option-description">
              Reduced file size (~40-60% smaller), good quality
            </div>
          </button>
        </div>
        
        <button className="close-btn" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
};

export default ExportOptionsModal;
```

**Updated App.tsx Export Handler**:

```typescript
// frontend/src/App.tsx
const [showExportModal, setShowExportModal] = useState(false);
const [exportStats, setExportStats] = useState<{originalSize: number, compressedSize: number} | null>(null);

const handleExportClick = () => {
  setShowExportModal(true);
};

const handleExport = async (compressed: boolean) => {
  if (!document) return;
  
  setShowExportModal(false);
  setIsExporting(true);

  try {
    const currentDocument = document;
    const exportPages: ExportPageData[] = [];

    // Collect flattened images for all pages (existing logic)
    for (const page of currentDocument.pages) {
      let imageData: string;
      // ... existing page processing logic ...
      exportPages.push({
        page_number: page.pageNumber,
        image_data: imageData,
      });
    }

    // Call export API with compression flag
    const exportRequest: ExportRequest = {
      document_id: currentDocument.id,
      pages: exportPages,
      compress: compressed, // NEW PARAMETER
    };

    const response = await api.post('/export', exportRequest, {
      responseType: 'blob',
    });

    // Get file size from response headers
    const fileSize = parseInt(response.headers['content-length'] || '0');
    
    // Create download link
    const blob = new Blob([response.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    const suffix = compressed ? '_compressed' : '_edited';
    link.download = `${currentDocument.filename.replace('.pdf', '')}${suffix}.pdf`;
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    // Show success message with file size
    const fileSizeMB = (fileSize / (1024 * 1024)).toFixed(2);
    const message = compressed 
      ? `PDF exported successfully! File size: ${fileSizeMB} MB (compressed)`
      : `PDF exported successfully! File size: ${fileSizeMB} MB`;
    
    setShowToast({
      message: message,
      type: 'success'
    });
    setTimeout(() => setShowToast(null), 3000);

  } catch (error: any) {
    console.error('Export error:', error);
    // ... existing error handling ...
  } finally {
    setIsExporting(false);
  }
};
```

### 2.3 Backend Implementation

**Updated Export Endpoint** (`backend/app/api/export.py`):

```python
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import List
from PIL import Image
import io
import base64
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter
from PyPDF2 import PdfWriter, PdfReader
import logging

router = APIRouter()
logger = logging.getLogger(__name__)

class ExportPageData(BaseModel):
    page_number: int
    image_data: str  # base64 encoded

class ExportRequest(BaseModel):
    document_id: str
    pages: List[ExportPageData]
    compress: bool = False  # NEW PARAMETER

def compress_image(image_data: bytes, quality: int = 85, max_dimension: int = 2048) -> bytes:
    """
    Compress an image using PIL/Pillow
    
    Args:
        image_data: Original image bytes
        quality: JPEG quality (1-100), default 85
        max_dimension: Maximum width or height, default 2048
    
    Returns:
        Compressed image bytes
    """
    try:
        # Open image from bytes
        img = Image.open(io.BytesIO(image_data))
        
        # Convert to RGB if necessary (for JPEG compatibility)
        if img.mode in ('RGBA', 'LA', 'P'):
            # Create white background
            background = Image.new('RGB', img.size, (255, 255, 255))
            if img.mode == 'P':
                img = img.convert('RGBA')
            background.paste(img, mask=img.split()[-1] if img.mode in ('RGBA', 'LA') else None)
            img = background
        elif img.mode != 'RGB':
            img = img.convert('RGB')
        
        # Resize if image is too large
        if max(img.size) > max_dimension:
            ratio = max_dimension / max(img.size)
            new_size = tuple(int(dim * ratio) for dim in img.size)
            img = img.resize(new_size, Image.Resampling.LANCZOS)
            logger.info(f"Resized image from {img.size} to {new_size}")
        
        # Compress to JPEG
        output = io.BytesIO()
        img.save(output, format='JPEG', quality=quality, optimize=True)
        compressed_data = output.getvalue()
        
        # Log compression ratio
        original_size = len(image_data)
        compressed_size = len(compressed_data)
        ratio = (1 - compressed_size / original_size) * 100
        logger.info(f"Compressed image: {original_size} -> {compressed_size} bytes ({ratio:.1f}% reduction)")
        
        return compressed_data
        
    except Exception as e:
        logger.error(f"Error compressing image: {e}")
        # Return original if compression fails
        return image_data

@router.post("/export")
async def export_pdf(request: ExportRequest):
    """
    Export edited PDF with optional compression
    """
    try:
        logger.info(f"Exporting document {request.document_id} with {len(request.pages)} pages, compress={request.compress}")
        
        # Create PDF writer
        pdf_writer = PdfWriter()
        
        total_original_size = 0
        total_compressed_size = 0
        
        for page_data in request.pages:
            # Decode base64 image
            image_bytes = base64.b64decode(page_data.image_data)
            total_original_size += len(image_bytes)
            
            # Compress image if requested
            if request.compress:
                image_bytes = compress_image(image_bytes, quality=85, max_dimension=2048)
                total_compressed_size += len(image_bytes)
            
            # Create PDF page from image
            img = Image.open(io.BytesIO(image_bytes))
            
            # Create a new PDF page with the image
            pdf_buffer = io.BytesIO()
            img_pdf = canvas.Canvas(pdf_buffer, pagesize=(img.width, img.height))
            
            # Save image to temporary buffer
            img_buffer = io.BytesIO()
            img.save(img_buffer, format='JPEG' if request.compress else 'PNG')
            img_buffer.seek(0)
            
            # Draw image on PDF page
            img_pdf.drawImage(img_buffer, 0, 0, width=img.width, height=img.height)
            img_pdf.save()
            
            # Add page to PDF writer
            pdf_buffer.seek(0)
            page_reader = PdfReader(pdf_buffer)
            pdf_writer.add_page(page_reader.pages[0])
        
        # Write final PDF to buffer
        output_buffer = io.BytesIO()
        pdf_writer.write(output_buffer)
        output_buffer.seek(0)
        
        # Log compression statistics
        if request.compress:
            compression_ratio = (1 - total_compressed_size / total_original_size) * 100
            logger.info(f"Total compression: {total_original_size} -> {total_compressed_size} bytes ({compression_ratio:.1f}% reduction)")
        
        # Return PDF as streaming response
        return StreamingResponse(
            output_buffer,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename=exported.pdf",
                "Content-Length": str(len(output_buffer.getvalue()))
            }
        )
        
    except Exception as e:
        logger.error(f"Error exporting PDF: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to export PDF: {str(e)}")
```

### 2.4 Compression Algorithm Details

**Compression Strategy**:
1. **Image Format Conversion**: Convert PNG/RGBA to JPEG (RGB)
2. **Quality Reduction**: Use 85% JPEG quality (good balance between size and quality)
3. **Dimension Reduction**: Limit maximum dimension to 2048px (maintains readability)
4. **Optimization**: Use PIL's optimize flag for additional compression

**Expected Results**:
- 40-60% file size reduction for image-heavy PDFs
- Minimal visual quality loss
- Maintains text readability

## 3. Backend Production Optimization (Azure Container Apps)

### 3.1 Container Configuration

**Multi-Stage Dockerfile for Optimized Builds**:

```dockerfile
# backend/Dockerfile
# Stage 1: Builder stage
FROM python:3.10-slim as builder

# Set environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Install build dependencies
RUN apt-get update && apt-get install -y \
    --no-install-recommends \
    gcc \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy and install dependencies
COPY requirements.txt .
RUN pip install --user --no-cache-dir -r requirements.txt

# Stage 2: Runtime stage
FROM python:3.10-slim

# Set environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PATH=/root/.local/bin:$PATH

# Install runtime dependencies only
RUN apt-get update && apt-get install -y \
    --no-install-recommends \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user for security
RUN useradd -m -u 1000 appuser && \
    mkdir -p /app/tmp /app/models && \
    chown -R appuser:appuser /app

WORKDIR /app

# Copy Python packages from builder
COPY --from=builder --chown=appuser:appuser /root/.local /root/.local

# Copy application code
COPY --chown=appuser:appuser . .

# Switch to non-root user
USER appuser

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"

# Expose port
EXPOSE 8000

# Run with gunicorn for production
CMD ["gunicorn", "app.main:app", \
     "--bind", "0.0.0.0:8000", \
     "--workers", "3", \
     "--worker-class", "uvicorn.workers.UvicornWorker", \
     "--timeout", "120", \
     "--keep-alive", "5", \
     "--max-requests", "1000", \
     "--max-requests-jitter", "100", \
     "--access-logfile", "-", \
     "--error-logfile", "-", \
     "--log-level", "info", \
     "--preload"]
```

**Key Optimizations**:
- Multi-stage build reduces final image size by 40-60%
- Non-root user improves security posture
- Preload flag enables model loading before worker fork
- Minimal runtime dependencies reduce attack surface

### 3.2 Health Check Endpoints

```python
# backend/app/api/health.py (new file) or enhance backend/app/main.py
from fastapi import APIRouter, Response
from datetime import datetime
import psutil
import logging

router = APIRouter()
logger = logging.getLogger(__name__)

@router.get("/health")
async def health_check():
    """
    Basic health check endpoint for container orchestration
    """
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat()
    }

@router.get("/ready")
async def readiness_check():
    """
    Readiness check - verifies all dependencies are ready
    """
    try:
        # Check if inpainting model is loaded
        from app.services.inpainting import inpainting_service
        model_loaded = inpainting_service.is_model_loaded()
        
        # Check memory usage
        memory = psutil.virtual_memory()
        memory_ok = memory.percent < 90
        
        if not memory_ok:
            logger.warning(f"High memory usage: {memory.percent}%")
        
        # Check disk space
        disk = psutil.disk_usage('/')
        disk_ok = disk.percent < 90
        
        if not disk_ok:
            logger.warning(f"Low disk space: {disk.percent}% used")
        
        ready = model_loaded and memory_ok and disk_ok
        
        return {
            "status": "ready" if ready else "not_ready",
            "model_loaded": model_loaded,
            "memory_percent": memory.percent,
            "disk_percent": disk.percent,
            "timestamp": datetime.utcnow().isoformat()
        }
        
    except Exception as e:
        logger.error(f"Readiness check failed: {e}")
        return Response(
            content={"status": "not_ready", "error": str(e)},
            status_code=503
        )
```

### 3.3 Concurrent Request Handling

```python
# backend/app/services/inpainting_service.py
import asyncio
from concurrent.futures import ThreadPoolExecutor
import logging

logger = logging.getLogger(__name__)

class InpaintingService:
    def __init__(self, max_workers=3):
        self.executor = ThreadPoolExecutor(max_workers=max_workers)
        self.model = None
        self.model_loaded = False
        self.semaphore = asyncio.Semaphore(max_workers)
    
    async def initialize(self):
        """Load model on startup"""
        try:
            logger.info("Loading inpainting model...")
            # Load model in thread pool to avoid blocking
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(self.executor, self._load_model)
            self.model_loaded = True
            logger.info("Inpainting model loaded successfully")
        except Exception as e:
            logger.error(f"Failed to load model: {e}")
            raise
    
    def _load_model(self):
        """Actual model loading (runs in thread pool)"""
        from lama_cleaner.model_manager import ModelManager
        from lama_cleaner.schema import Config
        
        self.model = ModelManager(
            name="lama",
            device="cpu",  # Use CPU for Azure Container Apps
            **Config().dict()
        )
    
    async def inpaint(self, image_data, mask_data):
        """
        Perform inpainting with concurrency control
        """
        async with self.semaphore:
            try:
                loop = asyncio.get_event_loop()
                result = await loop.run_in_executor(
                    self.executor,
                    self._inpaint_sync,
                    image_data,
                    mask_data
                )
                return result
            except Exception as e:
                logger.error(f"Inpainting failed: {e}")
                raise
    
    def _inpaint_sync(self, image_data, mask_data):
        """Synchronous inpainting (runs in thread pool)"""
        # Actual inpainting logic
        return self.model(image_data, mask_data)
    
    def is_model_loaded(self):
        return self.model_loaded

# Global instance
inpainting_service = InpaintingService(max_workers=3)
```

### 3.4 Azure Container Apps Configuration

**Azure Container Apps YAML** (`azure-container-app.yaml`):

```yaml
properties:
  configuration:
    activeRevisionsMode: Single
    ingress:
      external: true
      targetPort: 8000
      transport: auto
      allowInsecure: false
      corsPolicy:
        allowedOrigins:
          - "https://your-frontend.vercel.app"
        allowedMethods:
          - GET
          - POST
          - OPTIONS
        allowedHeaders:
          - "*"
        maxAge: 3600
    secrets:
      - name: api-key
        value: "your-secret-api-key"
    registries:
      - server: youracr.azurecr.io
        username: youracr
        passwordSecretRef: acr-password
  template:
    containers:
      - name: scanscribe-backend
        image: youracr.azurecr.io/scanscribe-backend:latest
        resources:
          cpu: 2.0
          memory: 4Gi
        env:
          - name: ENVIRONMENT
            value: "production"
          - name: LOG_LEVEL
            value: "INFO"
          - name: MAX_WORKERS
            value: "3"
          - name: CORS_ORIGINS
            value: "https://your-frontend.vercel.app"
          - name: WORKER_TIMEOUT
            value: "120"
          - name: GRACEFUL_TIMEOUT
            value: "30"
        probes:
          liveness:
            httpGet:
              path: /health
              port: 8000
              scheme: HTTP
            initialDelaySeconds: 30
            periodSeconds: 30
            timeoutSeconds: 10
            failureThreshold: 3
            successThreshold: 1
          readiness:
            httpGet:
              path: /ready
              port: 8000
              scheme: HTTP
            initialDelaySeconds: 40
            periodSeconds: 10
            timeoutSeconds: 10
            failureThreshold: 3
            successThreshold: 1
          startup:
            httpGet:
              path: /health
              port: 8000
              scheme: HTTP
            initialDelaySeconds: 0
            periodSeconds: 5
            timeoutSeconds: 3
            failureThreshold: 12
    scale:
      minReplicas: 1
      maxReplicas: 10
      rules:
        - name: http-scaling
          http:
            metadata:
              concurrentRequests: "10"
        - name: cpu-scaling
          custom:
            type: cpu
            metadata:
              type: Utilization
              value: "70"
        - name: memory-scaling
          custom:
            type: memory
            metadata:
              type: Utilization
              value: "80"
```

**Azure CLI Deployment Commands**:

```bash
# Create resource group
az group create --name scanscribe-rg --location eastus

# Create Container Apps environment
az containerapp env create \
  --name scanscribe-env \
  --resource-group scanscribe-rg \
  --location eastus

# Create container app
az containerapp create \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --environment scanscribe-env \
  --image youracr.azurecr.io/scanscribe-backend:latest \
  --target-port 8000 \
  --ingress external \
  --cpu 2.0 \
  --memory 4Gi \
  --min-replicas 1 \
  --max-replicas 10 \
  --env-vars \
    ENVIRONMENT=production \
    LOG_LEVEL=INFO \
    MAX_WORKERS=3

# Enable scale to zero (optional for cost optimization)
az containerapp update \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --min-replicas 0 \
  --scale-rule-name http-scaling \
  --scale-rule-type http \
  --scale-rule-http-concurrency 10
```

**Performance Optimization Best Practices**:

1. **Startup Probe**: Added to handle slow model initialization (up to 60 seconds)
2. **Multi-Metric Scaling**: Scales based on HTTP requests, CPU, and memory
3. **Scale to Zero**: Optional cost optimization for non-production environments
4. **Graceful Shutdown**: 30-second timeout allows in-flight requests to complete
5. **Resource Limits**: 2 CPU / 4GB RAM balances performance and cost

## 4. Frontend Production Optimization (Vercel)

### 4.1 Code Splitting and Lazy Loading

```typescript
// frontend/src/App.tsx
import React, { lazy, Suspense } from 'react';
import LoadingSpinner from './components/LoadingSpinner';

// Lazy load heavy components with prefetch hints
const CanvasEditor = lazy(() => 
  import(/* webpackChunkName: "canvas-editor", webpackPrefetch: true */ './components/CanvasEditor')
);
const DocumentUpload = lazy(() => 
  import(/* webpackChunkName: "document-upload" */ './components/DocumentUpload')
);
const ExportOptionsModal = lazy(() => 
  import(/* webpackChunkName: "export-modal" */ './components/ExportOptionsModal')
);

function App() {
  return (
    <Suspense fallback={<LoadingSpinner size="large" message="Loading..." />}>
      {/* App content */}
    </Suspense>
  );
}
```

**Optimization Strategy**:
- Prefetch critical components (CanvasEditor) during idle time
- Separate chunks for heavy dependencies (Konva, PDF.js)
- Dynamic imports reduce initial bundle by 60-75%

### 4.2 Vite Configuration for Production

```typescript
// frontend/vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { visualizer } from 'rollup-plugin-visualizer';
import compression from 'vite-plugin-compression';

export default defineConfig({
  plugins: [
    react({
      // Enable React Fast Refresh
      fastRefresh: true,
      // Optimize React production build
      babel: {
        plugins: [
          ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }]
        ]
      }
    }),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'robots.txt', 'apple-touch-icon.png'],
      manifest: {
        name: 'ScanScribe',
        short_name: 'ScanScribe',
        description: 'AI-powered PDF editor',
        theme_color: '#ffffff',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/your-backend\.azurecontainerapps\.io\/api\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 300 // 5 minutes
              },
              cacheableResponse: {
                statuses: [0, 200]
              },
              networkTimeoutSeconds: 10
            }
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'image-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 86400 // 24 hours
              }
            }
          }
        ]
      }
    }),
    // Gzip and Brotli compression
    compression({
      algorithm: 'gzip',
      ext: '.gz'
    }),
    compression({
      algorithm: 'brotliCompress',
      ext: '.br'
    }),
    // Bundle analyzer (only in analyze mode)
    process.env.ANALYZE && visualizer({
      open: true,
      gzipSize: true,
      brotliSize: true
    })
  ],
  build: {
    target: 'es2015',
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
        pure_funcs: ['console.log', 'console.info', 'console.debug']
      },
      mangle: {
        safari10: true
      }
    },
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          // Vendor chunks
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom')) {
              return 'react-vendor';
            }
            if (id.includes('konva') || id.includes('react-konva')) {
              return 'konva-vendor';
            }
            if (id.includes('pdfjs-dist') || id.includes('pdf-lib')) {
              return 'pdf-vendor';
            }
            if (id.includes('axios')) {
              return 'axios-vendor';
            }
            // Other node_modules
            return 'vendor';
          }
        },
        // Optimize chunk names for caching
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]'
      }
    },
    chunkSizeWarningLimit: 1000,
    // Enable source maps for production debugging (optional)
    sourcemap: process.env.SOURCE_MAP === 'true',
    // Optimize CSS
    cssCodeSplit: true,
    // Report compressed size
    reportCompressedSize: true
  },
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:8000',
        changeOrigin: true,
        secure: false
      }
    }
  },
  // Optimize dependencies
  optimizeDeps: {
    include: ['react', 'react-dom', 'axios'],
    exclude: ['@vite/client', '@vite/env']
  }
});
```

**Performance Improvements**:
- Brotli compression reduces bundle size by additional 15-20%
- Manual chunking prevents vendor bundle bloat
- PWA caching improves repeat visit performance by 80%
- Tree-shaking removes unused code automatically
- CSS code splitting reduces initial load time

### 4.3 Vercel Configuration

**vercel.json**:

```json
{
  "version": 2,
  "builds": [
    {
      "src": "package.json",
      "use": "@vercel/static-build",
      "config": {
        "distDir": "dist"
      }
    }
  ],
  "routes": [
    {
      "src": "/api/(.*)",
      "dest": "https://your-backend.azurecontainerapps.io/api/$1"
    },
    {
      "src": "/(.*)",
      "dest": "/index.html"
    }
  ],
  "env": {
    "VITE_API_URL": "https://your-backend.azurecontainerapps.io"
  },
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "X-Content-Type-Options",
          "value": "nosniff"
        },
        {
          "key": "X-Frame-Options",
          "value": "DENY"
        },
        {
          "key": "X-XSS-Protection",
          "value": "1; mode=block"
        },
        {
          "key": "Referrer-Policy",
          "value": "strict-origin-when-cross-origin"
        },
        {
          "key": "Permissions-Policy",
          "value": "camera=(), microphone=(), geolocation=()"
        }
      ]
    },
    {
      "source": "/assets/(.*)",
      "headers": [
        {
          "key": "Cache-Control",
          "value": "public, max-age=31536000, immutable"
        }
      ]
    },
    {
      "source": "/(.*).js",
      "headers": [
        {
          "key": "Cache-Control",
          "value": "public, max-age=31536000, immutable"
        }
      ]
    },
    {
      "source": "/(.*).css",
      "headers": [
        {
          "key": "Cache-Control",
          "value": "public, max-age=31536000, immutable"
        }
      ]
    },
    {
      "source": "/index.html",
      "headers": [
        {
          "key": "Cache-Control",
          "value": "public, max-age=0, must-revalidate"
        }
      ]
    }
  ],
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://your-backend.azurecontainerapps.io/api/:path*"
    }
  ]
}
```

**package.json Build Scripts**:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "build:analyze": "ANALYZE=true vite build",
    "preview": "vite preview",
    "lint": "eslint . --ext ts,tsx --report-unused-disable-directives --max-warnings 0",
    "type-check": "tsc --noEmit"
  }
}
```

**Vercel Edge Network Optimization**:

1. **Automatic Compression**: Vercel automatically serves Brotli/Gzip based on client support
2. **Edge Caching**: Static assets cached at 100+ edge locations globally
3. **Smart CDN**: Automatic cache invalidation on new deployments
4. **Image Optimization**: Use Vercel Image Optimization for dynamic images
5. **Analytics**: Enable Vercel Analytics for Core Web Vitals monitoring

**Environment Variables** (Set in Vercel Dashboard):

```bash
VITE_API_URL=https://your-backend.azurecontainerapps.io
VITE_ENVIRONMENT=production
VITE_ENABLE_ANALYTICS=true
```

### 4.4 Performance Monitoring

**Web Vitals Tracking**:

```typescript
// frontend/src/utils/webVitals.ts
import { onCLS, onFID, onFCP, onLCP, onTTFB } from 'web-vitals';

function sendToAnalytics(metric: any) {
  // Send to your analytics endpoint
  const body = JSON.stringify(metric);
  const url = '/api/analytics';

  // Use `navigator.sendBeacon()` if available, falling back to `fetch()`
  if (navigator.sendBeacon) {
    navigator.sendBeacon(url, body);
  } else {
    fetch(url, { body, method: 'POST', keepalive: true });
  }
}

export function reportWebVitals() {
  onCLS(sendToAnalytics);
  onFID(sendToAnalytics);
  onFCP(sendToAnalytics);
  onLCP(sendToAnalytics);
  onTTFB(sendToAnalytics);
}
```

**Usage in main.tsx**:

```typescript
// frontend/src/main.tsx
import { reportWebVitals } from './utils/webVitals';

// Report web vitals in production
if (import.meta.env.PROD) {
  reportWebVitals();
}
```

## 5. Monitoring and Observability

### 5.1 Azure Monitor Integration

**Application Insights Configuration**:

```python
# backend/app/utils/monitoring.py
from opencensus.ext.azure.log_exporter import AzureLogHandler
from opencensus.ext.azure.trace_exporter import AzureExporter
from opencensus.trace.samplers import ProbabilitySampler
from opencensus.trace import config_integration
import logging
import os

# Configure Application Insights
INSTRUMENTATION_KEY = os.getenv('APPINSIGHTS_INSTRUMENTATION_KEY')

def setup_monitoring():
    if INSTRUMENTATION_KEY:
        # Configure trace integration
        config_integration.trace_integrations(['requests', 'logging'])
        
        # Setup trace exporter
        tracer = AzureExporter(
            connection_string=f'InstrumentationKey={INSTRUMENTATION_KEY}'
        )
        
        # Setup log handler
        logger = logging.getLogger(__name__)
        logger.addHandler(AzureLogHandler(
            connection_string=f'InstrumentationKey={INSTRUMENTATION_KEY}'
        ))
        
        return tracer
    return None

# Custom metrics tracking
from opencensus.stats import aggregation as aggregation_module
from opencensus.stats import measure as measure_module
from opencensus.stats import stats as stats_module
from opencensus.stats import view as view_module
from opencensus.tags import tag_map as tag_map_module

# Define custom metrics
inpainting_duration_measure = measure_module.MeasureFloat(
    "inpainting_duration",
    "Duration of inpainting operations",
    "ms"
)

export_size_measure = measure_module.MeasureInt(
    "export_file_size",
    "Size of exported PDF files",
    "bytes"
)

# Create views for metrics
inpainting_duration_view = view_module.View(
    "inpainting_duration_distribution",
    "Distribution of inpainting operation durations",
    [],
    inpainting_duration_measure,
    aggregation_module.DistributionAggregation([50, 100, 200, 500, 1000, 2000, 5000])
)

export_size_view = view_module.View(
    "export_file_size_distribution",
    "Distribution of exported file sizes",
    [],
    export_size_measure,
    aggregation_module.DistributionAggregation([100000, 500000, 1000000, 5000000, 10000000])
)
```

**Metrics Endpoint**:

```python
# backend/app/api/metrics.py
from fastapi import APIRouter
from prometheus_client import Counter, Histogram, Gauge, generate_latest
from fastapi.responses import Response
import time

router = APIRouter()

# Define Prometheus metrics
request_count = Counter(
    'http_requests_total',
    'Total HTTP requests',
    ['method', 'endpoint', 'status']
)

request_duration = Histogram(
    'http_request_duration_seconds',
    'HTTP request duration',
    ['method', 'endpoint']
)

inpainting_duration = Histogram(
    'inpainting_duration_seconds',
    'Inpainting operation duration',
    buckets=[0.5, 1, 2, 5, 10, 30, 60]
)

active_requests = Gauge(
    'active_requests',
    'Number of active requests'
)

model_memory_usage = Gauge(
    'model_memory_usage_bytes',
    'Memory usage of ML model'
)

@router.get("/metrics")
async def metrics():
    """Prometheus metrics endpoint"""
    return Response(
        content=generate_latest(),
        media_type="text/plain"
    )
```

### 5.2 Request Tracing Middleware

```python
# backend/app/middleware/tracing.py
from fastapi import Request
import time
import uuid
import logging

logger = logging.getLogger(__name__)

async def request_tracing_middleware(request: Request, call_next):
    """
    Middleware for request tracing and performance monitoring
    """
    # Generate request ID
    request_id = str(uuid.uuid4())
    request.state.request_id = request_id
    
    # Start timer
    start_time = time.time()
    
    # Add request ID to logs
    logger.info(
        f"Request started",
        extra={
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "client_ip": request.client.host
        }
    )
    
    # Process request
    try:
        response = await call_next(request)
        
        # Calculate duration
        duration = time.time() - start_time
        
        # Log completion
        logger.info(
            f"Request completed",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": duration * 1000
            }
        )
        
        # Add request ID to response headers
        response.headers["X-Request-ID"] = request_id
        
        return response
        
    except Exception as e:
        duration = time.time() - start_time
        logger.error(
            f"Request failed",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "duration_ms": duration * 1000,
                "error": str(e)
            },
            exc_info=True
        )
        raise
```

## 6. Error Handling and Resilience

### 6.1 Structured Logging

```python
# backend/app/utils/logging_config.py
import logging
import json
from datetime import datetime

class JSONFormatter(logging.Formatter):
    def format(self, record):
        log_data = {
            "timestamp": datetime.utcnow().isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno
        }
        
        if record.exc_info:
            log_data["exception"] = self.formatException(record.exc_info)
        
        if hasattr(record, 'request_id'):
            log_data["request_id"] = record.request_id
        
        return json.dumps(log_data)

def setup_logging():
    handler = logging.StreamHandler()
    handler.setFormatter(JSONFormatter())
    
    root_logger = logging.getLogger()
    root_logger.addHandler(handler)
    root_logger.setLevel(logging.INFO)
```

### 6.2 Circuit Breaker Pattern

```python
# backend/app/utils/circuit_breaker.py
from enum import Enum
from datetime import datetime, timedelta
import asyncio
from typing import Callable, Any

class CircuitState(Enum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"

class CircuitBreaker:
    """
    Circuit breaker pattern for external service calls
    """
    def __init__(
        self,
        failure_threshold: int = 5,
        timeout: int = 60,
        expected_exception: type = Exception
    ):
        self.failure_threshold = failure_threshold
        self.timeout = timeout
        self.expected_exception = expected_exception
        self.failure_count = 0
        self.last_failure_time = None
        self.state = CircuitState.CLOSED
    
    async def call(self, func: Callable, *args, **kwargs) -> Any:
        """
        Execute function with circuit breaker protection
        """
        if self.state == CircuitState.OPEN:
            if self._should_attempt_reset():
                self.state = CircuitState.HALF_OPEN
            else:
                raise Exception("Circuit breaker is OPEN")
        
        try:
            result = await func(*args, **kwargs)
            self._on_success()
            return result
        except self.expected_exception as e:
            self._on_failure()
            raise e
    
    def _should_attempt_reset(self) -> bool:
        """Check if enough time has passed to attempt reset"""
        return (
            self.last_failure_time and
            datetime.now() - self.last_failure_time >= timedelta(seconds=self.timeout)
        )
    
    def _on_success(self):
        """Reset circuit breaker on success"""
        self.failure_count = 0
        self.state = CircuitState.CLOSED
    
    def _on_failure(self):
        """Handle failure"""
        self.failure_count += 1
        self.last_failure_time = datetime.now()
        
        if self.failure_count >= self.failure_threshold:
            self.state = CircuitState.OPEN

# Usage example
inpainting_circuit_breaker = CircuitBreaker(
    failure_threshold=3,
    timeout=30,
    expected_exception=Exception
)
```

### 6.3 Retry Logic with Exponential Backoff

```typescript
// frontend/src/utils/retry.ts
interface RetryOptions {
  maxRetries?: number;
  initialDelay?: number;
  maxDelay?: number;
  backoffMultiplier?: number;
  retryableStatuses?: number[];
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 10000,
    backoffMultiplier = 2,
    retryableStatuses = [408, 429, 500, 502, 503, 504]
  } = options;

  let lastError: Error;
  let delay = initialDelay;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;

      // Don't retry if it's the last attempt
      if (attempt === maxRetries) {
        break;
      }

      // Check if error is retryable
      const isRetryable = 
        error.response?.status && 
        retryableStatuses.includes(error.response.status);

      if (!isRetryable) {
        throw error;
      }

      // Log retry attempt
      console.warn(
        `Request failed (attempt ${attempt + 1}/${maxRetries + 1}). ` +
        `Retrying in ${delay}ms...`,
        error.message
      );

      // Wait before retrying
      await new Promise(resolve => setTimeout(resolve, delay));

      // Increase delay for next attempt
      delay = Math.min(delay * backoffMultiplier, maxDelay);
    }
  }

  throw lastError!;
}

// Usage in API client
import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 30000
});

// Add retry interceptor
api.interceptors.response.use(
  response => response,
  async error => {
    const config = error.config;

    // Don't retry if already retried max times
    if (!config || config.__retryCount >= 2) {
      return Promise.reject(error);
    }

    config.__retryCount = config.__retryCount || 0;
    config.__retryCount += 1;

    // Retry with exponential backoff
    const delay = Math.min(1000 * Math.pow(2, config.__retryCount), 10000);
    await new Promise(resolve => setTimeout(resolve, delay));

    return api(config);
  }
);
```

### 6.4 Frontend Error Boundary

```typescript
// frontend/src/components/ErrorBoundary.tsx
import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    
    // Send to monitoring service
    if (window.location.hostname !== 'localhost') {
      // Send error to monitoring service
      fetch('/api/log-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: error.toString(),
          errorInfo: errorInfo.componentStack,
          timestamp: new Date().toISOString()
        })
      }).catch(console.error);
    }
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary">
          <h1>Something went wrong</h1>
          <p>We're sorry for the inconvenience. Please try refreshing the page.</p>
          <button onClick={() => window.location.reload()}>
            Refresh Page
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
```

## 6. Deployment Process

### 6.1 Backend Deployment (Azure)

```bash
# Build and push Docker image
az acr build --registry youracr \
  --image scanscribe-backend:latest \
  --file backend/Dockerfile \
  backend/

# Deploy to Container Apps
az containerapp update \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --image youracr.azurecr.io/scanscribe-backend:latest
```

### 6.2 Frontend Deployment (Vercel)

```bash
# Install Vercel CLI
npm install -g vercel

# Deploy to production
cd frontend
vercel --prod
```

## 7. Testing Strategy

### 7.1 PDF Rendering Fix Testing
- Manual testing with various PDF files
- Automated screenshot comparison tests
- Performance testing for large PDFs

### 7.2 Compression Testing
- Compare file sizes before/after compression
- Visual quality assessment
- Performance benchmarks

### 7.3 Production Readiness Testing
- Load testing with concurrent users
- Health check endpoint validation
- Failover and recovery testing

## 8. Rollback Plan

### 8.1 Backend Rollback
```bash
# Rollback to previous revision
az containerapp revision list --name scanscribe-backend --resource-group scanscribe-rg
az containerapp revision activate --revision <previous-revision-name>
```

### 8.2 Frontend Rollback
```bash
# Rollback via Vercel dashboard or CLI
vercel rollback <deployment-url>
```

## 9. Cost Optimization Strategies

### 9.1 Azure Container Apps Cost Optimization

**Scale-to-Zero Configuration**:
```bash
# Enable scale to zero for non-production environments
az containerapp update \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --min-replicas 0 \
  --scale-rule-name http-scaling \
  --scale-rule-type http \
  --scale-rule-http-concurrency 10
```

**Cost Optimization Best Practices**:

1. **Right-Sizing Resources**:
   - Start with 1 CPU / 2GB RAM and scale up based on metrics
   - Monitor CPU and memory utilization (target 60-70%)
   - Use Azure Cost Management to track spending

2. **Efficient Scaling Rules**:
   - Set appropriate concurrency limits (10-20 requests per replica)
   - Use CPU/memory-based scaling for predictable workloads
   - Implement scale-to-zero for dev/staging environments

3. **Request Optimization**:
   - Implement request batching where possible
   - Use connection pooling for database connections
   - Cache frequently accessed data

4. **Storage Optimization**:
   - Use Azure Blob Storage for temporary files (cheaper than container storage)
   - Implement automatic cleanup of old files
   - Use lifecycle management policies

**Estimated Monthly Costs** (Production):
- Container Apps (2 CPU, 4GB, 1-5 replicas): $50-250/month
- Container Registry: $5/month
- Application Insights: $10-50/month
- Blob Storage: $5-20/month
- **Total**: ~$70-325/month depending on traffic

### 9.2 Vercel Cost Optimization

**Bandwidth Optimization**:
- Enable automatic image optimization
- Use Vercel's built-in compression
- Implement proper caching headers
- Lazy load images and heavy components

**Build Optimization**:
- Use incremental static regeneration (ISR) where applicable
- Minimize build times with efficient dependencies
- Cache node_modules in CI/CD

**Estimated Monthly Costs**:
- Vercel Pro Plan: $20/month (includes 100GB bandwidth)
- Additional bandwidth: $40/TB
- **Total**: ~$20-60/month for typical usage

### 9.3 Monitoring Cost Optimization

**Log Management**:
```python
# backend/app/utils/logging_config.py
import logging
import os

def setup_logging():
    log_level = os.getenv('LOG_LEVEL', 'INFO')
    
    # Use WARNING in production to reduce log volume
    if os.getenv('ENVIRONMENT') == 'production':
        log_level = 'WARNING'
    
    logging.basicConfig(
        level=getattr(logging, log_level),
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    )
    
    # Sample logs in production (10% sampling)
    if os.getenv('ENVIRONMENT') == 'production':
        logging.getLogger().addFilter(SamplingFilter(sample_rate=0.1))

class SamplingFilter(logging.Filter):
    def __init__(self, sample_rate=0.1):
        self.sample_rate = sample_rate
        self.counter = 0
    
    def filter(self, record):
        self.counter += 1
        return self.counter % int(1 / self.sample_rate) == 0
```

## 10. Success Metrics

### 10.1 Performance Metrics
- PDF rendering success rate: 99%+
- Compression ratio: 40-60% file size reduction
- Backend response time: <2s for inpainting (P95)
- Frontend load time: <2s on 3G (First Contentful Paint)
- Time to Interactive: <3s
- Largest Contentful Paint: <2.5s

### 10.2 Reliability Metrics
- Uptime: 99.9% (SLA target)
- Error rate: <0.1%
- Failed request rate: <0.5%
- Mean Time to Recovery (MTTR): <15 minutes

### 10.3 Scalability Metrics
- Concurrent users supported: 100+
- Requests per second: 50+
- Auto-scaling response time: <30 seconds
- Cold start time: <10 seconds

### 10.4 Cost Metrics
- Cost per 1000 requests: <$0.50
- Monthly infrastructure cost: <$400
- Cost per active user: <$2/month

## 11. Pre-Deployment Checklist

### 11.1 Backend Checklist

**Security**:
- [ ] All secrets stored in Azure Key Vault or environment variables
- [ ] CORS configured with specific origins (no wildcards)
- [ ] Rate limiting enabled (100 req/min per IP)
- [ ] HTTPS enforced for all endpoints
- [ ] Security headers configured (CSP, HSTS, etc.)
- [ ] Input validation on all endpoints
- [ ] SQL injection protection (if using database)
- [ ] File upload size limits enforced

**Performance**:
- [ ] Multi-stage Docker build implemented
- [ ] Gunicorn with 3+ workers configured
- [ ] Health check endpoints (/health, /ready) working
- [ ] Request timeouts configured (60s)
- [ ] Connection pooling enabled
- [ ] Caching strategy implemented
- [ ] Static file serving optimized

**Monitoring**:
- [ ] Structured logging (JSON format) enabled
- [ ] Application Insights configured
- [ ] Prometheus metrics endpoint exposed
- [ ] Error tracking configured
- [ ] Performance monitoring enabled
- [ ] Alert rules configured

**Testing**:
- [ ] Unit tests passing (>80% coverage)
- [ ] Integration tests passing
- [ ] Load testing completed (50+ concurrent users)
- [ ] Security scanning completed
- [ ] Dependency vulnerability scan passed

### 11.2 Frontend Checklist

**Performance**:
- [ ] Code splitting implemented
- [ ] Lazy loading for heavy components
- [ ] Bundle size <500KB (initial load)
- [ ] Images optimized and compressed
- [ ] Fonts optimized (woff2 format)
- [ ] Service worker configured
- [ ] Cache headers configured
- [ ] Compression enabled (Brotli/Gzip)

**SEO & Accessibility**:
- [ ] Meta tags configured
- [ ] Open Graph tags added
- [ ] Favicon and app icons added
- [ ] robots.txt configured
- [ ] Sitemap generated
- [ ] ARIA labels on interactive elements
- [ ] Keyboard navigation working
- [ ] Screen reader tested

**Security**:
- [ ] Environment variables configured
- [ ] API keys not exposed in client code
- [ ] Content Security Policy configured
- [ ] XSS protection enabled
- [ ] HTTPS enforced

**Testing**:
- [ ] Unit tests passing
- [ ] E2E tests passing
- [ ] Cross-browser testing completed
- [ ] Mobile responsiveness verified
- [ ] Lighthouse score >90

### 11.3 Infrastructure Checklist

**Azure Container Apps**:
- [ ] Resource group created
- [ ] Container registry configured
- [ ] Container app environment created
- [ ] Container app deployed
- [ ] Custom domain configured (optional)
- [ ] SSL certificate configured
- [ ] Scaling rules configured
- [ ] Health probes configured
- [ ] Environment variables set
- [ ] Monitoring enabled

**Vercel**:
- [ ] Project connected to Git repository
- [ ] Environment variables configured
- [ ] Custom domain configured (optional)
- [ ] SSL certificate auto-provisioned
- [ ] Build settings optimized
- [ ] Preview deployments enabled
- [ ] Analytics enabled

**CI/CD**:
- [ ] GitHub Actions workflow configured
- [ ] Automated tests in pipeline
- [ ] Automated deployments configured
- [ ] Rollback strategy documented
- [ ] Deployment notifications configured

### 11.4 Documentation Checklist

- [ ] README.md updated with deployment instructions
- [ ] API documentation generated
- [ ] Environment variables documented
- [ ] Architecture diagram created
- [ ] Runbook for common issues created
- [ ] Disaster recovery plan documented
- [ ] Monitoring dashboard configured

## 12. Post-Deployment Monitoring

### 12.1 First 24 Hours

**Immediate Checks**:
1. Verify all endpoints responding (200 OK)
2. Check health check endpoints
3. Monitor error rates in Application Insights
4. Verify auto-scaling working correctly
5. Check log aggregation working
6. Test critical user flows

**Metrics to Watch**:
- Response times (P50, P95, P99)
- Error rates
- Memory usage
- CPU utilization
- Request throughput
- Active connections

### 12.2 First Week

**Performance Validation**:
1. Analyze Core Web Vitals from real users
2. Review slow query logs
3. Identify performance bottlenecks
4. Optimize based on real usage patterns
5. Adjust scaling rules if needed

**Cost Monitoring**:
1. Review Azure cost analysis
2. Check Vercel bandwidth usage
3. Optimize resource allocation
4. Identify cost optimization opportunities

### 12.3 Ongoing Monitoring

**Weekly Reviews**:
- Review error logs and trends
- Check performance metrics
- Analyze user behavior
- Review cost reports
- Update dependencies

**Monthly Reviews**:
- Security audit
- Performance optimization review
- Cost optimization review
- Capacity planning
- Disaster recovery drill

## 13. Troubleshooting Guide

### 13.1 Common Issues

**Issue: Container fails to start**
- Check logs: `az containerapp logs show --name scanscribe-backend --resource-group scanscribe-rg`
- Verify environment variables are set correctly
- Check health probe configuration
- Verify Docker image builds successfully locally

**Issue: High memory usage**
- Check for memory leaks in inpainting service
- Verify proper cleanup of temporary files
- Adjust worker count or memory limits
- Implement garbage collection triggers

**Issue: Slow response times**
- Check Application Insights for slow requests
- Verify database connection pooling
- Check for N+1 query problems
- Review caching strategy
- Consider scaling up resources

**Issue: Frontend not loading**
- Check browser console for errors
- Verify API endpoint configuration
- Check CORS settings
- Verify Vercel deployment succeeded
- Check CDN cache status

### 13.2 Emergency Procedures

**Rollback Procedure**:
```bash
# Backend rollback
az containerapp revision list --name scanscribe-backend --resource-group scanscribe-rg
az containerapp revision activate --revision <previous-revision>

# Frontend rollback
vercel rollback <deployment-url>
```

**Scale Down Procedure** (if costs spike):
```bash
# Reduce max replicas
az containerapp update \
  --name scanscribe-backend \
  --resource-group scanscribe-rg \
  --max-replicas 2
```

**Emergency Maintenance Mode**:
```typescript
// frontend/src/config.ts
export const MAINTENANCE_MODE = import.meta.env.VITE_MAINTENANCE_MODE === 'true';

// Show maintenance page if enabled
if (MAINTENANCE_MODE) {
  return <MaintenancePage />;
}
```

## 14. Future Enhancements

### 14.1 Short-term (1-3 months)
- Progressive Web App (PWA) capabilities
- Offline mode support
- Advanced compression options (user-selectable quality)
- Batch processing for multiple documents
- PDF annotation features

### 14.2 Medium-term (3-6 months)
- Real-time collaboration features
- OCR integration for text extraction
- Multi-language support
- Advanced AI features (auto-cropping, deskewing)
- Mobile app (React Native)

### 14.3 Long-term (6-12 months)
- Enterprise features (SSO, team management)
- API for third-party integrations
- Webhook support
- Advanced analytics dashboard
- White-label solution
