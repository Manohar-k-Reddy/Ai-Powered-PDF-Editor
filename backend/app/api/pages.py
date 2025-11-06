import logging
from pathlib import Path
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import FileResponse

from app.services.session_manager import SessionManager
from app.services.document_registry import DocumentRegistry

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["pages"])

# Initialize services
session_manager = SessionManager()
document_registry = DocumentRegistry()


@router.get(
    "/pages/{document_id}/{page_number}",
    response_class=FileResponse,
    responses={
        404: {"description": "Page not found"}
    }
)
async def get_page(document_id: str, page_number: int) -> FileResponse:
    """
    Serve full-resolution PNG image for a specific page.
    
    Args:
        document_id: UUID of the document
        page_number: Page number (1-indexed)
        
    Returns:
        FileResponse: PNG image at 300 DPI
        
    Raises:
        HTTPException: 404 if page not found
    """
    logger.debug(f"Request for page: document={document_id}, page={page_number}")
    
    # Get session ID from document registry
    session_id = document_registry.get_session_id(document_id)
    
    if not session_id:
        logger.warning(f"Document not found in registry: {document_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document {document_id} not found"
        )
    
    # Get session path
    session_path = session_manager.get_session_path(session_id)
    
    if not session_path.exists():
        logger.warning(f"Session directory not found: {session_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session expired or not found"
        )
    
    # Construct page file path
    page_filename = f"page_{page_number:03d}.png"
    page_path = session_path / "pages" / page_filename
    
    if not page_path.exists():
        logger.warning(f"Page file not found: {page_path}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Page {page_number} not found for document {document_id}"
        )
    
    logger.debug(f"Serving page: {page_path}")
    
    return FileResponse(
        path=str(page_path),
        media_type="image/png",
        filename=page_filename
    )


@router.get(
    "/thumbnails/{document_id}/{page_number}",
    response_class=FileResponse,
    responses={
        404: {"description": "Thumbnail not found"}
    }
)
async def get_thumbnail(document_id: str, page_number: int) -> FileResponse:
    """
    Serve thumbnail PNG image for a specific page.
    
    Args:
        document_id: UUID of the document
        page_number: Page number (1-indexed)
        
    Returns:
        FileResponse: PNG thumbnail at 150px width
        
    Raises:
        HTTPException: 404 if thumbnail not found
    """
    logger.debug(f"Request for thumbnail: document={document_id}, page={page_number}")
    
    # Get session ID from document registry
    session_id = document_registry.get_session_id(document_id)
    
    if not session_id:
        logger.warning(f"Document not found in registry: {document_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document {document_id} not found"
        )
    
    # Get session path
    session_path = session_manager.get_session_path(session_id)
    
    if not session_path.exists():
        logger.warning(f"Session directory not found: {session_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session expired or not found"
        )
    
    # Construct thumbnail file path
    thumb_filename = f"thumb_{page_number:03d}.png"
    thumb_path = session_path / "thumbnails" / thumb_filename
    
    if not thumb_path.exists():
        logger.warning(f"Thumbnail file not found: {thumb_path}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Thumbnail for page {page_number} not found for document {document_id}"
        )
    
    logger.debug(f"Serving thumbnail: {thumb_path}")
    
    return FileResponse(
        path=str(thumb_path),
        media_type="image/png",
        filename=thumb_filename
    )


@router.get(
    "/pages/{document_id}/{page_number}/inpainted",
    response_class=FileResponse,
    responses={
        404: {"description": "Inpainted page not found"}
    }
)
async def get_inpainted_page(document_id: str, page_number: int) -> FileResponse:
    """
    Serve inpainted PNG image for a specific page.
    
    Args:
        document_id: UUID of the document
        page_number: Page number (1-indexed)
        
    Returns:
        FileResponse: Inpainted PNG image
        
    Raises:
        HTTPException: 404 if inpainted page not found
    """
    logger.debug(f"Request for inpainted page: document={document_id}, page={page_number}")
    
    # Get session ID from document registry
    session_id = document_registry.get_session_id(document_id)
    
    if not session_id:
        logger.warning(f"Document not found in registry: {document_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document {document_id} not found"
        )
    
    # Get session path
    session_path = session_manager.get_session_path(session_id)
    
    if not session_path.exists():
        logger.warning(f"Session directory not found: {session_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session expired or not found"
        )
    
    # Construct inpainted file path
    inpainted_filename = f"inpainted_{page_number:03d}.png"
    inpainted_path = session_path / "inpainted" / inpainted_filename
    
    if not inpainted_path.exists():
        logger.warning(f"Inpainted file not found: {inpainted_path}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Inpainted page {page_number} not found for document {document_id}"
        )
    
    logger.debug(f"Serving inpainted page: {inpainted_path}")
    
    return FileResponse(
        path=str(inpainted_path),
        media_type="image/png",
        filename=inpainted_filename
    )


@router.get(
    "/patches/{document_id}/{page_number}/{filename}",
    response_class=FileResponse,
    responses={
        404: {"description": "Patch not found"}
    }
)
async def get_patch(document_id: str, page_number: int, filename: str) -> FileResponse:
    """
    Serve an inpainted patch image.
    
    This endpoint serves individual patch images created by the patch-based
    inpainting workflow. Patches are small regions that have been inpainted
    and are layered on top of the original image in the frontend.
    
    Args:
        document_id: UUID of the document
        page_number: Page number (1-indexed)
        filename: Patch filename (e.g., "patch_001_1234567890.png")
        
    Returns:
        FileResponse: PNG patch image with appropriate cache headers
        
    Raises:
        HTTPException: 404 if patch not found
    """
    logger.debug(f"Request for patch: document={document_id}, page={page_number}, file={filename}")
    
    # Get session ID from document registry
    session_id = document_registry.get_session_id(document_id)
    
    if not session_id:
        logger.warning(f"Document not found in registry: {document_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document {document_id} not found"
        )
    
    # Get session path
    session_path = session_manager.get_session_path(session_id)
    
    if not session_path.exists():
        logger.warning(f"Session directory not found: {session_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session expired or not found"
        )
    
    # Construct patch file path
    patch_path = session_path / "patches" / filename
    
    if not patch_path.exists():
        logger.warning(f"Patch file not found: {patch_path}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Patch {filename} not found for document {document_id}"
        )
    
    logger.debug(f"Serving patch: {patch_path}")
    
    # Return file with appropriate cache headers
    # Patches are immutable (filename includes timestamp), so cache for 1 hour
    return FileResponse(
        path=str(patch_path),
        media_type="image/png",
        filename=filename,
        headers={
            "Cache-Control": "public, max-age=3600",
            "ETag": f'"{filename}"'
        }
    )
