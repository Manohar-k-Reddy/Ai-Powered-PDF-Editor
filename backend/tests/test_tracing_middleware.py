"""
Tests for request tracing middleware.

Tests the request ID generation, logging, and header injection functionality.
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_endpoint_has_request_id_header():
    """Test that the health endpoint returns X-Request-ID header."""
    response = client.get("/health")
    
    assert response.status_code == 200
    assert "X-Request-ID" in response.headers
    assert len(response.headers["X-Request-ID"]) > 0
    
    # Verify it's a valid UUID format (36 characters with hyphens)
    request_id = response.headers["X-Request-ID"]
    assert len(request_id) == 36
    assert request_id.count("-") == 4


def test_ready_endpoint_has_request_id_header():
    """Test that the ready endpoint returns X-Request-ID header."""
    response = client.get("/ready")
    
    # Status code can be 200 or 503 depending on model state
    assert response.status_code in [200, 503]
    assert "X-Request-ID" in response.headers
    assert len(response.headers["X-Request-ID"]) > 0


def test_root_endpoint_has_request_id_header():
    """Test that the root endpoint returns X-Request-ID header."""
    response = client.get("/")
    
    assert response.status_code == 200
    assert "X-Request-ID" in response.headers
    assert len(response.headers["X-Request-ID"]) > 0


def test_unique_request_ids():
    """Test that each request gets a unique request ID."""
    response1 = client.get("/health")
    response2 = client.get("/health")
    response3 = client.get("/health")
    
    request_id1 = response1.headers["X-Request-ID"]
    request_id2 = response2.headers["X-Request-ID"]
    request_id3 = response3.headers["X-Request-ID"]
    
    # All request IDs should be different
    assert request_id1 != request_id2
    assert request_id2 != request_id3
    assert request_id1 != request_id3


def test_404_endpoint_has_request_id_header():
    """Test that even 404 responses include X-Request-ID header."""
    response = client.get("/nonexistent-endpoint")
    
    assert response.status_code == 404
    assert "X-Request-ID" in response.headers
    assert len(response.headers["X-Request-ID"]) > 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
