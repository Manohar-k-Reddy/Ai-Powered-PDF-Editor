# Request Tracing Middleware Implementation

## Overview

Implemented request tracing middleware for the ScanScribe backend to provide comprehensive observability and debugging capabilities in production environments.

## Implementation Details

### Files Created

1. **`backend/app/middleware/__init__.py`**
   - Package initialization file for middleware components

2. **`backend/app/middleware/tracing.py`**
   - Core middleware implementation with request tracing functionality
   - Includes both function-based and class-based middleware implementations

3. **`backend/tests/test_tracing_middleware.py`**
   - Comprehensive test suite for middleware functionality
   - Tests request ID generation, uniqueness, and header injection

4. **`backend/test_middleware_manual.py`**
   - Manual testing script for verifying middleware behavior
   - Can be run against a live backend instance

### Files Modified

1. **`backend/app/main.py`**
   - Added import for `request_tracing_middleware`
   - Registered middleware using `app.middleware("http")` decorator
   - Middleware is registered before CORS middleware to ensure all requests are traced

## Features Implemented

### 1. Unique Request ID Generation
- Each request receives a unique UUID v4 identifier
- Request ID is stored in `request.state.request_id` for access in route handlers
- Request ID is added to response headers as `X-Request-ID`

### 2. Request Logging
- **Request Start**: Logs when request begins with:
  - Request ID
  - HTTP method
  - Request path
  - Client IP address
  - Query parameters (if present)

- **Request Completion**: Logs when request completes with:
  - Request ID
  - HTTP method
  - Request path
  - Status code
  - Duration in milliseconds
  - Client IP address

### 3. Error Logging
- Catches exceptions during request processing
- Logs errors with full request context:
  - Request ID
  - HTTP method
  - Request path
  - Duration until error
  - Client IP address
  - Error message and stack trace
- Re-raises exception for FastAPI's exception handlers

### 4. Response Headers
- Adds `X-Request-ID` header to all responses
- Enables request correlation across distributed systems
- Useful for debugging and support

## Code Structure

### Middleware Function

```python
async def request_tracing_middleware(request: Request, call_next: Callable) -> Response:
    """
    Middleware function that adds request tracing to all HTTP requests.
    
    Features:
    - Generates unique request ID for each request
    - Logs request start with method, path, and client IP
    - Logs request completion with status code and duration
    - Adds X-Request-ID header to response
    - Logs errors with request context
    """
```

### Middleware Class

```python
class RequestTracingMiddleware(BaseHTTPMiddleware):
    """
    Middleware class wrapper for request tracing.
    
    This class-based middleware can be registered using app.add_middleware().
    """
```

## Integration with Existing Logging

The middleware integrates seamlessly with the existing structured logging system:

- Uses `app.utils.logging_config.get_logger()` for logger instance
- Logs are formatted as JSON (when `use_json=True`)
- Includes request_id in log extra fields for correlation
- Respects log sampling configuration in production

## Example Log Output

### Request Start
```json
{
  "timestamp": "2025-11-08T07:55:56.350531Z",
  "level": "INFO",
  "logger": "app.middleware.tracing",
  "message": "Request started: GET /health",
  "module": "tracing",
  "function": "request_tracing_middleware",
  "line": 45,
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "method": "GET",
  "path": "/health",
  "client_ip": "127.0.0.1"
}
```

### Request Completion
```json
{
  "timestamp": "2025-11-08T07:55:56.450531Z",
  "level": "INFO",
  "logger": "app.middleware.tracing",
  "message": "Request completed: GET /health - 200",
  "module": "tracing",
  "function": "request_tracing_middleware",
  "line": 65,
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "method": "GET",
  "path": "/health",
  "status_code": 200,
  "duration_ms": 12.34,
  "client_ip": "127.0.0.1"
}
```

### Error Logging
```json
{
  "timestamp": "2025-11-08T07:55:56.550531Z",
  "level": "ERROR",
  "logger": "app.middleware.tracing",
  "message": "Request failed: POST /inpaint - Model not loaded",
  "module": "tracing",
  "function": "request_tracing_middleware",
  "line": 85,
  "request_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "method": "POST",
  "path": "/inpaint",
  "duration_ms": 5.67,
  "client_ip": "127.0.0.1",
  "error": "Model not loaded",
  "exception": "Traceback (most recent call last)..."
}
```

## Testing

### Automated Tests

Run the test suite:
```bash
cd backend
python -m pytest tests/test_tracing_middleware.py -v
```

Tests verify:
- X-Request-ID header is present in all responses
- Request IDs are unique across requests
- Request IDs are valid UUID format
- Header is present even on error responses (404, 500, etc.)

### Manual Testing

Run the manual test script:
```bash
# Start the backend
cd backend
python start.py

# In another terminal, run the test script
python test_middleware_manual.py
```

The script will:
1. Make requests to various endpoints
2. Verify X-Request-ID headers are present
3. Verify request IDs are unique
4. Check that 404 responses also include request IDs

## Requirements Satisfied

This implementation satisfies the following requirements from the specification:

- **Requirement 5.5**: Structured logging with request context
- **Requirement 8.1**: Request tracing with unique identifiers
- **Requirement 8.5**: Metrics and observability (request duration tracking)

## Benefits

1. **Debugging**: Trace individual requests through the system using request ID
2. **Performance Monitoring**: Track request duration for all endpoints
3. **Error Tracking**: Correlate errors with specific requests
4. **Distributed Tracing**: Request ID can be propagated to external services
5. **Support**: Users can provide request ID when reporting issues
6. **Analytics**: Aggregate logs by request ID for analysis

## Next Steps

The middleware is now ready for use. Consider:

1. **Propagating Request ID**: Pass request ID to external services (e.g., AI model calls)
2. **Dashboard Integration**: Use request IDs in monitoring dashboards
3. **Alert Configuration**: Set up alerts based on error rates or slow requests
4. **Log Aggregation**: Configure log aggregation service to index by request_id

## Usage in Route Handlers

Route handlers can access the request ID:

```python
@router.post("/inpaint")
async def inpaint_page(request: Request, data: InpaintRequest):
    request_id = request.state.request_id
    logger.info(f"Processing inpaint request", extra={"request_id": request_id})
    # ... rest of handler
```

This enables consistent request tracking throughout the application.
