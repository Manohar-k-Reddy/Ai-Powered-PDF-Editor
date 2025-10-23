import base64
import requests
from pathlib import Path

# Configuration
BASE_URL = "http://localhost:8000"
TEST_PDF = "test.pdf"

def test_export_endpoint():
    """Test the complete upload -> export workflow."""
    
    print("=" * 60)
    print("Testing Export Endpoint")
    print("=" * 60)
    
    # Step 1: Upload a PDF
    print("\n1. Uploading test PDF...")
    
    if not Path(TEST_PDF).exists():
        print(f"Error: {TEST_PDF} not found. Please create a test PDF first.")
        return
    
    with open(TEST_PDF, 'rb') as f:
        files = {'file': (TEST_PDF, f, 'application/pdf')}
        response = requests.post(f"{BASE_URL}/api/upload", files=files)
    
    if response.status_code != 200:
        print(f"Upload failed: {response.status_code}")
        print(response.json())
        return
    
    upload_data = response.json()
    document_id = upload_data['document_id']
    session_id = upload_data['session_id']
    pages = upload_data['pages']
    
    print(f"✓ Upload successful")
    print(f"  Document ID: {document_id}")
    print(f"  Session ID: {session_id}")
    print(f"  Pages: {len(pages)}")
    
    # Step 2: Get page images
    print("\n2. Fetching page images...")
    
    page_images = []
    for page in pages:
        page_num = page['page_number']
        response = requests.get(f"{BASE_URL}/api/pages/{document_id}/{page_num}")
        
        if response.status_code != 200:
            print(f"Failed to fetch page {page_num}: {response.status_code}")
            return
        
        # Convert image to base64
        image_base64 = base64.b64encode(response.content).decode('utf-8')
        page_images.append({
            'page_number': page_num,
            'image_data': image_base64
        })
        
        print(f"  ✓ Fetched page {page_num} ({len(response.content)} bytes)")
    
    # Step 3: Export PDF
    print("\n3. Exporting PDF...")
    
    export_request = {
        'document_id': document_id,
        'pages': page_images
    }
    
    response = requests.post(
        f"{BASE_URL}/api/export",
        json=export_request,
        stream=True
    )
    
    if response.status_code != 200:
        print(f"Export failed: {response.status_code}")
        print(response.text)
        return
    
    # Save exported PDF
    output_filename = "test_exported.pdf"
    with open(output_filename, 'wb') as f:
        for chunk in response.iter_content(chunk_size=8192):
            f.write(chunk)
    
    file_size = Path(output_filename).stat().st_size
    
    print(f"✓ Export successful")
    print(f"  Output file: {output_filename}")
    print(f"  File size: {file_size:,} bytes")
    
    # Check Content-Disposition header
    content_disposition = response.headers.get('content-disposition', '')
    print(f"  Content-Disposition: {content_disposition}")
    
    print("\n" + "=" * 60)
    print("Test completed successfully!")
    print("=" * 60)


if __name__ == "__main__":
    test_export_endpoint()
