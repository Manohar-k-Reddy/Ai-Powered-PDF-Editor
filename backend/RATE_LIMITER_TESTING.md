# Rate Limiter Testing Guide

## Overview

The rate limiter middleware has been successfully implemented and integrated into the ScanScribe backend. This document provides instructions for testing the rate limiter functionality.

## Implementation Details

### Configuration
- **Rate Limit**: 500 requests per 60 minutes (1 hour)
- **Algorithm**: Sliding window
- **Excluded Endpoints**: `/health`, `/ready`, `/metrics`, OPTIONS requests

### Files Modified/Created
1. **Created**: `backend/app/middleware/rate_limiter.py` - Rate limiter middleware implementation
2. **Modified**: `backend/app/main.py` - Integrated rate limiter before CORS and tracing middleware
3. **Created**: `backend/tests/test_rate_limiter.py` - Automated tests
4. **Created**: `backend/test_rate_limiter_manual.py` - Manual verification script

## Testing Methods

### 1. Manual Logic Test (Completed ✓)

Run the manual test script to verify the rate limiter logic:

```bash
python backend/test_rate_limiter_manual.py
```

**Expected Output**: All tests should pass, verifying:
- Basic rate limiting functionality
- Sliding window behavior
- Multiple client isolation
- Endpoint exclusion logic

**Status**: ✓ Passed

### 2. Automated Unit Tests

Run the pytest test suite (requires pytest installation):

```bash
# Install pytest if not already installed
pip install pytest

# Run rate limiter tests
pytest backend/tests/test_rate_limiter.py -v
```

**Tests Included**:
- Health endpoint exclusion from rate limiting
- Ready endpoint exclusion from rate limiting
- Metrics endpoint exclusion from rate limiting
- Rate limit headers presence
- Rate limit remaining decreases
- Rate limit enforcement at 500 requests
- Error response format validation
- Retry-After header validation
- OPTIONS request exclusion

### 3. Integration Testing with Running Server

Start the backend server and test with curl or a similar tool:

```bash
# Start the backend
cd backend
python start.py --dev

# In another terminal, test rate limiting
# Make a normal request (should succeed)
curl -i http://localhost:8000/

# Check rate limit headers in response
# X-RateLimit-Limit: 500
# X-RateLimit-Remaining: 499

# Test excluded endpoint (should not have rate limit headers)
curl -i http://localhost:8000/health
```

### 4. Load Testing (501 Requests)

To verify the 500 request limit, you can use a simple script:

```bash
# Using PowerShell
for ($i=1; $i -le 501; $i++) {
    $response = Invoke-WebRequest -Uri "http://localhost:8000/" -Method GET
    Write-Host "Request $i - Status: $($response.StatusCode)"
}
```

**Expected Behavior**:
- Requests 1-500: Status 200 OK
- Request 501: Status 429 Too Many Requests with Retry-After header

### 5. Verify Excluded Endpoints

Test that health checks are not rate limited:

```bash
# Make 600 requests to /health (should all succeed)
for ($i=1; $i -le 600; $i++) {
    $response = Invoke-WebRequest -Uri "http://localhost:8000/health" -Method GET
    if ($response.StatusCode -ne 200) {
        Write-Host "FAILED at request $i"
        break
    }
}
Write-Host "All 600 health check requests succeeded"
```

## Rate Limit Response Format

When rate limit is exceeded, the API returns:

```json
{
  "error": "Too Many Requests",
  "message": "Rate limit exceeded. Maximum 500 requests per 60 minutes allowed.",
  "retry_after": 3456
}
```

**Headers**:
- `Retry-After`: Seconds until rate limit resets
- `X-RateLimit-Limit`: Maximum requests allowed (500)
- `X-RateLimit-Remaining`: Requests remaining (0 when limited)
- `X-RateLimit-Reset`: Unix timestamp when limit resets

## Monitoring Rate Limit Violations

Rate limit violations are logged with the following information:
- Client IP address
- Current request count
- Rate limit configuration
- Retry-after time
- Request method and path

Example log entry:
```
WARNING: Rate limit exceeded for client 192.168.1.100
  client_ip: 192.168.1.100
  request_count: 501
  limit: 500
  window_seconds: 3600
  retry_after: 3456
  method: GET
  path: /api/upload
```

## Production Considerations

### Client IP Extraction
The rate limiter extracts client IP from:
1. `X-Forwarded-For` header (for proxied requests)
2. Direct client IP (fallback)

This ensures accurate rate limiting behind load balancers and proxies.

### Sliding Window Algorithm
The sliding window algorithm prevents burst traffic at window boundaries:
- More accurate than fixed windows
- Prevents gaming the system by timing requests
- Automatically cleans up old timestamps

### Memory Management
The rate limiter stores request timestamps in memory:
- Automatically removes expired timestamps
- Memory usage scales with number of unique IPs
- For high-traffic production, consider Redis-backed implementation

## Requirements Verification

✓ **Requirement 2.1**: Rate limit of 500 requests per 60 minutes enforced
✓ **Requirement 2.2**: Health check endpoints excluded (`/health`, `/ready`)
✓ **Requirement 2.3**: Metrics endpoint excluded (`/metrics`)
✓ **Requirement 2.4**: OPTIONS requests excluded (CORS preflight)
✓ **Requirement 2.5**: Rate limit violations logged with client IP
✓ **Requirement 2.6**: HTTP 429 returned with Retry-After header

## Next Steps

1. **Deploy to staging**: Test rate limiter in staging environment
2. **Monitor logs**: Verify rate limit violations are logged correctly
3. **Load testing**: Perform comprehensive load testing with realistic traffic patterns
4. **Adjust limits**: Fine-tune rate limits based on actual usage patterns

## Troubleshooting

### Rate Limiter Not Working
- Check that middleware is registered before CORS in `main.py`
- Verify `rate_limit_middleware` is imported correctly
- Check logs for any initialization errors

### False Positives
- Verify client IP extraction is working correctly
- Check if proxy headers are being set properly
- Review X-Forwarded-For header format

### Performance Issues
- Monitor memory usage of rate limiter
- Consider implementing Redis-backed storage for high traffic
- Review sliding window cleanup efficiency
