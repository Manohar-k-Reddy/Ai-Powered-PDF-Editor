"""Upload response model."""
from typing import List
from pydantic import BaseModel
from app.models.page_info import PageInfo


class UploadResponse(BaseModel):
    """Response from file upload endpoint."""
    
    session_id: str
    document_id: str
    pages: List[PageInfo]
