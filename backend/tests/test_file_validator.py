"""
Tests for file validation functionality.
"""
import pytest
from app.utils.file_validator import validate_file_type, validate_file_size


class TestFileTypeValidation:
    """Test MIME type validation using magic numbers."""
    
    def test_validate_pdf_magic_number(self):
        """Test PDF validation with correct magic number."""
        pdf_content = b'%PDF-1.4\n%some content'
        is_valid, file_type, error = validate_file_type(pdf_content, 'test.pdf')
        
        assert is_valid is True
        assert file_type == 'pdf'
        assert error == ''
    
    def test_validate_png_magic_number(self):
        """Test PNG validation with correct magic number."""
        # PNG magic number: 89 50 4E 47
        png_content = b'\x89\x50\x4E\x47\x0D\x0A\x1A\x0A'
        is_valid, file_type, error = validate_file_type(png_content, 'test.png')
        
        assert is_valid is True
        assert file_type == 'png'
        assert error == ''
    
    def test_validate_jpeg_magic_number(self):
        """Test JPEG validation with correct magic number."""
        # JPEG magic number: FF D8 FF
        jpeg_content = b'\xff\xd8\xff\xe0\x00\x10JFIF'
        is_valid, file_type, error = validate_file_type(jpeg_content, 'test.jpg')
        
        assert is_valid is True
        assert file_type == 'jpg'
        assert error == ''
    
    def test_reject_invalid_magic_number(self):
        """Test rejection of file with invalid magic number."""
        invalid_content = b'INVALID FILE CONTENT'
        is_valid, file_type, error = validate_file_type(invalid_content, 'test.txt')
        
        assert is_valid is False
        assert file_type == ''
        assert 'Unsupported file format' in error


class TestFileSizeValidation:
    """Test file size validation against limits."""
    
    def test_pdf_within_limit(self):
        """Test PDF file within 100MB limit."""
        file_size = 50 * 1024 * 1024  # 50MB
        is_valid, error = validate_file_size(file_size, 'pdf')
        
        assert is_valid is True
        assert error == ''
    
    def test_pdf_at_limit(self):
        """Test PDF file at exactly 100MB limit."""
        file_size = 100 * 1024 * 1024  # 100MB
        is_valid, error = validate_file_size(file_size, 'pdf')
        
        assert is_valid is True
        assert error == ''
    
    def test_pdf_exceeds_limit(self):
        """Test PDF file exceeding 100MB limit."""
        file_size = 101 * 1024 * 1024  # 101MB
        is_valid, error = validate_file_size(file_size, 'pdf')
        
        assert is_valid is False
        assert '100MB limit' in error
    
    def test_image_within_limit(self):
        """Test image file within 10MB limit."""
        file_size = 5 * 1024 * 1024  # 5MB
        is_valid, error = validate_file_size(file_size, 'jpg')
        
        assert is_valid is True
        assert error == ''
    
    def test_image_at_limit(self):
        """Test image file at exactly 10MB limit."""
        file_size = 10 * 1024 * 1024  # 10MB
        is_valid, error = validate_file_size(file_size, 'png')
        
        assert is_valid is True
        assert error == ''
    
    def test_image_exceeds_limit(self):
        """Test image file exceeding 10MB limit."""
        file_size = 11 * 1024 * 1024  # 11MB
        is_valid, error = validate_file_size(file_size, 'jpg')
        
        assert is_valid is False
        assert '10MB limit' in error
