"""
Tests for large file upload validation.

Tests the complete upload workflow with files of various sizes to ensure:
- 50MB PDF uploads succeed
- 99MB PDF uploads succeed
- 101MB PDF uploads fail with HTTP 413
- 9MB image uploads succeed
- 11MB image uploads fail with HTTP 413
"""
import pytest
import io
import os
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient

# Mock Azure Storage before importing app
os.environ['AZURE_STORAGE_CONNECTION_STRING'] = 'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=dGVzdA==;EndpointSuffix=core.windows.net'

# Mock BlobStorageService to avoid actual Azure calls
with patch('app.services.blob_storage_service.BlobServiceClient'):
    from app.main import app
    client = TestClient(app)


def create_test_pdf(size_mb: int) -> bytes:
    """
    Create a test PDF file of specified size.
    
    Args:
        size_mb: Size of PDF in megabytes
        
    Returns:
        bytes: PDF file content
    """
    # PDF header
    pdf_header = b'%PDF-1.4\n'
    
    # Calculate how much padding we need
    target_size = size_mb * 1024 * 1024
    padding_size = target_size - len(pdf_header) - 100  # Leave room for footer
    
    # Create padding (use repeating pattern to avoid memory issues)
    padding = b'0' * padding_size
    
    # PDF footer
    pdf_footer = b'\n%%EOF\n'
    
    return pdf_header + padding + pdf_footer


def create_test_image(size_mb: int, format: str = 'jpeg') -> bytes:
    """
    Create a test image file of specified size.
    
    Args:
        size_mb: Size of image in megabytes
        format: Image format ('jpeg' or 'png')
        
    Returns:
        bytes: Image file content
    """
    if format == 'jpeg':
        # JPEG magic number: FF D8 FF
        header = b'\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00'
    else:  # png
        # PNG magic number: 89 50 4E 47
        header = b'\x89\x50\x4E\x47\x0D\x0A\x1A\x0A'
    
    # Calculate padding
    target_size = size_mb * 1024 * 1024
    padding_size = target_size - len(header) - 10
    
    # Create padding
    padding = b'0' * padding_size
    
    # Footer
    footer = b'\xff\xd9' if format == 'jpeg' else b'\x00\x00\x00\x00IEND'
    
    return header + padding + footer


class TestLargeFileUploads:
    """Test large file upload validation."""
    
    def test_50mb_pdf_succeeds(self):
        """Test that 50MB PDF upload succeeds."""
        # Create 50MB PDF
        pdf_content = create_test_pdf(50)
        
        # Upload file
        files = {
            'file': ('test_50mb.pdf', io.BytesIO(pdf_content), 'application/pdf')
        }
        
        response = client.post('/api/upload', files=files)
        
        # Should succeed
        assert response.status_code == 200
        data = response.json()
        assert 'session_id' in data
        assert 'document_id' in data
        assert 'pages' in data
        assert len(data['pages']) > 0
    
    def test_99mb_pdf_succeeds(self):
        """Test that 99MB PDF upload succeeds."""
        # Create 99MB PDF
        pdf_content = create_test_pdf(99)
        
        # Upload file
        files = {
            'file': ('test_99mb.pdf', io.BytesIO(pdf_content), 'application/pdf')
        }
        
        response = client.post('/api/upload', files=files)
        
        # Should succeed
        assert response.status_code == 200
        data = response.json()
        assert 'session_id' in data
        assert 'document_id' in data
        assert 'pages' in data
    
    def test_101mb_pdf_fails_with_413(self):
        """Test that 101MB PDF upload fails with HTTP 413."""
        # Create 101MB PDF
        pdf_content = create_test_pdf(101)
        
        # Upload file
        files = {
            'file': ('test_101mb.pdf', io.BytesIO(pdf_content), 'application/pdf')
        }
        
        response = client.post('/api/upload', files=files)
        
        # Should fail with 413 Request Entity Too Large
        assert response.status_code == 413
        data = response.json()
        assert 'detail' in data
        assert '100MB limit' in data['detail']
    
    def test_9mb_image_succeeds(self):
        """Test that 9MB image upload succeeds."""
        # Create 9MB JPEG
        image_content = create_test_image(9, 'jpeg')
        
        # Upload file
        files = {
            'file': ('test_9mb.jpg', io.BytesIO(image_content), 'image/jpeg')
        }
        
        response = client.post('/api/upload', files=files)
        
        # Should succeed
        assert response.status_code == 200
        data = response.json()
        assert 'session_id' in data
        assert 'document_id' in data
        assert 'pages' in data
        assert len(data['pages']) == 1  # Single image = 1 page
    
    def test_11mb_image_fails_with_413(self):
        """Test that 11MB image upload fails with HTTP 413."""
        # Create 11MB PNG
        image_content = create_test_image(11, 'png')
        
        # Upload file
        files = {
            'file': ('test_11mb.png', io.BytesIO(image_content), 'image/png')
        }
        
        response = client.post('/api/upload', files=files)
        
        # Should fail with 413 Request Entity Too Large
        assert response.status_code == 413
        data = response.json()
        assert 'detail' in data
        assert '10MB limit' in data['detail']
    
    def test_100mb_pdf_boundary_succeeds(self):
        """Test that exactly 100MB PDF upload succeeds (boundary test)."""
        # Create exactly 100MB PDF
        pdf_content = create_test_pdf(100)
        
        # Upload file
        files = {
            'file': ('test_100mb.pdf', io.BytesIO(pdf_content), 'application/pdf')
        }
        
        response = client.post('/api/upload', files=files)
        
        # Should succeed (at the limit)
        assert response.status_code == 200
        data = response.json()
        assert 'session_id' in data
    
    def test_10mb_image_boundary_succeeds(self):
        """Test that exactly 10MB image upload succeeds (boundary test)."""
        # Create exactly 10MB JPEG
        image_content = create_test_image(10, 'jpeg')
        
        # Upload file
        files = {
            'file': ('test_10mb.jpg', io.BytesIO(image_content), 'image/jpeg')
        }
        
        response = client.post('/api/upload', files=files)
        
        # Should succeed (at the limit)
        assert response.status_code == 200
        data = response.json()
        assert 'session_id' in data
