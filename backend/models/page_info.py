"""Page information model."""
from pydantic import BaseModel


class PageInfo(BaseModel):
    """Information about a single page in a document."""
    
    page_number: int
    image_url: str
    thumbnail_url: str
    width: int
    height: int
    is_scanned: bool = False
