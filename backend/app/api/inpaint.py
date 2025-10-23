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

# Initialize inpainting service (model path can be configured)
# For now, we'll initialize without a model path for testing
# In production, this should point to the actual LaMa ONNX model
try:
    # Try to load model if it exists
    model_path = Path("models/lama.onnx")
    if model_path.exists():
        inpainting_service = InpaintingService(str(model_path))
    else:
        logger.warning("LaMa model not found. Inpainting service initialized without model.")
        inpainting_service = InpaintingService(None)
except Exception as e:
    logger.error(f"Failed to initialize inpainting service: {e}")
    inpainting_service = None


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
    logger.info(
        f"Received inpaint request for document {request.document_id}, "
        f"page {request.page_number}"
    )
    
    try:
        # Check if inpainting service is available
        if inpainting_service is None or not inpainting_service.model_loaded:
            logger.error("Inpainting service is not available")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI inpainting service is currently unavailable. Please try again later."
            )
        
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
        
        # Load original page image from session directory
        page_filename = f"page_{request.page_number:03d}.png"
        page_path = session_path / "pages" / page_filename
        
        if not page_path.exists():
            logger.warning(f"Page not found: {page_path}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Page {request.page_number} not found for document {request.document_id}."
            )
        
        logger.info(f"Loading original page: {page_path}")
        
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
        
        # Prepare output path for inpainted image
        inpainted_dir = session_path / "inpainted"
        inpainted_dir.mkdir(exist_ok=True)
        
        inpainted_filename = f"inpainted_{request.page_number:03d}.png"
        inpainted_path = inpainted_dir / inpainted_filename
        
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
