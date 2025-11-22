"""Inpaint response model."""
from pydantic import BaseModel


class InpaintResponse(BaseModel):
    """Response from patch-based inpainting operation."""
    
    patch_url: str
    patch_x: int
    patch_y: int
    patch_width: int
    patch_height: int
    processing_time: float
