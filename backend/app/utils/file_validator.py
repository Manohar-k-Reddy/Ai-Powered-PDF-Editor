import logging
from typing import Tuple

logger = logging.getLogger(__name__)

# Magic numbers (file signatures) for supported file types
MAGIC_NUMBERS = {
    'pdf': [b'%PDF'],
    'png': [b'\x89PNG\r\n\x1a\n'],
    'jpg': [b'\xff\xd8\xff\xe0', b'\xff\xd8\xff\xe1', b'\xff\xd8\xff\xe2', b'\xff\xd8\xff\xe8']
}

# Maximum file size per page (10MB)
MAX_FILE_SIZE_PER_PAGE = 10 * 1024 * 1024  # 10MB in bytes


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
    # For images, check against single page limit
    if file_type in ['jpg', 'png']:
        if file_size > MAX_FILE_SIZE_PER_PAGE:
            size_mb = file_size / (1024 * 1024)
            logger.warning(f"Image file size {size_mb:.2f}MB exceeds limit")
            return False, f'File size ({size_mb:.2f}MB) exceeds 10MB per page limit'
        return True, ''
    
    # For PDFs, we'll check per-page size after conversion
    # For now, just check if it's reasonable (e.g., 100MB for a 10-page doc)
    if file_type == 'pdf':
        max_pdf_size = MAX_FILE_SIZE_PER_PAGE * 100  # Allow up to 100 pages worth
        if file_size > max_pdf_size:
            size_mb = file_size / (1024 * 1024)
            logger.warning(f"PDF file size {size_mb:.2f}MB exceeds reasonable limit")
            return False, f'PDF file size ({size_mb:.2f}MB) is too large'
        return True, ''
    
    return True, ''
