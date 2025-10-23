"""
Simple test script to verify the upload endpoint functionality.
This tests the core logic without starting the server.
"""
import asyncio
from pathlib import Path
from fastapi import UploadFile
from io import BytesIO

from app.api.upload import upload_file


async def test_pdf_upload():
    """Test PDF file upload."""
    print("Testing PDF upload...")
    
    # Read test PDF
    with open("test.pdf", "rb") as f:
        pdf_content = f.read()
    
    # Create UploadFile object
    upload_file_obj = UploadFile(
        filename="test.pdf",
        file=BytesIO(pdf_content)
    )
    
    try:
        # Call upload endpoint
        response = await upload_file(upload_file_obj)
        
        print(f"✓ Upload successful!")
        print(f"  Session ID: {response.session_id}")
        print(f"  Document ID: {response.document_id}")
        print(f"  Pages: {len(response.pages)}")
        
        for page in response.pages:
            print(f"    Page {page.page_number}: {page.width}x{page.height}px")
        
        return True
    except Exception as e:
        print(f"✗ Upload failed: {e}")
        return False


async def test_invalid_file_type():
    """Test upload with invalid file type."""
    print("\nTesting invalid file type...")
    
    # Create a fake file with wrong content
    fake_content = b"This is not a valid PDF or image"
    
    upload_file_obj = UploadFile(
        filename="test.txt",
        file=BytesIO(fake_content)
    )
    
    try:
        response = await upload_file(upload_file_obj)
        print(f"✗ Should have rejected invalid file type")
        return False
    except Exception as e:
        if "415" in str(e) or "Unsupported" in str(e):
            print(f"✓ Correctly rejected invalid file type")
            return True
        else:
            print(f"✗ Wrong error: {e}")
            return False


async def test_oversized_file():
    """Test upload with oversized file (image)."""
    print("\nTesting oversized file...")
    
    # Create a fake large image file (11MB)
    # Use PNG magic number for a valid image type
    large_content = b"\x89PNG\r\n\x1a\n" + (b"x" * (11 * 1024 * 1024))
    
    upload_file_obj = UploadFile(
        filename="large.png",
        file=BytesIO(large_content)
    )
    
    try:
        response = await upload_file(upload_file_obj)
        print(f"✗ Should have rejected oversized file")
        return False
    except Exception as e:
        if "413" in str(e) or "size" in str(e).lower() or "exceeds" in str(e).lower():
            print(f"✓ Correctly rejected oversized file")
            return True
        else:
            print(f"✗ Wrong error: {e}")
            return False


async def test_empty_file():
    """Test upload with empty file."""
    print("\nTesting empty file...")
    
    # Create an empty file
    empty_content = b""
    
    upload_file_obj = UploadFile(
        filename="empty.pdf",
        file=BytesIO(empty_content)
    )
    
    try:
        response = await upload_file(upload_file_obj)
        print(f"✗ Should have rejected empty file")
        return False
    except Exception as e:
        if "400" in str(e) or "empty" in str(e).lower():
            print(f"✓ Correctly rejected empty file")
            return True
        else:
            print(f"✗ Wrong error: {e}")
            return False


async def test_no_file():
    """Test upload with no file."""
    print("\nTesting no file provided...")
    
    # Create UploadFile with no filename
    upload_file_obj = UploadFile(
        filename="",
        file=BytesIO(b"")
    )
    
    try:
        response = await upload_file(upload_file_obj)
        print(f"✗ Should have rejected missing file")
        return False
    except Exception as e:
        if "400" in str(e) or "no file" in str(e).lower():
            print(f"✓ Correctly rejected missing file")
            return True
        else:
            print(f"✗ Wrong error: {e}")
            return False


async def main():
    """Run all tests."""
    print("=" * 60)
    print("Upload Endpoint Error Handling Tests")
    print("=" * 60)
    
    results = []
    
    # Test valid PDF upload
    results.append(await test_pdf_upload())
    
    # Test invalid file type (415)
    results.append(await test_invalid_file_type())
    
    # Test oversized file (413)
    results.append(await test_oversized_file())
    
    # Test empty file (400)
    results.append(await test_empty_file())
    
    # Test no file (400)
    results.append(await test_no_file())
    
    print("\n" + "=" * 60)
    print(f"Results: {sum(results)}/{len(results)} tests passed")
    print("=" * 60)
    
    return all(results)


if __name__ == "__main__":
    success = asyncio.run(main())
    exit(0 if success else 1)
