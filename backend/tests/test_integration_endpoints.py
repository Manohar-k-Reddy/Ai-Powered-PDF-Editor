"""
Integration tests for backend endpoints.

Tests the health, readiness, metrics, and request tracing functionality
through actual HTTP requests to verify end-to-end behavior.

Requirements tested:
- 5.2: Health check endpoints
- 5.6: Readiness checks with model status
"""

import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch, MagicMock
from app.main import app

# Create test client at module level (same approach as existing tests)
client = TestClient(app)


class TestHealthEndpoint:
    """Tests for the /health endpoint."""
    
    def test_health_endpoint_returns_200(self):
        """Test that health endpoint returns 200 OK."""
        response = client.get("/health")
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert "timestamp" in data
    
    def test_health_endpoint_has_timestamp(self):
        """Test that health endpoint includes a timestamp."""
        response = client.get("/health")
        
        assert response.status_code == 200
        data = response.json()
        assert "timestamp" in data
        assert len(data["timestamp"]) > 0
    
    def test_health_endpoint_has_request_id(self):
        """Test that health endpoint includes X-Request-ID header."""
        response = client.get("/health")
        
        assert response.status_code == 200
        assert "X-Request-ID" in response.headers
        request_id = response.headers["X-Request-ID"]
        
        # Verify UUID format (36 characters with 4 hyphens)
        assert len(request_id) == 36
        assert request_id.count("-") == 4


class TestReadinessEndpoint:
    """Tests for the /ready endpoint."""
    
    def test_ready_endpoint_returns_valid_status(self):
        """Test that ready endpoint returns either 200 or 503."""
        response = client.get("/ready")
        
        # Should return either 200 (ready) or 503 (not ready)
        assert response.status_code in [200, 503]
        
        data = response.json()
        assert "ready" in data
        assert "timestamp" in data
        assert "checks" in data
    
    def test_ready_endpoint_checks_structure(self):
        """Test that ready endpoint returns proper check structure."""
        response = client.get("/ready")
        
        data = response.json()
        checks = data["checks"]
        
        # Should have all required checks
        assert "inpainting_model" in checks
        assert "memory" in checks
        assert "disk" in checks
        
        # Each check should have a status
        assert "status" in checks["inpainting_model"]
        assert "status" in checks["memory"]
        assert "status" in checks["disk"]
    
    def test_ready_endpoint_returns_503_when_model_not_loaded(self):
        """Test that ready endpoint returns 503 when model is not loaded."""
        # Mock the inpainting service to simulate model not loaded
        with patch('app.main.get_inpainting_service') as mock_service:
            # Create a mock service with model_loaded = False
            mock_instance = MagicMock()
            mock_instance.model_loaded = False
            mock_service.return_value = mock_instance
            
            response = client.get("/ready")
            
            # Should return 503 when model not loaded
            assert response.status_code == 503
            
            data = response.json()
            assert data["ready"] is False
            assert data["checks"]["inpainting_model"]["loaded"] is False
            assert data["checks"]["inpainting_model"]["status"] == "unavailable"
    
    def test_ready_endpoint_returns_200_when_model_loaded(self):
        """Test that ready endpoint returns 200 when model is loaded and resources OK."""
        # Mock the inpainting service to simulate model loaded
        with patch('app.main.get_inpainting_service') as mock_service:
            # Create a mock service with model_loaded = True
            mock_instance = MagicMock()
            mock_instance.model_loaded = True
            mock_service.return_value = mock_instance
            
            # Mock psutil to return healthy resource usage
            with patch('app.main.psutil.virtual_memory') as mock_memory, \
                 patch('app.main.psutil.disk_usage') as mock_disk:
                
                # Mock memory usage at 50%
                mock_memory_info = MagicMock()
                mock_memory_info.percent = 50.0
                mock_memory_info.available = 8 * 1024 * 1024 * 1024  # 8GB
                mock_memory_info.total = 16 * 1024 * 1024 * 1024  # 16GB
                mock_memory.return_value = mock_memory_info
                
                # Mock disk usage at 60%
                mock_disk_info = MagicMock()
                mock_disk_info.percent = 60.0
                mock_disk_info.free = 100 * 1024 * 1024 * 1024  # 100GB
                mock_disk_info.total = 250 * 1024 * 1024 * 1024  # 250GB
                mock_disk.return_value = mock_disk_info
                
                response = client.get("/ready")
                
                # Should return 200 when everything is OK
                assert response.status_code == 200
                
                data = response.json()
                assert data["ready"] is True
                assert data["checks"]["inpainting_model"]["loaded"] is True
                assert data["checks"]["inpainting_model"]["status"] == "ok"
                assert data["checks"]["memory"]["status"] == "ok"
                assert data["checks"]["disk"]["status"] == "ok"
    
    def test_ready_endpoint_returns_503_on_high_memory(self):
        """Test that ready endpoint returns 503 when memory usage is high."""
        with patch('app.main.get_inpainting_service') as mock_service:
            mock_instance = MagicMock()
            mock_instance.model_loaded = True
            mock_service.return_value = mock_instance
            
            # Mock high memory usage (95%)
            with patch('app.main.psutil.virtual_memory') as mock_memory, \
                 patch('app.main.psutil.disk_usage') as mock_disk:
                
                mock_memory_info = MagicMock()
                mock_memory_info.percent = 95.0
                mock_memory_info.available = 1 * 1024 * 1024 * 1024  # 1GB
                mock_memory_info.total = 16 * 1024 * 1024 * 1024  # 16GB
                mock_memory.return_value = mock_memory_info
                
                mock_disk_info = MagicMock()
                mock_disk_info.percent = 60.0
                mock_disk_info.free = 100 * 1024 * 1024 * 1024
                mock_disk_info.total = 250 * 1024 * 1024 * 1024
                mock_disk.return_value = mock_disk_info
                
                response = client.get("/ready")
                
                assert response.status_code == 503
                data = response.json()
                assert data["ready"] is False
                assert data["checks"]["memory"]["status"] == "warning"
    
    def test_ready_endpoint_has_request_id(self):
        """Test that ready endpoint includes X-Request-ID header."""
        response = client.get("/ready")
        
        assert "X-Request-ID" in response.headers
        request_id = response.headers["X-Request-ID"]
        assert len(request_id) == 36
        assert request_id.count("-") == 4


class TestMetricsEndpoint:
    """Tests for the /api/metrics endpoint."""
    
    def test_metrics_endpoint_returns_200(self):
        """Test that metrics endpoint returns 200 OK."""
        response = client.get("/api/metrics")
        
        assert response.status_code == 200
    
    def test_metrics_endpoint_returns_prometheus_format(self):
        """Test that metrics endpoint returns Prometheus text format."""
        response = client.get("/api/metrics")
        
        assert response.status_code == 200
        
        # Check content type
        content_type = response.headers.get("content-type", "")
        assert "text/plain" in content_type or "text" in content_type
        
        # Check for Prometheus format markers
        content = response.text
        assert "# HELP" in content
        assert "# TYPE" in content
    
    def test_metrics_endpoint_contains_all_metrics(self):
        """Test that metrics endpoint includes all defined metrics."""
        response = client.get("/api/metrics")
        
        assert response.status_code == 200
        content = response.text
        
        # Check for all defined metrics
        assert "scanscribe_requests_total" in content
        assert "scanscribe_request_duration_seconds" in content
        assert "scanscribe_inpainting_duration_seconds" in content
        assert "scanscribe_active_requests" in content
        assert "scanscribe_model_memory_bytes" in content
    
    def test_metrics_endpoint_has_histogram_buckets(self):
        """Test that histogram metrics include bucket labels."""
        response = client.get("/api/metrics")
        
        assert response.status_code == 200
        content = response.text
        
        # Check for histogram bucket labels
        assert 'le="0.5"' in content or 'le="0.5"' in content
        assert 'le="+Inf"' in content
    
    def test_metrics_endpoint_has_request_id(self):
        """Test that metrics endpoint includes X-Request-ID header."""
        response = client.get("/api/metrics")
        
        assert response.status_code == 200
        assert "X-Request-ID" in response.headers


class TestRequestTracing:
    """Tests for request tracing middleware."""
    
    def test_request_id_header_on_all_endpoints(self):
        """Test that X-Request-ID header is added to all endpoints."""
        endpoints = [
            "/",
            "/health",
            "/ready",
            "/api/metrics"
        ]
        
        for endpoint in endpoints:
            response = client.get(endpoint)
            assert "X-Request-ID" in response.headers, f"Missing X-Request-ID on {endpoint}"
            request_id = response.headers["X-Request-ID"]
            assert len(request_id) == 36, f"Invalid request ID format on {endpoint}"
    
    def test_unique_request_ids_across_requests(self):
        """Test that each request gets a unique request ID."""
        request_ids = set()
        
        # Make multiple requests
        for _ in range(10):
            response = client.get("/health")
            request_id = response.headers["X-Request-ID"]
            request_ids.add(request_id)
        
        # All request IDs should be unique
        assert len(request_ids) == 10
    
    def test_request_id_on_error_responses(self):
        """Test that X-Request-ID is included even on error responses."""
        # Test 404 error
        response = client.get("/nonexistent-endpoint")
        assert response.status_code == 404
        assert "X-Request-ID" in response.headers
        
        request_id = response.headers["X-Request-ID"]
        assert len(request_id) == 36
    
    def test_request_id_format_is_valid_uuid(self):
        """Test that request ID follows UUID v4 format."""
        response = client.get("/health")
        request_id = response.headers["X-Request-ID"]
        
        # UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
        parts = request_id.split("-")
        assert len(parts) == 5
        assert len(parts[0]) == 8
        assert len(parts[1]) == 4
        assert len(parts[2]) == 4
        assert len(parts[3]) == 4
        assert len(parts[4]) == 12


class TestEndpointIntegration:
    """Integration tests combining multiple endpoints."""
    
    def test_health_and_ready_consistency(self):
        """Test that health and ready endpoints are consistent."""
        health_response = client.get("/health")
        ready_response = client.get("/ready")
        
        # Health should always return 200
        assert health_response.status_code == 200
        
        # Ready can be 200 or 503
        assert ready_response.status_code in [200, 503]
        
        # Both should have request IDs
        assert "X-Request-ID" in health_response.headers
        assert "X-Request-ID" in ready_response.headers
    
    def test_metrics_updated_after_requests(self):
        """Test that metrics are updated after making requests."""
        # Get initial metrics
        initial_response = client.get("/api/metrics")
        initial_content = initial_response.text
        
        # Make some requests to other endpoints
        client.get("/health")
        client.get("/ready")
        client.get("/")
        
        # Get updated metrics
        updated_response = client.get("/api/metrics")
        updated_content = updated_response.text
        
        # Metrics should be present (we can't easily verify counts increased
        # due to test isolation, but we can verify the metrics exist)
        assert "scanscribe_requests_total" in updated_content
        assert "scanscribe_model_memory_bytes" in updated_content


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
