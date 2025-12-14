"""Export request model."""
from typing import List, Optional
from pydantic import BaseModel, Field


class ExportPageData(BaseModel):
    """Page data for export with base64-encoded image."""
    
    page_number: int = Field(..., description="Page number (1-indexed)")
    image_data: str = Field(..., description="Base64-encoded PNG image data")


class ExportRequest(BaseModel):
    """Request for exporting edited document."""
    
    document_id: str = Field(..., description="Document ID")
    pages: List[ExportPageData] = Field(..., description="List of pages with image data")
    compress: bool = Field(default=True, description="Whether to compress the PDF")
