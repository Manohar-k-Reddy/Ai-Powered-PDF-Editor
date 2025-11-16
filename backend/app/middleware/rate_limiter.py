"""
Rate limiting middleware for ScanScribe backend.

Implements a sliding window rate limiter to protect the API from abuse
while allowing legitimate usage. Excludes health checks and monitoring
endpoints from rate limiting.
"""

import time
from collections import defaultdict, deque
from typing import Callable, Deque, Dict, Tuple

from fastapi import Request, Response, status
from fastapi.responses import JSONResponse

from app.utils.logging_config import get_logger

logger = get_logger(__name__)


class SlidingWindowRateLimiter:
    """
    Sliding window rate limiter implementation.
    
    Tracks requests per client IP using a sliding time window.
    More accurate than fixed window as it prevents burst traffic
    at window boundaries.
    
    Attributes:
        requests_per_window: Maximum requests allowed per window
        window_seconds: Time window in seconds (default: 3600 = 1 hour)
        requests: Dictionary mapping client IPs to deque of request timestamps
    """
    
    def __init__(self, requests_per_window: int = 500, window_seconds: int = 3600):
        """
        Initialize rate limiter.
        
        Args:
            requests_per_window: Maximum requests allowed (default: 500)
            window_seconds: Time window in seconds (default: 3600 = 1 hour)
        """
        self.requests_per_window = requests_per_window
        self.window_seconds = window_seconds
        self.requests: Dict[str, Deque[float]] = defaultdict(deque)
        
        logger.info(
            f"Rate limiter initialized: {requests_per_window} requests per "
            f"{window_seconds} seconds ({window_seconds // 60} minutes)"
        )
    
    def is_allowed(self, client_ip: str) -> Tuple[bool, int]:
        """
        Check if a request from the given client IP is allowed.
        
        Uses sliding window algorithm:
        1. Remove timestamps outside the current window
        2. Check if request count is below limit
        3. Add current timestamp if allowed
        
        Args:
            client_ip: Client IP address
            
        Returns:
            Tuple of (is_allowed, retry_after_seconds)
            - is_allowed: True if request is allowed, False if rate limited
            - retry_after_seconds: Seconds until rate limit resets (0 if allowed)
        """
        current_time = time.time()
        window_start = current_time - self.window_seconds
        
        # Get request history for this client
        client_requests = self.requests[client_ip]
        
        # Remove timestamps outside the current window
        while client_requests and client_requests[0] < window_start:
            client_requests.popleft()
        
        # Check if limit exceeded
        if len(client_requests) >= self.requests_per_window:
            # Calculate retry-after time (time until oldest request expires)
            oldest_request = client_requests[0]
            retry_after = int(oldest_request + self.window_seconds - current_time) + 1
            return False, retry_after
        
        # Add current request timestamp
        client_requests.append(current_time)
        
        return True, 0
    
    def get_request_count(self, client_ip: str) -> int:
        """
        Get current request count for a client IP within the window.
        
        Args:
            client_ip: Client IP address
            
        Returns:
            Number of requests in current window
        """
        current_time = time.time()
        window_start = current_time - self.window_seconds
        
        client_requests = self.requests[client_ip]
        
        # Remove old timestamps
        while client_requests and client_requests[0] < window_start:
            client_requests.popleft()
        
        return len(client_requests)


# Global rate limiter instance
rate_limiter = SlidingWindowRateLimiter(requests_per_window=500, window_seconds=3600)


# Endpoints excluded from rate limiting
EXCLUDED_PATHS = {
    "/health",
    "/ready",
    "/metrics",
}


def should_exclude_from_rate_limit(request: Request) -> bool:
    """
    Determine if a request should be excluded from rate limiting.
    
    Excludes:
    - Health check endpoints (/health, /ready)
    - Metrics endpoint (/metrics)
    - OPTIONS requests (CORS preflight)
    
    Args:
        request: FastAPI Request object
        
    Returns:
        True if request should be excluded, False otherwise
    """
    # Exclude OPTIONS requests (CORS preflight)
    if request.method == "OPTIONS":
        return True
    
    # Exclude specific paths
    if request.url.path in EXCLUDED_PATHS:
        return True
    
    return False


def get_client_ip(request: Request) -> str:
    """
    Extract client IP address from request.
    
    Handles proxied requests by checking X-Forwarded-For header.
    Falls back to direct client IP if header not present.
    
    Args:
        request: FastAPI Request object
        
    Returns:
        Client IP address as string
    """
    # Check X-Forwarded-For header (set by proxies/load balancers)
    forwarded_for = request.headers.get("X-Forwarded-For")
    
    if forwarded_for:
        # X-Forwarded-For can contain multiple IPs: "client, proxy1, proxy2"
        # The first IP is the original client
        client_ip = forwarded_for.split(",")[0].strip()
        return client_ip
    
    # Fall back to direct client IP
    if request.client:
        return request.client.host
    
    return "unknown"


async def rate_limit_middleware(request: Request, call_next: Callable) -> Response:
    """
    Rate limiting middleware function.
    
    Enforces rate limits on API requests while excluding health checks
    and monitoring endpoints. Returns HTTP 429 when limit is exceeded.
    
    Args:
        request: FastAPI Request object
        call_next: Next middleware/route handler in chain
        
    Returns:
        Response object (either from next handler or 429 error)
    """
    # Check if request should be excluded from rate limiting
    if should_exclude_from_rate_limit(request):
        return await call_next(request)
    
    # Get client IP
    client_ip = get_client_ip(request)
    
    # Check rate limit
    is_allowed, retry_after = rate_limiter.is_allowed(client_ip)
    
    if not is_allowed:
        # Get current request count for logging
        request_count = rate_limiter.get_request_count(client_ip)
        
        # Log rate limit violation
        logger.warning(
            f"Rate limit exceeded for client {client_ip}",
            extra={
                "client_ip": client_ip,
                "request_count": request_count,
                "limit": rate_limiter.requests_per_window,
                "window_seconds": rate_limiter.window_seconds,
                "retry_after": retry_after,
                "method": request.method,
                "path": request.url.path
            }
        )
        
        # Return 429 Too Many Requests with Retry-After header
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={
                "error": "Too Many Requests",
                "message": f"Rate limit exceeded. Maximum {rate_limiter.requests_per_window} "
                          f"requests per {rate_limiter.window_seconds // 60} minutes allowed.",
                "retry_after": retry_after
            },
            headers={
                "Retry-After": str(retry_after),
                "X-RateLimit-Limit": str(rate_limiter.requests_per_window),
                "X-RateLimit-Remaining": "0",
                "X-RateLimit-Reset": str(int(time.time() + retry_after))
            }
        )
    
    # Request allowed - proceed to next handler
    response = await call_next(request)
    
    # Add rate limit headers to response
    remaining = rate_limiter.requests_per_window - rate_limiter.get_request_count(client_ip)
    response.headers["X-RateLimit-Limit"] = str(rate_limiter.requests_per_window)
    response.headers["X-RateLimit-Remaining"] = str(max(0, remaining))
    
    return response
