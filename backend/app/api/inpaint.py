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
    Apply AI inpainting to remove content from a page.
    
    Accepts a document ID, page number, and base64-encoded mask image.
    The mask should be a binary image where white pixels indicate areas
    to inpaint and black pixels indicate areas to preserve.
    
    Args:
        request: InpaintRequest with document_id, page_number, and mask_data
        
    Returns:
        InpaintResponse: URL to inpainted image and processing time
        
    Raises:
        HTTPException: 400 for invalid requests, 404 for missing documents,
                      500 for processing failures, 503 for service unavailable
    """
    print(f"\n{'='*60}")
    print(f"INPAINT REQUEST RECEIVED")
    print(f"Document ID: {request.document_id}")
    print(f"Page Number: {request.page_number}")
    print(f"Mask Data Length: {len(request.mask_data)}")
    print(f"{'='*60}\n")
    
    logger.info(
        f"Received inpaint request for document {request.document_id}, "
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
        
        # Load page image - use inpainted version if it exists, otherwise use original
        inpainted_dir = session_path / "inpainted"
        inpainted_filename = f"inpainted_{request.page_number:03d}.png"
        inpainted_path = inpainted_dir / inpainted_filename
        
        # Check if an inpainted version already exists (from previous inpainting operations)
        if inpainted_path.exists():
            page_path = inpainted_path
            logger.info(f"Using existing inpainted image as base: {page_path}")
        else:
            # Use original page if no inpainted version exists
            page_filename = f"page_{request.page_number:03d}.png"
            page_path = session_path / "pages" / page_filename
            logger.info(f"Using original page as base: {page_path}")
        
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
        
        # Ensure inpainted directory exists (may have been created earlier)
        inpainted_dir.mkdir(exist_ok=True)
        
        # Output path is already defined above (inpainted_path)
        # This will overwrite the existing inpainted image if it exists
        
        # Call InpaintingService.inpaint() with image and mask
        logger.info("Starting inpainting process...")
        processing_time = inpainting_service.inpaint(
            image_path=str(page_path),
            mask_path=str(mask_path),
            output_path=str(inpainted_path)
        )
        
        logger.info(
            f"Inpainting completed in {processing_time:.3f} seconds. "
            f"Result saved to: {inpainted_path}"
        )
        
        # Return InpaintResponse with inpainted_image_url and processing_time
        inpainted_url = f"/api/pages/{request.document_id}/{request.page_number}/inpainted"
        
        return InpaintResponse(
            inpainted_image_url=inpainted_url,
            processing_time=processing_time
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
