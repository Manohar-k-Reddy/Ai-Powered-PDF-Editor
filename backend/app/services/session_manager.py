import uuid
import logging
from datetime import datetime, timedelta
from typing import Optional, Dict
from app.services.blob_storage_service import BlobStorageService

logger = logging.getLogger(__name__)


class SessionManager:
    """Manages temporary sessions for uploaded files and processed images using Azure Blob Storage."""
    
    def __init__(self):
        """
        Initialize SessionManager with blob storage service.
        Session metadata is kept in memory for fast access.
        """
        self.blob_storage = BlobStorageService()
        # In-memory session metadata: {session_id: {'created_at': datetime, 'last_accessed': datetime}}
        self.sessions: Dict[str, Dict[str, datetime]] = {}
        logger.info("SessionManager initialized with Azure Blob Storage")
    
    def create_session(self) -> str:
        """
        Create a new session with UUID.
        
        Session files will be stored in blob storage with the path format:
        sessions/{session_id}/{subdirectory}/{filename}
        
        Subdirectories used:
        - pages/
        - thumbnails/
        - masks/
        - inpainted/
        
        Returns:
            str: Generated session UUID
        """
        session_id = str(uuid.uuid4())
        
        # Store session metadata in memory
        now = datetime.now()
        self.sessions[session_id] = {
            'created_at': now,
            'last_accessed': now
        }
        
        logger.info(f"Created session: {session_id}")
        return session_id
    
    def session_exists(self, session_id: str) -> bool:
        """
        Check if a session exists in memory.
        
        Args:
            session_id: UUID of the session
            
        Returns:
            bool: True if session exists, False otherwise
        """
        return session_id in self.sessions
    
    def update_session_access(self, session_id: str) -> None:
        """
        Update the last accessed time for a session.
        
        Args:
            session_id: UUID of the session
        """
        if session_id in self.sessions:
            self.sessions[session_id]['last_accessed'] = datetime.now()
    
    def upload_file_to_session(
        self, 
        session_id: str, 
        subdirectory: str, 
        filename: str, 
        data: bytes
    ) -> str:
        """
        Upload a file to a session's subdirectory in blob storage.
        
        Args:
            session_id: UUID of the session
            subdirectory: Subdirectory name (e.g., 'pages', 'thumbnails', 'masks', 'inpainted')
            filename: Name of the file
            data: File content as bytes
            
        Returns:
            str: Blob path
        """
        blob_filename = f"{subdirectory}/{filename}"
        return self.blob_storage.upload_file(session_id, blob_filename, data)
    
    def download_file_from_session(
        self, 
        session_id: str, 
        subdirectory: str, 
        filename: str
    ) -> bytes:
        """
        Download a file from a session's subdirectory in blob storage.
        
        Args:
            session_id: UUID of the session
            subdirectory: Subdirectory name (e.g., 'pages', 'thumbnails', 'masks', 'inpainted')
            filename: Name of the file
            
        Returns:
            bytes: File content
        """
        blob_filename = f"{subdirectory}/{filename}"
        return self.blob_storage.download_file(session_id, blob_filename)
    
    def list_session_files_in_subdirectory(
        self, 
        session_id: str, 
        subdirectory: str
    ) -> list:
        """
        List all files in a session's subdirectory.
        
        Args:
            session_id: UUID of the session
            subdirectory: Subdirectory name (e.g., 'pages', 'thumbnails', 'masks', 'inpainted')
            
        Returns:
            list: List of filenames in the subdirectory
        """
        all_files = self.blob_storage.list_session_files(session_id)
        prefix = f"{subdirectory}/"
        return [f[len(prefix):] for f in all_files if f.startswith(prefix)]
    
    def cleanup_session(self, session_id: str) -> int:
        """
        Delete all blobs for a session.
        
        Args:
            session_id: UUID of the session to clean up
            
        Returns:
            int: Number of blobs removed
        """
        if session_id not in self.sessions:
            logger.warning(f"Session not found in memory: {session_id}")
            return 0
        
        try:
            # Delete all blobs for this session
            blobs_removed = self.blob_storage.delete_session(session_id)
            
            # Remove from in-memory metadata
            del self.sessions[session_id]
            
            logger.info(f"Cleaned up session {session_id}: {blobs_removed} blobs removed")
            return blobs_removed
            
        except Exception as e:
            logger.error(f"Failed to cleanup session {session_id}: {e}")
            # Still remove from memory even if blob deletion fails
            if session_id in self.sessions:
                del self.sessions[session_id]
            return 0
    
    def cleanup_old_sessions(self, max_age_hours: int = 24) -> int:
        """
        Remove sessions older than the specified age based on in-memory metadata.
        
        Note: Azure Blob Storage lifecycle management will handle blob deletion
        after 48 hours. This method cleans up in-memory session metadata.
        
        Args:
            max_age_hours: Maximum age in hours before a session is considered expired
            
        Returns:
            int: Number of sessions removed
        """
        cutoff_time = datetime.now() - timedelta(hours=max_age_hours)
        sessions_removed = 0
        total_blobs_removed = 0
        
        # Get list of expired sessions
        expired_sessions = []
        for session_id, metadata in self.sessions.items():
            last_accessed = metadata.get('last_accessed', metadata['created_at'])
            if last_accessed < cutoff_time:
                expired_sessions.append(session_id)
        
        # Clean up expired sessions
        for session_id in expired_sessions:
            metadata = self.sessions[session_id]
            last_accessed = metadata.get('last_accessed', metadata['created_at'])
            age = datetime.now() - last_accessed
            
            try:
                blobs_removed = self.blob_storage.delete_session(session_id)
                del self.sessions[session_id]
                sessions_removed += 1
                total_blobs_removed += blobs_removed
                
                logger.info(
                    f"Removed expired session {session_id} "
                    f"(age: {age}, blobs: {blobs_removed})"
                )
            except Exception as e:
                logger.error(f"Failed to remove expired session {session_id}: {e}")
                # Remove from memory even if blob deletion fails
                if session_id in self.sessions:
                    del self.sessions[session_id]
        
        if sessions_removed > 0:
            logger.info(
                f"Cleanup complete: {sessions_removed} sessions removed, "
                f"{total_blobs_removed} total blobs deleted"
            )
        else:
            logger.debug("No expired sessions found")
        
        return sessions_removed
