import uuid
import shutil
import logging
from pathlib import Path
from datetime import datetime, timedelta
from typing import Optional

logger = logging.getLogger(__name__)


class SessionManager:
    """Manages temporary session directories for uploaded files and processed images."""
    
    def __init__(self, base_dir: str = "tmp/scanscribe"):
        """
        Initialize SessionManager with base directory for all sessions.
        
        Args:
            base_dir: Base directory path for storing session data
        """
        self.base_dir = Path(base_dir)
        self.base_dir.mkdir(parents=True, exist_ok=True)
        logger.info(f"SessionManager initialized with base directory: {self.base_dir}")
    
    def create_session(self) -> str:
        """
        Create a new session with UUID and directory structure.
        
        Creates the following directory structure:
        - {session_id}/
          - pages/
          - thumbnails/
          - masks/
          - inpainted/
        
        Returns:
            str: Generated session UUID
        """
        session_id = str(uuid.uuid4())
        session_path = self.base_dir / session_id
        
        # Create session directory and subdirectories
        session_path.mkdir(parents=True, exist_ok=True)
        (session_path / "pages").mkdir(exist_ok=True)
        (session_path / "thumbnails").mkdir(exist_ok=True)
        (session_path / "masks").mkdir(exist_ok=True)
        (session_path / "inpainted").mkdir(exist_ok=True)
        
        logger.info(f"Created session: {session_id}")
        return session_id
    
    def get_session_path(self, session_id: str) -> Path:
        """
        Get the Path object for a session directory.
        
        Args:
            session_id: UUID of the session
            
        Returns:
            Path: Path object pointing to the session directory
        """
        return self.base_dir / session_id
    
    def cleanup_session(self, session_id: str) -> int:
        """
        Delete all files in a session directory.
        
        Args:
            session_id: UUID of the session to clean up
            
        Returns:
            int: Number of files removed
        """
        session_path = self.get_session_path(session_id)
        
        if not session_path.exists():
            logger.warning(f"Session directory not found: {session_id}")
            return 0
        
        files_removed = 0
        
        # Count all files before deletion
        for item in session_path.rglob("*"):
            if item.is_file():
                files_removed += 1
        
        # Remove the entire session directory
        shutil.rmtree(session_path)
        logger.info(f"Cleaned up session {session_id}: {files_removed} files removed")
        
        return files_removed
    
    def cleanup_old_sessions(self, max_age_hours: int = 24) -> int:
        """
        Remove sessions older than the specified age.
        
        Args:
            max_age_hours: Maximum age in hours before a session is considered expired
            
        Returns:
            int: Number of sessions removed
        """
        if not self.base_dir.exists():
            logger.warning(f"Base directory not found: {self.base_dir}")
            return 0
        
        cutoff_time = datetime.now() - timedelta(hours=max_age_hours)
        sessions_removed = 0
        total_files_removed = 0
        
        # Iterate through all session directories
        for session_dir in self.base_dir.iterdir():
            if not session_dir.is_dir():
                continue
            
            # Check directory modification time
            dir_mtime = datetime.fromtimestamp(session_dir.stat().st_mtime)
            
            if dir_mtime < cutoff_time:
                session_id = session_dir.name
                files_removed = self.cleanup_session(session_id)
                sessions_removed += 1
                total_files_removed += files_removed
                logger.info(
                    f"Removed expired session {session_id} "
                    f"(age: {datetime.now() - dir_mtime}, files: {files_removed})"
                )
        
        if sessions_removed > 0:
            logger.info(
                f"Cleanup complete: {sessions_removed} sessions removed, "
                f"{total_files_removed} total files deleted"
            )
        else:
            logger.debug("No expired sessions found")
        
        return sessions_removed
