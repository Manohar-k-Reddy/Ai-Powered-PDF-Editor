"""
Test script to verify image serving is working correctly
"""
import requests
import json

# Test upload
print("Testing upload...")
with open("backend/test.pdf", "rb") as f:
    files = {"file": ("test.pdf", f, "application/pdf")}
    response = requests.post("http://localhost:8000/api/upload", files=files)
    print(f"Upload status: {response.status_code}")
    
    if response.status_code == 200:
        data = response.json()
        print(f"Session ID: {data['session_id']}")
        print(f"Document ID: {data['document_id']}")
        print(f"Pages: {len(data['pages'])}")
        
        # Test getting first page
        if data['pages']:
            page = data['pages'][0]
            print(f"\nFirst page info:")
            print(f"  Page number: {page['page_number']}")
            print(f"  Image URL: {page['image_url']}")
            print(f"  Thumbnail URL: {page['thumbnail_url']}")
            print(f"  Dimensions: {page['width']}x{page['height']}")
            
            # Try to fetch the image
            image_url = f"http://localhost:8000{page['image_url']}"
            print(f"\nFetching image from: {image_url}")
            img_response = requests.get(image_url)
            print(f"Image response status: {img_response.status_code}")
            print(f"Image content type: {img_response.headers.get('content-type')}")
            print(f"Image size: {len(img_response.content)} bytes")
            if img_response.status_code != 200:
                print(f"Error response: {img_response.text}")
            
            # Try to fetch the thumbnail
            thumb_url = f"http://localhost:8000{page['thumbnail_url']}"
            print(f"\nFetching thumbnail from: {thumb_url}")
            thumb_response = requests.get(thumb_url)
            print(f"Thumbnail response status: {thumb_response.status_code}")
            print(f"Thumbnail content type: {thumb_response.headers.get('content-type')}")
            print(f"Thumbnail size: {len(thumb_response.content)} bytes")
    else:
        print(f"Error: {response.text}")
