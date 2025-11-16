"""
Tests for rate limiting middleware.

Tests the rate limiter's ability to enforce limits, exclude specific endpoints,
and handle different client IPs correctly.
"""

import pytest
import time
from fastapi.testclient import TestClient
from app.main import app
from app.middleware.rate_limiter import rate_limiter

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    """Reset rate limiter state before each test."""
    rate_limiter.requests.clear()
    yield
    rate_limiter.requests.clear()


def test_health_endpoint_excluded_from_rate_limit():
    """Test that /health endpoint is excluded from rate limiting."""
    # Make many requests to health endpoint
    for i in range(600):  # More than the 500 limit
        response = client.get("/health")
        assert response.status_code == 200
        # Should never get rate limited
        assert "X-RateLimit-Limit" not in response.headers


def test_ready_endpoint_excluded_from_rate_limit():
    """Test that /ready endpoint is excluded from rate limiting."""
    # Make many requests to ready endpoint
    for i in range(600):  # More than the 500 limit
        response = client.get("/ready")
        assert response.status_code in [200, 503]
        # Should never get rate limited
        assert "X-RateLimit-Limit" not in response.headers


def test_metrics_endpoint_excluded_from_rate_limit():
    """Test that /metrics endpoint is excluded from rate limiting."""
    # Make many requests to metrics endpoint
    for i in range(600):  # More than the 500 limit
        response = client.get("/metrics")
        # Should never get rate limited
        assert response.status_code != 429


def test_rate_limit_headers_present():
    """Test that rate limit headers are added to responses."""
    response = client.get("/")
    
    assert response.status_code == 200
    assert "X-RateLimit-Limit" in response.headers
    assert "X-RateLimit-Remaining" in response.headers
    assert response.headers["X-RateLimit-Limit"] == "500"


def test_rate_limit_remaining_decreases():
    """Test that X-RateLimit-Remaining decreases with each request."""
    response1 = client.get("/")
    remaining1 = int(response1.headers["X-RateLimit-Remaining"])
    
    response2 = client.get("/")
    remaining2 = int(response2.headers["X-RateLimit-Remaining"])
    
    # Remaining should decrease by 1
    assert remaining2 == remaining1 - 1


def test_rate_limit_enforcement():
    """Test that rate limit is enforced after exceeding limit."""
    # Manually set request count to just below limit
    client_ip = "127.0.0.1"
    current_time = time.time()
    
    # Add 500 requests to the rate limiter
    for i in range(500):
        rate_limiter.requests[client_ip].append(current_time)
    
    # Next request should be rate limited
    response = client.get("/")
    
    assert response.status_code == 429
    assert "Retry-After" in response.headers
    assert "X-RateLimit-Limit" in response.headers
    assert "X-RateLimit-Remaining" in response.headers
    assert response.headers["X-RateLimit-Remaining"] == "0"


def test_rate_limit_error_response_format():
    """Test that rate limit error response has correct format."""
    # Manually set request count to exceed limit
    client_ip = "127.0.0.1"
    current_time = time.time()
    
    for i in range(500):
        rate_limiter.requests[client_ip].append(current_time)
    
    response = client.get("/")
    
    assert response.status_code == 429
    data = response.json()
    
    assert "error" in data
    assert "message" in data
    assert "retry_after" in data
    assert data["error"] == "Too Many Requests"
    assert "Rate limit exceeded" in data["message"]
    assert isinstance(data["retry_after"], int)
    assert data["retry_after"] > 0


def test_rate_limit_retry_after_header():
    """Test that Retry-After header is set correctly."""
    # Manually set request count to exceed limit
    client_ip = "127.0.0.1"
    current_time = time.time()
    
    for i in range(500):
        rate_limiter.requests[client_ip].append(current_time)
    
    response = client.get("/")
    
    assert response.status_code == 429
    assert "Retry-After" in response.headers
    
    retry_after = int(response.headers["Retry-After"])
    assert retry_after > 0
    assert retry_after <= 3600  # Should be within the window


def test_options_request_excluded():
    """Test that OPTIONS requests (CORS preflight) are excluded."""
    # Make many OPTIONS requests
    for i in range(600):
        response = client.options("/")
        # Should never get rate limited
        assert response.status_code != 429


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
