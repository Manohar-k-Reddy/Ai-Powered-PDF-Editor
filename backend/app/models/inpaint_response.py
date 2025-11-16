"""Inpaint response model."""
from pydantic import BaseModel


class InpaintResponse(BaseModel):
    """Response from inpainting operation."""
    
    result_url: str
    processing_time: float
