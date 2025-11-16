"""
Tests for SessionManager with Azure Blob Storage integration.

These tests verify:
- Session creation and metadata management
- File upload and download through blob storage
- Session cleanup (blob deletion)
- Error handling for connection failures and missing files
- Blob path format validation
"""

import pytest
import sys
import os
from unittest.mock import Mock, patch, MagicMock
from datetime import datetime, timedelta
from azure.core.exceptions import ResourceNotFoundError, AzureError

# Add parent directory to path for imports
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

# Import with mocked dependencies to avoid circular imports
with patch('app.services.session_manager.BlobStorageService'):
    from app.services.session_manager import SessionManager

from app.services.blob_storage_service import BlobStorageService


class TestSessionManagerBlobIntegration:
    """Test SessionManager integration with BlobStorageService."""
    
    @pytest.fixture
    def mock_blob_storage(self):
        """Create a mock BlobStorageService."""
        with patch('app.services.session_manager.BlobStorageService') as MockBlobStorage:
            mock_service = Mock(spec=BlobStorageService)
            MockBlobStorage.return_value = mock_service
            yield mock_service
    
    @pytest.fixture
    def session_manager(self, mock_blob_storage):
        """Create SessionManager with mocked blob storage."""
        return SessionManager()
    
    def test_create_session(self, session_manager):
        """Test session creation stores metadata in memory."""
        # Create session
        session_id = session_manager.create_session()
        
        # Verify session ID format (UUID)
        assert len(session_id) == 36
        assert session_id.count('-') == 4
        
        # Verify session exists in memory
        assert session_manager.session_exists(session_id)
        
        # Verify metadata structure
        assert session_id in session_manager.sessions
        metadata = session_manager.sessions[session_id]
        assert 'created_at' in metadata
        assert 'last_accessed' in metadata
        assert isinstance(metadata['created_at'], datetime)
        assert isinstance(metadata['last_accessed'], datetime)
    
    def test_session_exists(self, session_manager):
        """Test session existence check."""
        # Create session
        session_id = session_manager.create_session()
        
        # Verify exists
        assert session_manager.session_exists(session_id)
        
        # Verify non-existent session
        assert not session_manager.session_exists('non-existent-id')
    
    def test_update_session_access(self, session_manager):
        """Test updating session last accessed time."""
        # Create session
        session_id = session_manager.create_session()
        original_time = session_manager.sessions[session_id]['last_accessed']
        
        # Wait a moment and update
        import time
        time.sleep(0.01)
        session_manager.update_session_access(session_id)
        
        # Verify time was updated
        new_time = session_manager.sessions[session_id]['last_accessed']
        assert new_time > original_time
    
    def test_upload_file_to_session(self, session_manager, mock_blob_storage):
        """Test file upload to session subdirectory."""
        # Setup
        session_id = session_manager.create_session()
        test_data = b'test file content'
        
        # Configure mock
        mock_blob_storage.upload_file.return_value = f"sessions/{session_id}/pages/test.png"
        
        # Upload file
        blob_path = session_manager.upload_file_to_session(
            session_id, 'pages', 'test.png', test_data
        )
        
        # Verify blob storage was called correctly
        mock_blob_storage.upload_file.assert_called_once_with(
            session_id, 'pages/test.png', test_data
        )
        
        # Verify blob path format
        assert blob_path == f"sessions/{session_id}/pages/test.png"
    
    def test_download_file_from_session(self, session_manager, mock_blob_storage):
        """Test file download from session subdirectory."""
        # Setup
        session_id = session_manager.create_session()
        test_data = b'test file content'
        
        # Configure mock
        mock_blob_storage.download_file.return_value = test_data
        
        # Download file
        data = session_manager.download_file_from_session(
            session_id, 'pages', 'test.png'
        )
        
        # Verify blob storage was called correctly
        mock_blob_storage.download_file.assert_called_once_with(
            session_id, 'pages/test.png'
        )
        
        # Verify data
        assert data == test_data
    
    def test_download_missing_file(self, session_manager, mock_blob_storage):
        """Test error handling when downloading missing file."""
        # Setup
        session_id = session_manager.create_session()
        
        # Configure mock to raise ResourceNotFoundError
        mock_blob_storage.download_file.side_effect = ResourceNotFoundError("Blob not found")
        
        # Verify exception is raised
        with pytest.raises(ResourceNotFoundError):
            session_manager.download_file_from_session(
                session_id, 'pages', 'missing.png'
            )
    
    def test_cleanup_session(self, session_manager, mock_blob_storage):
        """Test session cleanup deletes blobs and removes metadata."""
        # Setup
        session_id = session_manager.create_session()
        
        # Configure mock
        mock_blob_storage.delete_session.return_value = 5  # 5 blobs deleted
        
        # Cleanup session
        blobs_removed = session_manager.cleanup_session(session_id)
        
        # Verify blob storage was called
        mock_blob_storage.delete_session.assert_called_once_with(session_id)
        
        # Verify return value
        assert blobs_removed == 5
        
        # Verify session removed from memory
        assert not session_manager.session_exists(session_id)
    
    def test_cleanup_nonexistent_session(self, session_manager, mock_blob_storage):
        """Test cleanup of non-existent session."""
        # Try to cleanup non-existent session
        blobs_removed = session_manager.cleanup_session('non-existent-id')
        
        # Verify no blob storage call
        mock_blob_storage.delete_session.assert_not_called()
        
        # Verify return value
        assert blobs_removed == 0
    
    def test_cleanup_session_with_blob_error(self, session_manager, mock_blob_storage):
        """Test session cleanup handles blob storage errors gracefully."""
        # Setup
        session_id = session_manager.create_session()
        
        # Configure mock to raise error
        mock_blob_storage.delete_session.side_effect = AzureError("Connection failed")
        
        # Cleanup session (should not raise exception)
        blobs_removed = session_manager.cleanup_session(session_id)
        
        # Verify return value indicates failure
        assert blobs_removed == 0
        
        # Verify session still removed from memory
        assert not session_manager.session_exists(session_id)
    
    def test_cleanup_old_sessions(self, session_manager, mock_blob_storage):
        """Test cleanup of expired sessions."""
        # Create multiple sessions
        session_ids = [session_manager.create_session() for _ in range(3)]
        
        # Make first two sessions old
        old_time = datetime.now() - timedelta(hours=25)
        for session_id in session_ids[:2]:
            session_manager.sessions[session_id]['created_at'] = old_time
            session_manager.sessions[session_id]['last_accessed'] = old_time
        
        # Configure mock
        mock_blob_storage.delete_session.return_value = 3  # 3 blobs per session
        
        # Cleanup old sessions (24 hour threshold)
        sessions_removed = session_manager.cleanup_old_sessions(max_age_hours=24)
        
        # Verify correct number of sessions removed
        assert sessions_removed == 2
        
        # Verify blob storage called for each old session
        assert mock_blob_storage.delete_session.call_count == 2
        
        # Verify old sessions removed from memory
        assert not session_manager.session_exists(session_ids[0])
        assert not session_manager.session_exists(session_ids[1])
        
        # Verify recent session still exists
        assert session_manager.session_exists(session_ids[2])
    
    def test_cleanup_old_sessions_no_expired(self, session_manager, mock_blob_storage):
        """Test cleanup when no sessions are expired."""
        # Create recent session
        session_id = session_manager.create_session()
        
        # Cleanup old sessions
        sessions_removed = session_manager.cleanup_old_sessions(max_age_hours=24)
        
        # Verify no sessions removed
        assert sessions_removed == 0
        
        # Verify no blob storage calls
        mock_blob_storage.delete_session.assert_not_called()
        
        # Verify session still exists
        assert session_manager.session_exists(session_id)
    
    def test_list_session_files_in_subdirectory(self, session_manager, mock_blob_storage):
        """Test listing files in a session subdirectory."""
        # Setup
        session_id = session_manager.create_session()
        
        # Configure mock to return files from multiple subdirectories
        mock_blob_storage.list_session_files.return_value = [
            'pages/page_001.png',
            'pages/page_002.png',
            'thumbnails/thumb_001.png',
            'masks/mask_001.png'
        ]
        
        # List files in pages subdirectory
        files = session_manager.list_session_files_in_subdirectory(session_id, 'pages')
        
        # Verify blob storage was called
        mock_blob_storage.list_session_files.assert_called_once_with(session_id)
        
        # Verify only pages files returned (without subdirectory prefix)
        assert files == ['page_001.png', 'page_002.png']
    
    def test_blob_path_format(self, session_manager, mock_blob_storage):
        """Test that blob paths match required format: sessions/{session_id}/{filename}."""
        # Setup
        session_id = session_manager.create_session()
        test_data = b'test'
        
        # Configure mock to capture and return the blob path
        def capture_upload(sid, filename, data):
            return f"sessions/{sid}/{filename}"
        
        mock_blob_storage.upload_file.side_effect = capture_upload
        
        # Upload files to different subdirectories
        paths = []
        for subdir in ['pages', 'thumbnails', 'masks', 'inpainted']:
            path = session_manager.upload_file_to_session(
                session_id, subdir, 'test.png', test_data
            )
            paths.append(path)
        
        # Verify all paths match the required format
        for path in paths:
            assert path.startswith(f"sessions/{session_id}/")
            assert '/' in path[len(f"sessions/{session_id}/"):]  # Has subdirectory


if __name__ == '__main__':
    pytest.main([__file__, '-v'])
