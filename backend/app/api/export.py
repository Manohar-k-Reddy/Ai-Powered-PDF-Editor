import base64
import logging
import json
from pathlib import Path
from typing import List
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import FileResponse

from app.models.export_request import ExportRequest
from app.services.session_manager import SessionManager
from app.services.pdf_processor import PDFProcessor
from app.services.document_registry import DocumentRegistry

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["export"])

# Initialize services
session_manager = SessionManager()
pdf_processor = PDFProcessor()
document_registry = DocumentRegistry()


@router.post(
    "/export",
    response_class=FileResponse,
    responses={
        200: {
            "content": {"application/pdf": {}},
            "description": "PDF file download"
        },
        400: {"description": "Invalid request"},
        404: {"description": "Document not found"},
        500: {"description": "Export failed"}
    }
)
async def export_pdf(request: ExportRequest) -> FileResponse:
    """
    Export edited document as PDF.
    
    Accepts base64-encoded images for each page, compiles them into a PDF,
    and returns the file for download.
    
    Args:
        request: ExportRequest with document_id and page image data
        
    Returns:
        FileResponse: PDF file with Content-Disposition: attachment header
        
    Raises:
        HTTPException: 400 for invalid requests, 404 if document not found,
                      500 for processing errors
    """
    logger.info(f"Received export request for document {request.document_id}")
    
    try:
        # Get session ID from document registry
        session_id = document_registry.get_session_id(request.document_id)
        
        if not session_id:
            logger.warning(f"Document not found: {request.document_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Document {request.document_id} not found. The session may have expired."
            )
        
        session_path = session_manager.get_session_path(session_id)
        
        if not session_path.exists():
            logger.warning(f"Session directory not found: {session_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Session not found. The session may have expired."
            )
        
        # Validate that pages are provided
        if not request.pages or len(request.pages) == 0:
            logger.warning("No pages provided in export request")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No pages provided. At least one page is required for export."
            )
        
        # Create export directory for final images
        export_dir = session_path / "export"
        export_dir.mkdir(exist_ok=True)
        
        # Decode and save each page image
        image_paths: List[str] = []
        
        for page_data in request.pages:
            try:
                # Decode base64 image data
                image_bytes = base64.b64decode(page_data.image_data)
                
                # Save image to export directory
                image_filename = f"final_page_{page_data.page_number:03d}.png"
                image_path = export_dir / image_filename
                
                with open(image_path, 'wb') as f:
                    f.write(image_bytes)
                
                image_paths.append(str(image_path))
                logger.debug(f"Saved export page {page_data.page_number}: {image_path}")
                
            except Exception as e:
                logger.error(f"Error decoding page {page_data.page_number}: {e}")
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Invalid image data for page {page_data.page_number}. "
                           f"Ensure images are properly base64-encoded."
                )
        
        # Load original filename from metadata
        metadata_path = session_path / "metadata.json"
        original_filename = "document"
        
        if metadata_path.exists():
            try:
                with open(metadata_path, 'r') as f:
                    metadata = json.load(f)
                    original_filename = metadata.get('original_filename', 'document')
            except Exception as e:
                logger.warning(f"Could not load metadata: {e}")
        
        # Compile images to PDF with optional compression
        # Use request.compress parameter (defaults to True for backward compatibility)
        pdf_path = pdf_processor.compile_images_to_pdf(
            image_paths=image_paths,
            output_path=str(export_dir),
            original_filename=original_filename,
            compress=request.compress
        )
        
        # Prepare filename for download
        pdf_filename = Path(pdf_path).name
        
        # Get file size for Content-Length header
        pdf_file_size = Path(pdf_path).stat().st_size
        
        logger.info(
            f"Export complete: {pdf_filename} "
            f"(size: {pdf_file_size:,} bytes, compressed: {request.compress})"
        )
        
        # Return PDF file with attachment header and Content-Length
        return FileResponse(
            path=pdf_path,
            media_type="application/pdf",
            filename=pdf_filename,
            headers={
                "Content-Disposition": f'attachment; filename="{pdf_filename}"',
                "Content-Length": str(pdf_file_size)
            }
        )
        
    except HTTPException:
        # Re-raise HTTP exceptions
        raise
    except Exception as e:
        # Handle unexpected errors
        logger.error(f"Unexpected error during export: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while exporting the PDF. Please try again."
        )
