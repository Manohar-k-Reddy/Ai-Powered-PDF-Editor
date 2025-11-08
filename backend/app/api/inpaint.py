import base64
import logging
from pathlib import Path
from fastapi import APIRouter, HTTPException, status
from PIL import Image
import io

from app.models.inpaint_request import InpaintRequest
from app.models.inpaint_response import InpaintResponse
from app.models.error_response import ErrorResponse
from app.services.session_manager import SessionManager
from app.services.document_registry import DocumentRegistry
from app.services.inpainting_service import InpaintingService
from app.services.service_registry import set_inpainting_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["inpaint"])

# Initialize services
session_manager = SessionManager()
document_registry = DocumentRegistry()

# Initialize inpainting service with LaMa model
print("=" * 60)
print("Initializing LaMa Inpainting Service...")
print("=" * 60)

try:
    # Get the absolute path to the model file
    # The model should be in backend/models/lama.onnx
    current_dir = Path(__file__).parent.parent.parent  # Go up to backend directory
    model_path = current_dir / "models" / "lama.onnx"
    
    print(f"Looking for LaMa model at: {model_path}")
    print(f"Model exists: {model_path.exists()}")
    
    if model_path.exists():
        print(f"Loading LaMa model...")
        inpainting_service = InpaintingService(str(model_path))
        print("✓ LaMa inpainting service initialized successfully!")
        logger.info("✓ LaMa inpainting service initialized successfully")
    else:
        print(f"❌ LaMa model not found at {model_path}")
        logger.warning(f"LaMa model not found at {model_path}. Inpainting will not be available.")
        inpainting_service = InpaintingService(None)
except Exception as e:
    print(f"❌ Failed to initialize inpainting service: {e}")
    logger.error(f"Failed to initialize inpainting service: {e}", exc_info=True)
    import traceback
    traceback.print_exc()
    inpainting_service = None

# Register inpainting service in the service registry for health checks
set_inpainting_service(inpainting_service)
print("✓ Inpainting service registered in service registry")

print("=" * 60)


@router.post(
    "/inpaint",
    response_model=InpaintResponse,
    status_code=status.HTTP_200_OK,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid request"},
        404: {"model": ErrorResponse, "description": "Document or page not found"},
        500: {"model": ErrorResponse, "description": "Inpainting failed"},
        503: {"model": ErrorResponse, "description": "Service unavailable"},
    }
)
async def inpaint_page(request: InpaintRequest) -> InpaintResponse:
    """
    Apply patch-based AI inpainting to remove content from a page.
    
    This endpoint implements a non-destructive inpainting workflow that preserves
    the original image quality. Instead of modifying the full page image, it:
    1. Crops only the masked region from the ORIGINAL page
    2. Processes the crop through the AI model
    3. Returns a patch with coordinates for frontend layering
    
    The original page image is never modified, preventing quality degradation
    from multiple inpainting operations.
    
    Args:
        request: InpaintRequest with document_id, page_number, and mask_data
        
    Returns:
        InpaintResponse: Patch URL, coordinates, dimensions, and processing time
        
    Raises:
        HTTPException: 400 for invalid requests, 404 for missing documents,
                      500 for processing failures, 503 for service unavailable
    """
    print(f"\n{'='*60}")
    print(f"PATCH-BASED INPAINT REQUEST RECEIVED")
    print(f"Document ID: {request.document_id}")
    print(f"Page Number: {request.page_number}")
    print(f"Mask Data Length: {len(request.mask_data)}")
    print(f"{'='*60}\n")
    
    logger.info(
        f"Received patch-based inpaint request for document {request.document_id}, "
        f"page {request.page_number}"
    )
    
    try:
        # Check if inpainting service is available
        print(f"Checking inpainting service...")
        print(f"Service is None: {inpainting_service is None}")
        if inpainting_service is not None:
            print(f"Model loaded: {inpainting_service.model_loaded}")
        
        if inpainting_service is None or not inpainting_service.model_loaded:
            print("❌ Inpainting service not available!")
            logger.error("Inpainting service is not available")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI inpainting service is currently unavailable. Please try again later."
            )
        
        print("✓ Inpainting service is available")
        
        # Get session ID from document registry
        session_id = document_registry.get_session_id(request.document_id)
        if not session_id:
            logger.warning(f"Document not found: {request.document_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Document {request.document_id} not found. Please upload a document first."
            )
        
        session_path = session_manager.get_session_path(session_id)
        
        # Decode base64 mask image
        try:
            mask_bytes = base64.b64decode(request.mask_data)
            mask_image = Image.open(io.BytesIO(mask_bytes))
            logger.info(f"Decoded mask image: {mask_image.size}, mode: {mask_image.mode}")
        except Exception as e:
            logger.error(f"Failed to decode mask image: {e}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid mask data. Please provide a valid base64-encoded image."
            )
        
        # ALWAYS use the original page from "pages" directory
        # This is critical for non-destructive workflow
        page_filename = f"page_{request.page_number:03d}.png"
        page_path = session_path / "pages" / page_filename
        
        logger.info(f"Using ORIGINAL page as base: {page_path}")
        
        if not page_path.exists():
            logger.warning(f"Page not found: {page_path}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Page {request.page_number} not found for document {request.document_id}."
            )
        
        # Save mask to temporary location
        masks_dir = session_path / "masks"
        masks_dir.mkdir(exist_ok=True)
        
        mask_filename = f"mask_{request.page_number:03d}.png"
        mask_path = masks_dir / mask_filename
        
        # Convert mask to grayscale if needed and save
        if mask_image.mode != 'L':
            mask_image = mask_image.convert('L')
        mask_image.save(mask_path, "PNG")
        
        logger.info(f"Saved mask to: {mask_path}")
        
        # Create patches directory in session path
        patches_dir = session_path / "patches"
        patches_dir.mkdir(exist_ok=True)
        
        # Generate unique patch filename with timestamp
        import time
        timestamp = int(time.time() * 1000)  # milliseconds for uniqueness
        patch_filename = f"patch_{request.page_number:03d}_{timestamp}.png"
        patch_path = patches_dir / patch_filename
        
        logger.info(f"Patch will be saved to: {patch_path}")
        
        # Call InpaintingService.inpaint_patch() with original image and mask
        logger.info("Starting patch-based inpainting process...")
        result = inpainting_service.inpaint_patch(
            image_path=str(page_path),
            mask_path=str(mask_path),
            output_path=str(patch_path)
        )
        
        logger.info(
            f"Patch-based inpainting completed in {result['processing_time']:.3f} seconds. "
            f"Patch saved to: {result['patch_path']}"
        )
        
        # Return InpaintResponse with patch URL and coordinates
        patch_url = f"/api/patches/{request.document_id}/{request.page_number}/{patch_filename}"
        
        return InpaintResponse(
            patch_url=patch_url,
            patch_x=result['x'],
            patch_y=result['y'],
            patch_width=result['width'],
            patch_height=result['height'],
            processing_time=result['processing_time']
        )
        
    except HTTPException:
        # Re-raise HTTP exceptions
        raise
    except RuntimeError as e:
        # Handle inpainting service errors
        logger.error(f"Inpainting service error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Inpainting failed: {str(e)}. Please try again or use a different mask."
        )
    except Exception as e:
        # Handle unexpected errors
        logger.error(f"Unexpected error during inpainting: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred during inpainting. Please try again."
        )
