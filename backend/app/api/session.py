import logging
from fastapi import APIRouter, HTTPException, status

from app.services.session_manager import SessionManager

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["session"])

# Initialize session manager
session_manager = SessionManager()


@router.delete(
    "/session/{session_id}",
    responses={
        200: {
            "description": "Session deleted successfully",
            "content": {
                "application/json": {
                    "example": {
                        "deleted": True,
                        "files_removed": 15
                    }
                }
            }
        },
        404: {"description": "Session not found"}
    }
)
async def delete_session(session_id: str):
    """
    Delete a session and all associated files.
    
    This endpoint removes all temporary files associated with a session,
    including uploaded documents, processed images, thumbnails, masks,
    and inpainted results.
    
    Args:
        session_id: UUID of the session to delete
        
    Returns:
        dict: Response with deletion status and count of files removed
        
    Raises:
        HTTPException: 404 if session not found
    """
    logger.info(f"Received delete request for session {session_id}")
    
    try:
        # Check if session exists
        session_path = session_manager.get_session_path(session_id)
        
        if not session_path.exists():
            logger.warning(f"Session not found: {session_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Session {session_id} not found. It may have already been deleted or expired."
            )
        
        # Clean up the session
        files_removed = session_manager.cleanup_session(session_id)
        
        logger.info(f"Session {session_id} deleted successfully: {files_removed} files removed")
        
        return {
            "deleted": True,
            "files_removed": files_removed
        }
        
    except HTTPException:
        # Re-raise HTTP exceptions
        raise
    except Exception as e:
        # Handle unexpected errors
        logger.error(f"Unexpected error during session deletion: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while deleting the session. Please try again."
        )
