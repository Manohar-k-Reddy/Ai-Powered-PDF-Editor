"""
Test script to verify the page serving endpoints functionality.
Tests both /api/pages and /api/thumbnails endpoints.
"""
import asyncio
from pathlib import Path
from fastapi import UploadFile
from io import BytesIO

from app.api.upload import upload_file
from app.api.pages import get_page, get_thumbnail


async def test_page_serving():
    """Test page and thumbnail serving after upload."""
    print("Testing page serving endpoints...")
    
    # First, upload a test PDF
    with open("test.pdf", "rb") as f:
        pdf_content = f.read()
    
    upload_file_obj = UploadFile(
        filename="test.pdf",
        file=BytesIO(pdf_content)
    )
    
    try:
        # Upload the file
        response = await upload_file(upload_file_obj)
        document_id = response.document_id
        page_count = len(response.pages)
        
        print(f"✓ Upload successful: {page_count} page(s)")
        print(f"  Document ID: {document_id}")
        
        # Test serving full-resolution page
        print(f"\nTesting GET /api/pages/{document_id}/1...")
        page_response = await get_page(document_id, 1)
        
        if page_response.media_type == "image/png":
            print(f"✓ Page served successfully")
            print(f"  Media type: {page_response.media_type}")
            print(f"  Path: {page_response.path}")
        else:
            print(f"✗ Wrong media type: {page_response.media_type}")
            return False
        
        # Test serving thumbnail
        print(f"\nTesting GET /api/thumbnails/{document_id}/1...")
        thumb_response = await get_thumbnail(document_id, 1)
        
        if thumb_response.media_type == "image/png":
            print(f"✓ Thumbnail served successfully")
            print(f"  Media type: {thumb_response.media_type}")
            print(f"  Path: {thumb_response.path}")
        else:
            print(f"✗ Wrong media type: {thumb_response.media_type}")
            return False
        
        # Test all pages
        print(f"\nTesting all {page_count} pages...")
        for page_num in range(1, page_count + 1):
            page_resp = await get_page(document_id, page_num)
            thumb_resp = await get_thumbnail(document_id, page_num)
            print(f"  Page {page_num}: ✓")
        
        return True
        
    except Exception as e:
        print(f"✗ Test failed: {e}")
        import traceback
        traceback.print_exc()
        return False


async def test_page_not_found():
    """Test 404 error for non-existent page."""
    print("\nTesting 404 for non-existent page...")
    
    # Upload a test file first
    with open("test.pdf", "rb") as f:
        pdf_content = f.read()
    
    upload_file_obj = UploadFile(
        filename="test.pdf",
        file=BytesIO(pdf_content)
    )
    
    try:
        response = await upload_file(upload_file_obj)
        document_id = response.document_id
        
        # Try to access a page that doesn't exist
        try:
            await get_page(document_id, 999)
            print(f"✗ Should have returned 404 for non-existent page")
            return False
        except Exception as e:
            if "404" in str(e) or "not found" in str(e).lower():
                print(f"✓ Correctly returned 404 for non-existent page")
                return True
            else:
                print(f"✗ Wrong error: {e}")
                return False
                
    except Exception as e:
        print(f"✗ Test setup failed: {e}")
        return False


async def test_document_not_found():
    """Test 404 error for non-existent document."""
    print("\nTesting 404 for non-existent document...")
    
    fake_document_id = "00000000-0000-0000-0000-000000000000"
    
    try:
        await get_page(fake_document_id, 1)
        print(f"✗ Should have returned 404 for non-existent document")
        return False
    except Exception as e:
        if "404" in str(e) or "not found" in str(e).lower():
            print(f"✓ Correctly returned 404 for non-existent document")
            return True
        else:
            print(f"✗ Wrong error: {e}")
            return False


async def test_thumbnail_not_found():
    """Test 404 error for non-existent thumbnail."""
    print("\nTesting 404 for non-existent thumbnail...")
    
    # Upload a test file first
    with open("test.pdf", "rb") as f:
        pdf_content = f.read()
    
    upload_file_obj = UploadFile(
        filename="test.pdf",
        file=BytesIO(pdf_content)
    )
    
    try:
        response = await upload_file(upload_file_obj)
        document_id = response.document_id
        
        # Try to access a thumbnail that doesn't exist
        try:
            await get_thumbnail(document_id, 999)
            print(f"✗ Should have returned 404 for non-existent thumbnail")
            return False
        except Exception as e:
            if "404" in str(e) or "not found" in str(e).lower():
                print(f"✓ Correctly returned 404 for non-existent thumbnail")
                return True
            else:
                print(f"✗ Wrong error: {e}")
                return False
                
    except Exception as e:
        print(f"✗ Test setup failed: {e}")
        return False


async def main():
    """Run all tests."""
    print("=" * 60)
    print("Page Serving Endpoints Tests")
    print("=" * 60)
    
    results = []
    
    # Test page and thumbnail serving
    results.append(await test_page_serving())
    
    # Test 404 for non-existent page
    results.append(await test_page_not_found())
    
    # Test 404 for non-existent document
    results.append(await test_document_not_found())
    
    # Test 404 for non-existent thumbnail
    results.append(await test_thumbnail_not_found())
    
    print("\n" + "=" * 60)
    print(f"Results: {sum(results)}/{len(results)} tests passed")
    print("=" * 60)
    
    return all(results)


if __name__ == "__main__":
    success = asyncio.run(main())
    exit(0 if success else 1)
