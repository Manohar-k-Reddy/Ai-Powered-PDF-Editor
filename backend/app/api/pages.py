import logging
from fastapi import APIRouter, HTTPException, status

from app.services.session_manager import SessionManager
from app.services.document_registry import DocumentRegistry

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["pages"])

# Initialize services
session_manager = SessionManager()
document_registry = DocumentRegistry()


@router.get(
    "/pages/{document_id}/{page_number}",
    responses={
        404: {"description": "Page not found"}
    }
)
async def get_page(document_id: str, page_number: int):
    """
    Serve full-resolution PNG image for a specific page from blob storage.
    
    Args:
        document_id: UUID of the document
        page_number: Page number (1-indexed)
        
    Returns:
        Response: PNG image at 300 DPI
        
    Raises:
        HTTPException: 404 if page not found
    """
    from fastapi.responses import Response
    from azure.core.exceptions import ResourceNotFoundError
    
    logger.debug(f"Request for page: document={document_id}, page={page_number}")
    
    # Get session ID from document registry
    session_id = document_registry.get_session_id(document_id)
    
    if not session_id:
        logger.warning(f"Document not found in registry: {document_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document {document_id} not found"
        )
    
    # Check if session exists
    if not session_manager.session_exists(session_id):
        logger.warning(f"Session not found: {session_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session expired or not found"
        )
    
    # Download page from blob storage
    page_filename = f"page_{page_number:03d}.png"
    
    try:
        page_data = session_manager.download_file_from_session(
            session_id=session_id,
            subdirectory="pages",
            filename=page_filename
        )
        
        logger.debug(f"Serving page from blob storage: {page_filename} ({len(page_data)} bytes)")
        
        return Response(
            content=page_data,
            media_type="image/png",
            headers={
                "Content-Disposition": f'inline; filename="{page_filename}"'
            }
        )
        
    except ResourceNotFoundError:
        logger.warning(f"Page file not found in blob storage: {page_filename}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Page {page_number} not found for document {document_id}"
        )
    except Exception as e:
        logger.error(f"Error serving page {page_filename}: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve page image"
        )


@router.get(
    "/thumbnails/{document_id}/{page_number}",
    responses={
        404: {"description": "Thumbnail not found"}
    }
)
async def get_thumbnail(document_id: str, page_number: int):
    """
    Serve thumbnail PNG image for a specific page from blob storage.
    
    Args:
        document_id: UUID of the document
        page_number: Page number (1-indexed)
        
    Returns:
        Response: PNG thumbnail at 150px width
        
    Raises:
        HTTPException: 404 if thumbnail not found
    """
    from fastapi.responses import Response
    from azure.core.exceptions import ResourceNotFoundError
    
    logger.debug(f"Request for thumbnail: document={document_id}, page={page_number}")
    
    # Get session ID from document registry
    session_id = document_registry.get_session_id(document_id)
    
    if not session_id:
        logger.warning(f"Document not found in registry: {document_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document {document_id} not found"
        )
    
    # Check if session exists
    if not session_manager.session_exists(session_id):
        logger.warning(f"Session not found: {session_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session expired or not found"
        )
    
    # Download thumbnail from blob storage
    thumb_filename = f"thumb_{page_number:03d}.png"
    
    try:
        thumb_data = session_manager.download_file_from_session(
            session_id=session_id,
            subdirectory="thumbnails",
            filename=thumb_filename
        )
        
        logger.debug(f"Serving thumbnail from blob storage: {thumb_filename} ({len(thumb_data)} bytes)")
        
        return Response(
            content=thumb_data,
            media_type="image/png",
            headers={
                "Content-Disposition": f'inline; filename="{thumb_filename}"'
            }
        )
        
    except ResourceNotFoundError:
        logger.warning(f"Thumbnail file not found in blob storage: {thumb_filename}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Thumbnail for page {page_number} not found for document {document_id}"
        )
    except Exception as e:
        logger.error(f"Error serving thumbnail {thumb_filename}: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve thumbnail image"
        )


@router.get(
    "/pages/{document_id}/{page_number}/inpainted",
    responses={
        404: {"description": "Inpainted page not found"}
    }
)
async def get_inpainted_page(document_id: str, page_number: int):
    """
    Serve inpainted PNG image for a specific page from blob storage.
    
    Args:
        document_id: UUID of the document
        page_number: Page number (1-indexed)
        
    Returns:
        Response: Inpainted PNG image
        
    Raises:
        HTTPException: 404 if inpainted page not found
    """
    from fastapi.responses import Response
    from azure.core.exceptions import ResourceNotFoundError
    
    logger.debug(f"Request for inpainted page: document={document_id}, page={page_number}")
    
    # Get session ID from document registry
    session_id = document_registry.get_session_id(document_id)
    
    if not session_id:
        logger.warning(f"Document not found in registry: {document_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document {document_id} not found"
        )
    
    # Check if session exists
    if not session_manager.session_exists(session_id):
        logger.warning(f"Session not found: {session_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session expired or not found"
        )
    
    # Download inpainted page from blob storage
    inpainted_filename = f"inpainted_{page_number:03d}.png"
    
    try:
        inpainted_data = session_manager.download_file_from_session(
            session_id=session_id,
            subdirectory="inpainted",
            filename=inpainted_filename
        )
        
        logger.debug(f"Serving inpainted page from blob storage: {inpainted_filename} ({len(inpainted_data)} bytes)")
        
        return Response(
            content=inpainted_data,
            media_type="image/png",
            headers={
                "Content-Disposition": f'inline; filename="{inpainted_filename}"'
            }
        )
        
    except ResourceNotFoundError:
        logger.warning(f"Inpainted file not found in blob storage: {inpainted_filename}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Inpainted page {page_number} not found for document {document_id}"
        )
    except Exception as e:
        logger.error(f"Error serving inpainted page {inpainted_filename}: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve inpainted page image"
        )


@router.get(
    "/patches/{document_id}/{page_number}/{filename}",
    responses={
        404: {"description": "Patch not found"}
    }
)
async def get_patch(document_id: str, page_number: int, filename: str):
    """
    Serve an inpainted patch image from blob storage.
    
    This endpoint serves individual patch images created by the patch-based
    inpainting workflow. Patches are small regions that have been inpainted
    and are layered on top of the original image in the frontend.
    
    Args:
        document_id: UUID of the document
        page_number: Page number (1-indexed)
        filename: Patch filename (e.g., "patch_001_1234567890.png")
        
    Returns:
        Response: PNG patch image with appropriate cache headers
        
    Raises:
        HTTPException: 404 if patch not found
    """
    from fastapi.responses import Response
    from azure.core.exceptions import ResourceNotFoundError
    
    logger.debug(f"Request for patch: document={document_id}, page={page_number}, file={filename}")
    
    # Get session ID from document registry
    session_id = document_registry.get_session_id(document_id)
    
    if not session_id:
        logger.warning(f"Document not found in registry: {document_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document {document_id} not found"
        )
    
    # Check if session exists
    if not session_manager.session_exists(session_id):
        logger.warning(f"Session not found: {session_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session expired or not found"
        )
    
    # Download patch from blob storage
    try:
        patch_data = session_manager.download_file_from_session(
            session_id=session_id,
            subdirectory="patches",
            filename=filename
        )
        
        logger.debug(f"Serving patch from blob storage: {filename} ({len(patch_data)} bytes)")
        
        # Return file with appropriate cache headers
        # Patches are immutable (filename includes timestamp), so cache for 1 hour
        return Response(
            content=patch_data,
            media_type="image/png",
            headers={
                "Content-Disposition": f'inline; filename="{filename}"',
                "Cache-Control": "public, max-age=3600",
                "ETag": f'"{filename}"'
            }
        )
        
    except ResourceNotFoundError:
        logger.warning(f"Patch file not found in blob storage: {filename}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Patch {filename} not found for document {document_id}"
        )
    except Exception as e:
        logger.error(f"Error serving patch {filename}: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve patch image"
        )
