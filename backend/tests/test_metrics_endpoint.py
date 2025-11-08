"""
Tests for Prometheus metrics endpoint.

Tests the metrics endpoint functionality and metric definitions.
"""

import sys
from pathlib import Path

# Add backend to path
backend_dir = Path(__file__).parent.parent
sys.path.insert(0, str(backend_dir))

from app.api.metrics import (
    request_count,
    request_duration,
    inpainting_duration,
    active_requests,
    model_memory_usage,
    update_model_memory_usage
)
from prometheus_client import generate_latest, CONTENT_TYPE_LATEST


def test_metrics_are_defined():
    """Test that all required metrics are defined."""
    # Test that metrics exist and have correct types
    assert request_count is not None
    assert request_duration is not None
    assert inpainting_duration is not None
    assert active_requests is not None
    assert model_memory_usage is not None
    
    print("✓ All metrics are defined")


def test_inpainting_histogram_buckets():
    """Test that inpainting duration histogram has correct buckets."""
    # The buckets should be [0.5, 1, 2, 5, 10, 30, 60]
    expected_buckets = [0.5, 1, 2, 5, 10, 30, 60]
    
    # Get the metric's upper bounds (bucket boundaries)
    # Access the _upper_bounds attribute which contains the bucket values
    actual_buckets = inpainting_duration._upper_bounds
    
    # Check that expected buckets are present (excluding +Inf)
    for expected in expected_buckets:
        assert expected in actual_buckets, f"Bucket {expected} not found in {actual_buckets}"
    
    print(f"✓ Inpainting histogram has correct buckets: {expected_buckets}")


def test_metrics_can_be_generated():
    """Test that metrics can be generated in Prometheus format."""
    # Update memory usage
    update_model_memory_usage()
    
    # Generate metrics
    metrics_output = generate_latest()
    
    assert metrics_output is not None
    assert len(metrics_output) > 0
    
    # Convert to string for checking
    metrics_str = metrics_output.decode('utf-8')
    
    # Check for Prometheus format markers
    assert "# HELP" in metrics_str
    assert "# TYPE" in metrics_str
    
    print("✓ Metrics can be generated in Prometheus format")


def test_metrics_contain_all_defined_metrics():
    """Test that generated metrics include all defined metrics."""
    # Update memory usage
    update_model_memory_usage()
    
    # Generate metrics
    metrics_output = generate_latest()
    metrics_str = metrics_output.decode('utf-8')
    
    # Check for all defined metrics
    assert "scanscribe_requests_total" in metrics_str
    assert "scanscribe_request_duration_seconds" in metrics_str
    assert "scanscribe_inpainting_duration_seconds" in metrics_str
    assert "scanscribe_active_requests" in metrics_str
    assert "scanscribe_model_memory_bytes" in metrics_str
    
    print("✓ All defined metrics are present in output")


def test_model_memory_usage_updates():
    """Test that model memory usage can be updated."""
    # Get initial value
    initial_value = model_memory_usage._value.get()
    
    # Update memory usage
    update_model_memory_usage()
    
    # Get updated value
    updated_value = model_memory_usage._value.get()
    
    # Should have a positive value
    assert updated_value > 0
    
    print(f"✓ Model memory usage updated: {updated_value / (1024 * 1024):.2f} MB")


def test_histogram_buckets_in_output():
    """Test that histogram buckets appear in the generated output."""
    # Record a sample value
    inpainting_duration.observe(2.5)
    
    # Generate metrics
    metrics_output = generate_latest()
    metrics_str = metrics_output.decode('utf-8')
    
    # Check for bucket labels
    assert 'le="0.5"' in metrics_str
    assert 'le="1.0"' in metrics_str or 'le="1"' in metrics_str
    assert 'le="2.0"' in metrics_str or 'le="2"' in metrics_str
    assert 'le="5.0"' in metrics_str or 'le="5"' in metrics_str
    assert 'le="10.0"' in metrics_str or 'le="10"' in metrics_str
    assert 'le="30.0"' in metrics_str or 'le="30"' in metrics_str
    assert 'le="60.0"' in metrics_str or 'le="60"' in metrics_str
    assert 'le="+Inf"' in metrics_str
    
    print("✓ Histogram buckets are present in output")


def test_counter_can_increment():
    """Test that counters can be incremented."""
    # Get initial value
    initial_value = request_count.labels(method='GET', endpoint='/test', status='200')._value.get()
    
    # Increment counter
    request_count.labels(method='GET', endpoint='/test', status='200').inc()
    
    # Get new value
    new_value = request_count.labels(method='GET', endpoint='/test', status='200')._value.get()
    
    # Should have incremented
    assert new_value == initial_value + 1
    
    print("✓ Counter can be incremented")


def test_gauge_can_be_set():
    """Test that gauges can be set."""
    # Set active requests
    active_requests.set(5)
    
    # Get value
    value = active_requests._value.get()
    
    assert value == 5
    
    # Increment
    active_requests.inc()
    value = active_requests._value.get()
    assert value == 6
    
    # Decrement
    active_requests.dec()
    value = active_requests._value.get()
    assert value == 5
    
    print("✓ Gauge can be set, incremented, and decremented")


if __name__ == "__main__":
    print("\nRunning Prometheus Metrics Tests\n" + "=" * 50)
    
    test_metrics_are_defined()
    test_inpainting_histogram_buckets()
    test_metrics_can_be_generated()
    test_metrics_contain_all_defined_metrics()
    test_model_memory_usage_updates()
    test_histogram_buckets_in_output()
    test_counter_can_increment()
    test_gauge_can_be_set()
    
    print("\n" + "=" * 50)
    print("✓ All tests passed!")
    print("=" * 50)
