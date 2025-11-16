"""Export request model."""
from typing import List, Optional
from pydantic import BaseModel


class TextElement(BaseModel):
    """Text element to be added to the PDF."""
    
    text: str
    x: float
    y: float
    font_size: float
    color: str
    font_family: Optional[str] = None


class ExportRequest(BaseModel):
    """Request for exporting edited document."""
    
    session_id: str
    document_id: str
    text_elements: Optional[List[TextElement]] = None
    compression_quality: Optional[int] = 85
