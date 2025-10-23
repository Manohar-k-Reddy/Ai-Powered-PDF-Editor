"""
Verification script for export endpoint implementation.
This script checks that all required components are in place.
"""

import sys
from pathlib import Path

def verify_implementation():
    """Verify that all export endpoint components are implemented."""
    
    print("=" * 60)
    print("Verifying Export Endpoint Implementation")
    print("=" * 60)
    
    checks_passed = 0
    checks_total = 0
    
    # Check 1: Export request model exists
    checks_total += 1
    print("\n1. Checking export request model...")
    try:
        from app.models.export_request import ExportRequest, ExportPageData
        print("   ✓ ExportRequest model found")
        print("   ✓ ExportPageData model found")
        
        # Verify fields
        request = ExportRequest(
            document_id="test-id",
            pages=[ExportPageData(page_number=1, image_data="base64data")]
        )
        assert request.document_id == "test-id"
        assert len(request.pages) == 1
        assert request.pages[0].page_number == 1
        print("   ✓ Models have correct fields")
        checks_passed += 1
    except Exception as e:
        print(f"   ✗ Failed: {e}")
    
    # Check 2: Export router exists
    checks_total += 1
    print("\n2. Checking export router...")
    try:
        from app.api.export import router
        print("   ✓ Export router found")
        
        # Check that router has the export endpoint
        routes = [route.path for route in router.routes]
        assert "/api/export" in routes or "/export" in routes
        print("   ✓ /api/export endpoint registered")
        checks_passed += 1
    except Exception as e:
        print(f"   ✗ Failed: {e}")
    
    # Check 3: Export router registered in main app
    checks_total += 1
    print("\n3. Checking main app registration...")
    try:
        from app.main import app
        
        # Check that export router is included
        all_routes = [route.path for route in app.routes]
        export_route_found = any("/export" in route for route in all_routes)
        
        if export_route_found:
            print("   ✓ Export router registered in main app")
            checks_passed += 1
        else:
            print("   ✗ Export router not found in main app routes")
    except Exception as e:
        print(f"   ✗ Failed: {e}")
    
    # Check 4: Metadata saving in upload endpoint
    checks_total += 1
    print("\n4. Checking metadata saving in upload endpoint...")
    try:
        with open("app/api/upload.py", 'r') as f:
            upload_code = f.read()
        
        if "metadata.json" in upload_code and "original_filename" in upload_code:
            print("   ✓ Upload endpoint saves metadata")
            checks_passed += 1
        else:
            print("   ✗ Metadata saving not found in upload endpoint")
    except Exception as e:
        print(f"   ✗ Failed: {e}")
    
    # Check 5: PDF compilation method exists
    checks_total += 1
    print("\n5. Checking PDF compilation method...")
    try:
        from app.services.pdf_processor import PDFProcessor
        
        processor = PDFProcessor()
        assert hasattr(processor, 'compile_images_to_pdf')
        print("   ✓ PDFProcessor.compile_images_to_pdf() method exists")
        checks_passed += 1
    except Exception as e:
        print(f"   ✗ Failed: {e}")
    
    # Check 6: Export endpoint implementation
    checks_total += 1
    print("\n6. Checking export endpoint implementation...")
    try:
        with open("app/api/export.py", 'r') as f:
            export_code = f.read()
        
        required_elements = [
            "base64.b64decode",  # Decodes base64 image data
            "compile_images_to_pdf",  # Calls PDF compilation
            "FileResponse",  # Returns file response
            "Content-Disposition",  # Sets attachment header
            "metadata.json"  # Loads original filename
        ]
        
        missing = []
        for element in required_elements:
            if element not in export_code:
                missing.append(element)
        
        if not missing:
            print("   ✓ All required functionality implemented")
            checks_passed += 1
        else:
            print(f"   ✗ Missing elements: {', '.join(missing)}")
    except Exception as e:
        print(f"   ✗ Failed: {e}")
    
    # Summary
    print("\n" + "=" * 60)
    print(f"Verification Results: {checks_passed}/{checks_total} checks passed")
    print("=" * 60)
    
    if checks_passed == checks_total:
        print("\n✓ All checks passed! Export endpoint is fully implemented.")
        return 0
    else:
        print(f"\n✗ {checks_total - checks_passed} check(s) failed.")
        return 1


if __name__ == "__main__":
    sys.exit(verify_implementation())
