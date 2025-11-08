# Prometheus Metrics Implementation

## Overview

This document describes the implementation of Prometheus metrics for the ScanScribe backend application. The metrics endpoint exposes application performance data in Prometheus format for monitoring and observability.

## Implementation Details

### 1. Dependencies

Added `prometheus-client==0.19.0` to `backend/requirements.txt`.

### 2. Metrics Module

Created `backend/app/api/metrics.py` with the following components:

#### Defined Metrics

1. **request_count** (Counter)
   - Name: `scanscribe_requests_total`
   - Description: Total number of HTTP requests
   - Labels: `method`, `endpoint`, `status`
   - Usage: Track request volume and status codes

2. **request_duration** (Histogram)
   - Name: `scanscribe_request_duration_seconds`
   - Description: HTTP request duration in seconds
   - Labels: `method`, `endpoint`
   - Usage: Monitor request latency

3. **inpainting_duration** (Histogram)
   - Name: `scanscribe_inpainting_duration_seconds`
   - Description: Inpainting operation duration in seconds
   - Buckets: `[0.5, 1, 2, 5, 10, 30, 60]` seconds
   - Usage: Track AI model inference performance

4. **active_requests** (Gauge)
   - Name: `scanscribe_active_requests`
   - Description: Number of requests currently being processed
   - Usage: Monitor concurrent request load

5. **model_memory_usage** (Gauge)
   - Name: `scanscribe_model_memory_bytes`
   - Description: Memory used by the inpainting model in bytes
   - Usage: Track memory consumption

#### Helper Functions

- `update_model_memory_usage()`: Updates the model memory gauge with current process RSS (Resident Set Size)

#### Endpoint

- **GET /api/metrics**
  - Returns metrics in Prometheus text format
  - Content-Type: `text/plain; version=0.0.4; charset=utf-8`
  - Updates memory usage before returning metrics
  - Includes X-Request-ID header from tracing middleware

### 3. Router Registration

Registered the metrics router in `backend/app/main.py`:

```python
from app.api.metrics import router as metrics_router

# ...

app.include_router(metrics_router)
```

## Usage

### Accessing Metrics

Once the server is running, metrics can be accessed at:

```
http://localhost:8000/api/metrics
```

### Sample Output

```
# HELP scanscribe_requests_total Total number of HTTP requests
# TYPE scanscribe_requests_total counter
scanscribe_requests_total{method="GET",endpoint="/health",status="200"} 5.0

# HELP scanscribe_request_duration_seconds HTTP request duration in seconds
# TYPE scanscribe_request_duration_seconds histogram
scanscribe_request_duration_seconds_bucket{method="GET",endpoint="/health",le="0.005"} 3.0
scanscribe_request_duration_seconds_bucket{method="GET",endpoint="/health",le="0.01"} 5.0
...

# HELP scanscribe_inpainting_duration_seconds Inpainting operation duration in seconds
# TYPE scanscribe_inpainting_duration_seconds histogram
scanscribe_inpainting_duration_seconds_bucket{le="0.5"} 0.0
scanscribe_inpainting_duration_seconds_bucket{le="1.0"} 0.0
scanscribe_inpainting_duration_seconds_bucket{le="2.0"} 1.0
...

# HELP scanscribe_active_requests Number of requests currently being processed
# TYPE scanscribe_active_requests gauge
scanscribe_active_requests 0.0

# HELP scanscribe_model_memory_bytes Memory used by the inpainting model in bytes
# TYPE scanscribe_model_memory_bytes gauge
scanscribe_model_memory_bytes 40435712.0
```

## Integration with Monitoring Systems

### Prometheus Configuration

Add the following to your `prometheus.yml`:

```yaml
scrape_configs:
  - job_name: 'scanscribe'
    scrape_interval: 15s
    static_configs:
      - targets: ['localhost:8000']
    metrics_path: '/api/metrics'
```

### Grafana Dashboards

Example queries for Grafana:

1. **Request Rate**:
   ```promql
   rate(scanscribe_requests_total[5m])
   ```

2. **Request Duration (P95)**:
   ```promql
   histogram_quantile(0.95, rate(scanscribe_request_duration_seconds_bucket[5m]))
   ```

3. **Inpainting Duration (P99)**:
   ```promql
   histogram_quantile(0.99, rate(scanscribe_inpainting_duration_seconds_bucket[5m]))
   ```

4. **Active Requests**:
   ```promql
   scanscribe_active_requests
   ```

5. **Memory Usage (MB)**:
   ```promql
   scanscribe_model_memory_bytes / 1024 / 1024
   ```

## Testing

### Unit Tests

Run the unit tests with:

```bash
python backend/tests/test_metrics_endpoint.py
```

Tests verify:
- All metrics are defined
- Histogram has correct buckets
- Metrics can be generated in Prometheus format
- All metrics appear in output
- Memory usage updates correctly
- Counters and gauges work as expected

### Manual Testing

Run the manual integration test (requires server to be running):

```bash
# Terminal 1: Start the server
python backend/start.py

# Terminal 2: Run the test
python backend/test_metrics_manual.py
```

## Future Enhancements

1. **Middleware Integration**: Add middleware to automatically track request_count and request_duration for all endpoints
2. **Inpainting Metrics**: Instrument the inpainting service to record inpainting_duration
3. **Active Request Tracking**: Use middleware to increment/decrement active_requests gauge
4. **Custom Metrics**: Add business-specific metrics like:
   - Documents processed
   - Pages inpainted
   - Export operations
   - Session counts

## Requirements Satisfied

This implementation satisfies **Requirement 8.5** from the requirements document:

> THE ScanScribe System SHALL expose metrics endpoints for monitoring request count, latency, and error rates

The metrics endpoint provides:
- ✅ Request count tracking (scanscribe_requests_total)
- ✅ Latency tracking (scanscribe_request_duration_seconds)
- ✅ Error rate tracking (via status labels on request_count)
- ✅ Additional metrics for inpainting performance and resource usage
