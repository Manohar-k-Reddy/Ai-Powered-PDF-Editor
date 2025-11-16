import logging
from typing import Tuple

logger = logging.getLogger(__name__)

# Magic numbers (file signatures) for supported file types
# PDF: starts with %PDF
# JPEG: starts with FF D8 FF (various JPEG markers)
# PNG: starts with 89 50 4E 47 (PNG signature)
MAGIC_NUMBERS = {
    'pdf': [b'%PDF'],
    'png': [b'\x89\x50\x4E\x47'],  # 89 50 4E 47
    'jpg': [b'\xff\xd8\xff']  # FF D8 FF (covers all JPEG variants)
}

# Maximum file sizes
MAX_PDF_SIZE = 100 * 1024 * 1024  # 100MB for PDFs
MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10MB for images


def validate_file_type(file_content: bytes, filename: str) -> Tuple[bool, str, str]:
    """
    Validate file type using magic number check.
    
    Args:
        file_content: First bytes of the file
        filename: Original filename
        
    Returns:
        Tuple[bool, str, str]: (is_valid, file_type, error_message)
    """
    # Check PDF
    for magic in MAGIC_NUMBERS['pdf']:
        if file_content.startswith(magic):
            logger.debug(f"File {filename} validated as PDF")
            return True, 'pdf', ''
    
    # Check PNG
    for magic in MAGIC_NUMBERS['png']:
        if file_content.startswith(magic):
            logger.debug(f"File {filename} validated as PNG")
            return True, 'png', ''
    
    # Check JPG/JPEG
    for magic in MAGIC_NUMBERS['jpg']:
        if file_content.startswith(magic):
            logger.debug(f"File {filename} validated as JPG")
            return True, 'jpg', ''
    
    logger.warning(f"File {filename} has unsupported format")
    return False, '', 'Unsupported file format. Supported formats: PDF, JPG, PNG'


def validate_file_size(file_size: int, file_type: str) -> Tuple[bool, str]:
    """
    Validate file size against limits.
    
    Args:
        file_size: Size of the file in bytes
        file_type: Type of file (pdf, jpg, png)
        
    Returns:
        Tuple[bool, str]: (is_valid, error_message)
    """
    size_mb = file_size / (1024 * 1024)
    
    # For images, check against 10MB limit
    if file_type in ['jpg', 'png']:
        if file_size > MAX_IMAGE_SIZE:
            logger.warning(f"Image file size {size_mb:.2f}MB exceeds 10MB limit")
            return False, f'Image file size ({size_mb:.2f}MB) exceeds 10MB limit'
        return True, ''
    
    # For PDFs, check against 100MB limit
    if file_type == 'pdf':
        if file_size > MAX_PDF_SIZE:
            logger.warning(f"PDF file size {size_mb:.2f}MB exceeds 100MB limit")
            return False, f'PDF file size ({size_mb:.2f}MB) exceeds 100MB limit'
        return True, ''
    
    return True, ''
