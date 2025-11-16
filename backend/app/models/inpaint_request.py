"""Inpaint request model."""
from pydantic import BaseModel


class InpaintRequest(BaseModel):
    """Request for inpainting operation."""
    
    session_id: str
    document_id: str
    page_number: int
    mask_data: str  # Base64 encoded mask image
