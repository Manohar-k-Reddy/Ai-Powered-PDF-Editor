"""
Request tracing middleware for ScanScribe backend.

Provides request ID generation, request/response logging, and error tracking
for observability and debugging in production environments.
"""

import time
import uuid
from typing import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

from app.utils.logging_config import get_logger

logger = get_logger(__name__)


async def request_tracing_middleware(request: Request, call_next: Callable) -> Response:
    """
    Middleware function that adds request tracing to all HTTP requests.
    
    Features:
    - Generates unique request ID for each request
    - Logs request start with method, path, and client IP
    - Logs request completion with status code and duration
    - Adds X-Request-ID header to response
    - Logs errors with request context
    
    Args:
        request: FastAPI Request object
        call_next: Next middleware/route handler in chain
        
    Returns:
        Response with X-Request-ID header added
    """
    # Generate unique request ID
    request_id = str(uuid.uuid4())
    
    # Store request_id in request.state for access in route handlers
    request.state.request_id = request_id
    
    # Get client IP address
    client_ip = request.client.host if request.client else "unknown"
    
    # Record start time
    start_time = time.time()
    
    # Log request start
    logger.info(
        f"Request started: {request.method} {request.url.path}",
        extra={
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "client_ip": client_ip,
            "query_params": str(request.query_params) if request.query_params else None
        }
    )
    
    try:
        # Process request
        response = await call_next(request)
        
        # Calculate duration
        duration_ms = (time.time() - start_time) * 1000
        
        # Log request completion
        logger.info(
            f"Request completed: {request.method} {request.url.path} - {response.status_code}",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": round(duration_ms, 2),
                "client_ip": client_ip
            }
        )
        
        # Add X-Request-ID header to response
        response.headers["X-Request-ID"] = request_id
        
        return response
        
    except Exception as e:
        # Calculate duration
        duration_ms = (time.time() - start_time) * 1000
        
        # Log error with request context
        logger.error(
            f"Request failed: {request.method} {request.url.path} - {str(e)}",
            exc_info=True,
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "duration_ms": round(duration_ms, 2),
                "client_ip": client_ip,
                "error": str(e)
            }
        )
        
        # Re-raise the exception to be handled by FastAPI's exception handlers
        raise


class RequestTracingMiddleware(BaseHTTPMiddleware):
    """
    Middleware class wrapper for request tracing.
    
    This class-based middleware can be registered using app.add_middleware().
    It wraps the request_tracing_middleware function for compatibility with
    FastAPI's middleware system.
    """
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        """
        Dispatch method called for each request.
        
        Args:
            request: FastAPI Request object
            call_next: Next middleware/route handler in chain
            
        Returns:
            Response with X-Request-ID header added
        """
        return await request_tracing_middleware(request, call_next)
