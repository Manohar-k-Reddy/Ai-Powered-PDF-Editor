import uuid
import logging
from datetime import datetime, timedelta
from typing import Optional, Dict
from app.services.blob_storage_service import BlobStorageService

logger = logging.getLogger(__name__)


class SessionManager:
    """Manages temporary sessions for uploaded files and processed images using Azure Blob Storage."""
    
    def __init__(self, test_mode: bool = False):
        """
        Initialize SessionManager with blob storage service.
        Session metadata is kept in memory for fast access.
        
        Args:
            test_mode: If True, use in-memory storage for testing
        """
        import os
        # Check for TESTING environment variable
        is_testing = os.getenv('TESTING', 'false').lower() == 'true'
        test_mode = test_mode or is_testing
        
        self.blob_storage = BlobStorageService(test_mode=test_mode)
        # In-memory session metadata: {session_id: {'created_at': datetime, 'last_accessed': datetime}}
        self.sessions: Dict[str, Dict[str, datetime]] = {}
        logger.info(f"SessionManager initialized with Azure Blob Storage (test_mode={test_mode})")
    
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
        import json
        
        session_id = str(uuid.uuid4())
        
        # Store session metadata in memory
        now = datetime.now()
        self.sessions[session_id] = {
            'created_at': now,
            'last_accessed': now
        }
        
        # Also store session metadata in blob storage for cross-worker persistence
        try:
            metadata = {
                'created_at': now.isoformat(),
                'last_accessed': now.isoformat()
            }
            metadata_json = json.dumps(metadata).encode('utf-8')
            
            # Store in a special metadata subdirectory
            self.blob_storage.blob_service_client.get_blob_client(
                container=self.blob_storage.container_name,
                blob=f"{session_id}/metadata/session.json"
            ).upload_blob(metadata_json, overwrite=True)
            
            logger.debug(f"Stored session metadata in blob storage for {session_id}")
        except Exception as e:
            logger.warning(f"Failed to store session metadata in blob storage: {e}")
        
        logger.info(f"Created session: {session_id}")
        return session_id
    
    def session_exists(self, session_id: str) -> bool:
        """
        Check if a session exists by checking blob storage.
        Falls back to in-memory check for backward compatibility.
        
        Args:
            session_id: UUID of the session
            
        Returns:
            bool: True if session exists, False otherwise
        """
        import json
        from azure.core.exceptions import ResourceNotFoundError
        
        # First check in-memory cache
        if session_id in self.sessions:
            return True
        
        # Check blob storage for session metadata
        try:
            blob_client = self.blob_storage.blob_service_client.get_blob_client(
                container=self.blob_storage.container_name,
                blob=f"{session_id}/metadata/session.json"
            )
            
            # Try to download metadata
            data = blob_client.download_blob().readall()
            metadata = json.loads(data.decode('utf-8'))
            
            # Load into memory cache
            self.sessions[session_id] = {
                'created_at': datetime.fromisoformat(metadata['created_at']),
                'last_accessed': datetime.fromisoformat(metadata['last_accessed'])
            }
            
            logger.debug(f"Loaded session {session_id} from blob storage into memory")
            return True
            
        except ResourceNotFoundError:
            logger.debug(f"Session {session_id} not found in blob storage")
            return False
        except Exception as e:
            logger.error(f"Error checking session existence for {session_id}: {e}")
            return False
    
    def update_session_access(self, session_id: str) -> None:
        """
        Update the last accessed time for a session in memory and blob storage.
        
        Args:
            session_id: UUID of the session
        """
        import json
        
        now = datetime.now()
        
        # Update in-memory
        if session_id in self.sessions:
            self.sessions[session_id]['last_accessed'] = now
        
        # Update in blob storage
        try:
            metadata = {
                'created_at': self.sessions[session_id]['created_at'].isoformat() if session_id in self.sessions else now.isoformat(),
                'last_accessed': now.isoformat()
            }
            metadata_json = json.dumps(metadata).encode('utf-8')
            
            self.blob_storage.blob_service_client.get_blob_client(
                container=self.blob_storage.container_name,
                blob=f"{session_id}/metadata/session.json"
            ).upload_blob(metadata_json, overwrite=True)
            
            logger.debug(f"Updated session access time in blob storage for {session_id}")
        except Exception as e:
            logger.warning(f"Failed to update session access time in blob storage: {e}")
    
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
    
    def get_session_path(self, session_id: str):
        """
        Get session path for backward compatibility.
        
        Note: This method is deprecated and only exists for backward compatibility
        with code that hasn't been migrated to blob storage yet.
        
        Args:
            session_id: UUID of the session
            
        Returns:
            Path: Session directory path (for local storage compatibility)
        """
        from pathlib import Path
        import tempfile
        
        # For test mode or backward compatibility, create a temporary directory
        if self.blob_storage.test_mode:
            # Create temp directory structure for testing
            temp_dir = Path(tempfile.gettempdir()) / "scanscribe_test_sessions" / session_id
            temp_dir.mkdir(parents=True, exist_ok=True)
            
            # Create subdirectories
            for subdir in ['pages', 'thumbnails', 'masks', 'patches', 'export']:
                (temp_dir / subdir).mkdir(exist_ok=True)
            
            return temp_dir
        else:
            # For production, this should not be used
            # Return a temp directory but log a warning
            logger.warning(
                f"get_session_path() called in production mode for session {session_id}. "
                "This method is deprecated. Use blob storage methods instead."
            )
            temp_dir = Path(tempfile.gettempdir()) / "scanscribe_sessions" / session_id
            temp_dir.mkdir(parents=True, exist_ok=True)
            
            # Create subdirectories
            for subdir in ['pages', 'thumbnails', 'masks', 'patches', 'export']:
                (temp_dir / subdir).mkdir(exist_ok=True)
            
            return temp_dir
    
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
