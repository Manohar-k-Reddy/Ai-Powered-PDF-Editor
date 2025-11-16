"""
Standalone test script for blob storage integration.
Run this directly to test blob storage without pytest dependencies.
"""

import os
import sys
import uuid
from datetime import datetime

# Add app to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'app'))

# Check if Azure connection string is set
connection_string = os.getenv('AZURE_STORAGE_CONNECTION_STRING')
if not connection_string:
    print("❌ AZURE_STORAGE_CONNECTION_STRING not set")
    print("   Set it in your environment or .env file")
    sys.exit(1)

print("✓ Azure connection string found")

# Import services directly
from services.blob_storage_service import BlobStorageService

def test_blob_storage():
    """Test blob storage operations."""
    print("\n=== Testing Blob Storage Service ===\n")
    
    try:
        # Initialize service
        print("1. Initializing BlobStorageService...")
        blob_service = BlobStorageService()
        print("   ✓ Service initialized successfully")
        
        # Create test session ID
        session_id = str(uuid.uuid4())
        print(f"\n2. Test session ID: {session_id}")
        
        # Test file upload
        print("\n3. Testing file upload...")
        test_data = b"This is test file content for blob storage integration"
        test_filename = "test_file.txt"
        
        blob_path = blob_service.upload_file(session_id, test_filename, test_data)
        print(f"   ✓ File uploaded to: {blob_path}")
        
        # Verify blob path format
        expected_prefix = f"sessions/{session_id}/"
        if blob_path.startswith(expected_prefix):
            print(f"   ✓ Blob path format correct: sessions/{{session_id}}/{{filename}}")
        else:
            print(f"   ❌ Blob path format incorrect: {blob_path}")
            return False
        
        # Test file download
        print("\n4. Testing file download...")
        downloaded_data = blob_service.download_file(session_id, test_filename)
        
        if downloaded_data == test_data:
            print(f"   ✓ File downloaded successfully ({len(downloaded_data)} bytes)")
            print(f"   ✓ Content matches uploaded data")
        else:
            print(f"   ❌ Downloaded content doesn't match")
            return False
        
        # Test listing files
        print("\n5. Testing file listing...")
        files = blob_service.list_session_files(session_id)
        
        if test_filename in files:
            print(f"   ✓ File found in listing: {files}")
        else:
            print(f"   ❌ File not found in listing: {files}")
            return False
        
        # Test error handling - missing file
        print("\n6. Testing error handling (missing file)...")
        try:
            blob_service.download_file(session_id, "nonexistent.txt")
            print("   ❌ Should have raised ResourceNotFoundError")
            return False
        except Exception as e:
            print(f"   ✓ Correctly raised exception: {type(e).__name__}")
        
        # Test session cleanup
        print("\n7. Testing session cleanup...")
        deleted_count = blob_service.delete_session(session_id)
        print(f"   ✓ Deleted {deleted_count} blob(s)")
        
        # Verify files are deleted
        print("\n8. Verifying cleanup...")
        files_after = blob_service.list_session_files(session_id)
        
        if len(files_after) == 0:
            print(f"   ✓ All files deleted successfully")
        else:
            print(f"   ❌ Files still exist: {files_after}")
            return False
        
        print("\n" + "="*50)
        print("✅ ALL TESTS PASSED")
        print("="*50)
        return True
        
    except Exception as e:
        print(f"\n❌ TEST FAILED: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_session_manager():
    """Test session manager with blob storage."""
    print("\n\n=== Testing Session Manager ===\n")
    
    try:
        # Import session manager directly
        from services.session_manager import SessionManager
        
        print("1. Initializing SessionManager...")
        session_manager = SessionManager()
        print("   ✓ SessionManager initialized with blob storage")
        
        # Create session
        print("\n2. Creating session...")
        session_id = session_manager.create_session()
        print(f"   ✓ Session created: {session_id}")
        
        # Verify session exists
        if session_manager.session_exists(session_id):
            print("   ✓ Session exists in memory")
        else:
            print("   ❌ Session not found in memory")
            return False
        
        # Upload file through session manager
        print("\n3. Uploading file through session manager...")
        test_data = b"Test page content"
        blob_path = session_manager.upload_file_to_session(
            session_id, 'pages', 'page_001.png', test_data
        )
        print(f"   ✓ File uploaded: {blob_path}")
        
        # Verify path format
        if f"sessions/{session_id}/pages/page_001.png" in blob_path:
            print("   ✓ Blob path format correct")
        else:
            print(f"   ❌ Unexpected blob path: {blob_path}")
            return False
        
        # Download file
        print("\n4. Downloading file through session manager...")
        downloaded = session_manager.download_file_from_session(
            session_id, 'pages', 'page_001.png'
        )
        
        if downloaded == test_data:
            print("   ✓ File downloaded successfully")
        else:
            print("   ❌ Downloaded content doesn't match")
            return False
        
        # List files in subdirectory
        print("\n5. Listing files in subdirectory...")
        files = session_manager.list_session_files_in_subdirectory(session_id, 'pages')
        
        if 'page_001.png' in files:
            print(f"   ✓ File found in listing: {files}")
        else:
            print(f"   ❌ File not found: {files}")
            return False
        
        # Cleanup session
        print("\n6. Cleaning up session...")
        blobs_removed = session_manager.cleanup_session(session_id)
        print(f"   ✓ Removed {blobs_removed} blob(s)")
        
        # Verify session removed from memory
        if not session_manager.session_exists(session_id):
            print("   ✓ Session removed from memory")
        else:
            print("   ❌ Session still in memory")
            return False
        
        print("\n" + "="*50)
        print("✅ ALL SESSION MANAGER TESTS PASSED")
        print("="*50)
        return True
        
    except Exception as e:
        print(f"\n❌ TEST FAILED: {e}")
        import traceback
        traceback.print_exc()
        return False


if __name__ == '__main__':
    print("="*50)
    print("BLOB STORAGE INTEGRATION TEST")
    print("="*50)
    
    # Run tests
    blob_test_passed = test_blob_storage()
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
