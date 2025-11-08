"""
Service registry for global service instances.

This module provides a central registry for services that need to be
accessed across different modules without causing circular imports.
"""
from typing import Optional

# Global inpainting service reference
_inpainting_service: Optional[any] = None


def set_inpainting_service(service):
    """
    Set the global inpainting service reference.
    
    Args:
        service: The InpaintingService instance
    """
    global _inpainting_service
    _inpainting_service = service


def get_inpainting_service():
    """
    Get the global inpainting service reference.
    
    Returns:
        The InpaintingService instance or None if not set
    """
    return _inpainting_service
