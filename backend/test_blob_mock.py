"""
Mock-based test for blob storage integration.
Tests the logic without requiring actual Azure credentials.
"""

import sys
import os
import uuid
from unittest.mock import Mock, MagicMock, patch
from datetime import datetime, timedelta

# Add app to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

from azure.core.exceptions import ResourceNotFoundError, AzureError


def test_blob_storage_service():
    """Test BlobStorageService with mocked Azure SDK."""
    print("\n=== Testing BlobStorageService (Mocked) ===\n")
    
    with patch.dict(os.environ, {'AZURE_STORAGE_CONNECTION_STRING': 'mock_connection_string'}):
        with patch('services.blob_storage_service.BlobServiceClient') as MockBlobServiceClient:
            # Setup mocks
            mock_blob_service = MagicMock()
            MockBlobServiceClient.from_connection_string.return_value = mock_blob_service
            
            mock_container = MagicMock()
            mock_blob_service.get_container_client.return_value = mock_container
            
            # Import after patching
            from services.blob_storage_service import BlobStorageService
            
            print("1. Initializing BlobStorageService...")
            blob_service = BlobStorageService()
            print("   ✓ Service initialized")
            
            # Test upload
            print("\n2. Testing file upload...")
            session_id = str(uuid.uuid4())
            test_data = b"test content"
            
            mock_blob_client = MagicMock()
            mock_blob_service.get_blob_client.return_value = mock_blob_client
            
            blob_path = blob_service.upload_file(session_id, "test.txt", test_data)
            
            # Verify upload was called
            mock_blob_client.upload_blob.assert_called_once_with(test_data, overwrite=True)
            print(f"   ✓ Upload called correctly")
            print(f"   ✓ Blob path: {blob_path}")
            
            # Verify path format
            expected_path = f"sessions/{session_id}/test.txt"
            if blob_path == expected_path:
                print(f"   ✓ Path format correct: {blob_path}")
            else:
                print(f"   ❌ Path format incorrect: {blob_path}")
                return False
            
            # Test download
            print("\n3. Testing file download...")
            mock_download_stream = MagicMock()
            mock_download_stream.readall.return_value = test_data
            mock_blob_client.download_blob.return_value = mock_download_stream
            
            downloaded = blob_service.download_file(session_id, "test.txt")
            
            if downloaded == test_data:
                print(f"   ✓ Download returned correct data")
            else:
                print(f"   ❌ Download data mismatch")
                return False
            
            # Test download missing file
            print("\n4. Testing error handling (missing file)...")
            mock_blob_client.download_blob.side_effect = ResourceNotFoundError("Not found")
            
            try:
                blob_service.download_file(session_id, "missing.txt")
                print("   ❌ Should have raised ResourceNotFoundError")
                return False
            except ResourceNotFoundError:
                print("   ✓ Correctly raised ResourceNotFoundError")
            
            # Reset side effect
            mock_blob_client.download_blob.side_effect = None
            
            # Test list files
            print("\n5. Testing file listing...")
            mock_blob1 = MagicMock()
            mock_blob1.name = f"sessions/{session_id}/file1.txt"
            mock_blob2 = MagicMock()
            mock_blob2.name = f"sessions/{session_id}/file2.txt"
            
            mock_container.list_blobs.return_value = [mock_blob1, mock_blob2]
            
            files = blob_service.list_session_files(session_id)
            
            if files == ["file1.txt", "file2.txt"]:
                print(f"   ✓ File listing correct: {files}")
            else:
                print(f"   ❌ File listing incorrect: {files}")
                return False
            
            # Test delete session
            print("\n6. Testing session deletion...")
            mock_container.list_blobs.return_value = [mock_blob1, mock_blob2]
            
            deleted_count = blob_service.delete_session(session_id)
            
            if deleted_count == 2:
                print(f"   ✓ Deleted {deleted_count} blobs")
            else:
                print(f"   ❌ Expected 2 deletions, got {deleted_count}")
                return False
            
            print("\n" + "="*50)
            print("✅ ALL BLOB STORAGE TESTS PASSED")
            print("="*50)
            return True


def test_session_manager():
    """Test SessionManager with mocked blob storage."""
    print("\n\n=== Testing SessionManager (Mocked) ===\n")
    
    with patch.dict(os.environ, {'AZURE_STORAGE_CONNECTION_STRING': 'mock_connection_string'}):
        with patch('services.blob_storage_service.BlobServiceClient'):
            with patch('services.session_manager.BlobStorageService') as MockBlobStorage:
                # Setup mock
                mock_blob_service = MagicMock()
                MockBlobStorage.return_value = mock_blob_service
                
                # Import after patching
                from services.session_manager import SessionManager
                
                print("1. Creating SessionManager...")
                session_manager = SessionManager()
                print("   ✓ SessionManager created")
                
                # Test create session
                print("\n2. Testing session creation...")
                session_id = session_manager.create_session()
                
                # Verify UUID format
                if len(session_id) == 36 and session_id.count('-') == 4:
                    print(f"   ✓ Session ID format valid: {session_id}")
                else:
                    print(f"   ❌ Invalid session ID: {session_id}")
                    return False
                
                # Verify session exists
                if session_manager.session_exists(session_id):
                    print("   ✓ Session exists in memory")
                else:
                    print("   ❌ Session not in memory")
                    return False
                
                # Verify metadata
                metadata = session_manager.sessions[session_id]
                if 'created_at' in metadata and 'last_accessed' in metadata:
                    print("   ✓ Session metadata correct")
                else:
                    print("   ❌ Session metadata missing")
                    return False
                
                # Test upload file
                print("\n3. Testing file upload...")
                test_data = b"page content"
                mock_blob_service.upload_file.return_value = f"sessions/{session_id}/pages/page1.png"
                
                blob_path = session_manager.upload_file_to_session(
                    session_id, 'pages', 'page1.png', test_data
                )
                
                # Verify blob storage was called correctly
                mock_blob_service.upload_file.assert_called_with(
                    session_id, 'pages/page1.png', test_data
                )
                print("   ✓ Upload delegated to blob storage correctly")
                
                # Test download file
                print("\n4. Testing file download...")
                mock_blob_service.download_file.return_value = test_data
                
                downloaded = session_manager.download_file_from_session(
                    session_id, 'pages', 'page1.png'
                )
                
                mock_blob_service.download_file.assert_called_with(
                    session_id, 'pages/page1.png'
                )
                
                if downloaded == test_data:
                    print("   ✓ Download returned correct data")
                else:
                    print("   ❌ Download data mismatch")
                    return False
                
                # Test list files in subdirectory
                print("\n5. Testing file listing...")
                mock_blob_service.list_session_files.return_value = [
                    'pages/page1.png',
                    'pages/page2.png',
                    'thumbnails/thumb1.png'
                ]
                
                files = session_manager.list_session_files_in_subdirectory(session_id, 'pages')
                
                if files == ['page1.png', 'page2.png']:
                    print(f"   ✓ File listing filtered correctly: {files}")
                else:
                    print(f"   ❌ File listing incorrect: {files}")
                    return False
                
                # Test cleanup session
                print("\n6. Testing session cleanup...")
                mock_blob_service.delete_session.return_value = 5
                
                blobs_removed = session_manager.cleanup_session(session_id)
                
                if blobs_removed == 5:
                    print(f"   ✓ Cleanup returned correct count: {blobs_removed}")
                else:
                    print(f"   ❌ Cleanup count incorrect: {blobs_removed}")
                    return False
                
                # Verify session removed from memory
                if not session_manager.session_exists(session_id):
                    print("   ✓ Session removed from memory")
                else:
                    print("   ❌ Session still in memory")
                    return False
                
                # Test cleanup old sessions
                print("\n7. Testing cleanup old sessions...")
                
                # Create multiple sessions
                session_ids = []
                for _ in range(3):
                    sid = session_manager.create_session()
                    session_ids.append(sid)
                
                # Make first two old
                old_time = datetime.now() - timedelta(hours=25)
                for sid in session_ids[:2]:
                    session_manager.sessions[sid]['created_at'] = old_time
                    session_manager.sessions[sid]['last_accessed'] = old_time
                
                mock_blob_service.delete_session.return_value = 3
                
                removed = session_manager.cleanup_old_sessions(max_age_hours=24)
                
                if removed == 2:
                    print(f"   ✓ Removed {removed} old sessions")
                else:
                    print(f"   ❌ Expected 2 removals, got {removed}")
                    return False
                
                # Verify old sessions removed, new one kept
                if (not session_manager.session_exists(session_ids[0]) and
                    not session_manager.session_exists(session_ids[1]) and
                    session_manager.session_exists(session_ids[2])):
                    print("   ✓ Old sessions removed, recent session kept")
                else:
                    print("   ❌ Session cleanup logic incorrect")
                    return False
                
                print("\n" + "="*50)
                print("✅ ALL SESSION MANAGER TESTS PASSED")
                print("="*50)
                return True


if __name__ == '__main__':
    print("="*50)
    print("BLOB STORAGE INTEGRATION TEST (MOCKED)")
    print("="*50)
    
    try:
        # Run tests
        blob_test_passed = test_blob_storage_service()
        session_test_passed = test_session_manager()
        
        # Summary
        print("\n\n" + "="*50)
        print("TEST SUMMARY")
        print("="*50)
        print(f"Blob Storage Service: {'✅ PASSED' if blob_test_passed else '❌ FAILED'}")
        print(f"Session Manager:      {'✅ PASSED' if session_test_passed else '❌ FAILED'}")
        print("="*50)
        
        # Exit with appropriate code
        sys.exit(0 if (blob_test_passed and session_test_passed) else 1)
        
    except Exception as e:
        print(f"\n❌ TEST FAILED WITH EXCEPTION: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
