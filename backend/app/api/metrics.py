"""
Prometheus metrics endpoint for monitoring application performance.

This module defines and exposes Prometheus metrics for:
- Request counts and durations
- Inpainting operation durations
- Active request tracking
- Model memory usage
"""

import logging
import psutil
from fastapi import APIRouter, Response
from prometheus_client import (
    Counter,
    Histogram,
    Gauge,
    generate_latest,
    CONTENT_TYPE_LATEST
)

logger = logging.getLogger(__name__)

# Create router
router = APIRouter(prefix="/api", tags=["metrics"])

# Define Prometheus metrics

# Counter: Total number of requests
request_count = Counter(
    'scanscribe_requests_total',
    'Total number of HTTP requests',
    ['method', 'endpoint', 'status']
)

# Histogram: Request duration in seconds
request_duration = Histogram(
    'scanscribe_request_duration_seconds',
    'HTTP request duration in seconds',
    ['method', 'endpoint']
)

# Histogram: Inpainting operation duration in seconds
# Custom buckets for inpainting operations (0.5s to 60s)
inpainting_duration = Histogram(
    'scanscribe_inpainting_duration_seconds',
    'Inpainting operation duration in seconds',
    buckets=[0.5, 1, 2, 5, 10, 30, 60]
)

# Gauge: Number of active requests being processed
active_requests = Gauge(
    'scanscribe_active_requests',
    'Number of requests currently being processed'
)

# Gauge: Model memory usage in bytes
model_memory_usage = Gauge(
    'scanscribe_model_memory_bytes',
    'Memory used by the inpainting model in bytes'
)


def update_model_memory_usage():
    """
    Update the model memory usage gauge with current process memory.
    
    This function should be called periodically or after model operations
    to track memory consumption.
    """
    try:
        process = psutil.Process()
        memory_info = process.memory_info()
        model_memory_usage.set(memory_info.rss)  # Resident Set Size
        logger.debug(f"Updated model memory usage: {memory_info.rss / (1024 * 1024):.2f} MB")
    except Exception as e:
        logger.error(f"Failed to update model memory usage: {e}")


@router.get("/metrics")
async def metrics_endpoint():
    """
    Prometheus metrics endpoint.
    
    Returns metrics in Prometheus text format for scraping by Prometheus server.
    
    Metrics exposed:
    - scanscribe_requests_total: Counter of total HTTP requests
    - scanscribe_request_duration_seconds: Histogram of request durations
    - scanscribe_inpainting_duration_seconds: Histogram of inpainting durations
    - scanscribe_active_requests: Gauge of currently active requests
    - scanscribe_model_memory_bytes: Gauge of model memory usage
    
    Returns:
        Response with Prometheus metrics in text format
    """
    # Update memory usage before returning metrics
    update_model_memory_usage()
    
    # Generate Prometheus metrics output
    metrics_output = generate_latest()
    
    return Response(
        content=metrics_output,
        media_type=CONTENT_TYPE_LATEST
    )
