"""Error response model."""
from datetime import datetime
from pydantic import BaseModel


class ErrorResponse(BaseModel):
    """Standard error response format."""
    
    error: str
    message: str
    timestamp: datetime
