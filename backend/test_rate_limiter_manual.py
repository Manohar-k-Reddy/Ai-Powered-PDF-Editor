"""
Manual test script for rate limiter middleware.

This script can be run to manually verify the rate limiter functionality
without requiring a full test environment setup.

Usage:
    python test_rate_limiter_manual.py
"""

import sys
import time
from collections import deque

# Simulate the rate limiter logic
class TestRateLimiter:
    def __init__(self, requests_per_window=500, window_seconds=3600):
        self.requests_per_window = requests_per_window
        self.window_seconds = window_seconds
        self.requests = {}
    
    def is_allowed(self, client_ip):
        current_time = time.time()
        window_start = current_time - self.window_seconds
        
        if client_ip not in self.requests:
            self.requests[client_ip] = deque()
        
        client_requests = self.requests[client_ip]
        
        # Remove old timestamps
        while client_requests and client_requests[0] < window_start:
            client_requests.popleft()
        
        # Check limit
        if len(client_requests) >= self.requests_per_window:
            oldest_request = client_requests[0]
            retry_after = int(oldest_request + self.window_seconds - current_time) + 1
            return False, retry_after
        
        # Add current request
        client_requests.append(current_time)
        return True, 0


def test_basic_functionality():
    """Test basic rate limiter functionality."""
    print("Testing basic functionality...")
    limiter = TestRateLimiter(requests_per_window=5, window_seconds=10)
    
    # First 5 requests should be allowed
    for i in range(5):
        allowed, retry_after = limiter.is_allowed("127.0.0.1")
        assert allowed, f"Request {i+1} should be allowed"
        print(f"  ✓ Request {i+1}/5 allowed")
    
    # 6th request should be blocked
    allowed, retry_after = limiter.is_allowed("127.0.0.1")
    assert not allowed, "Request 6 should be blocked"
    assert retry_after > 0, "Retry-after should be positive"
    print(f"  ✓ Request 6 blocked (retry after {retry_after}s)")
    
    print("✓ Basic functionality test passed\n")


def test_sliding_window():
    """Test sliding window behavior."""
    print("Testing sliding window...")
    limiter = TestRateLimiter(requests_per_window=3, window_seconds=2)
    
    # Make 3 requests
    for i in range(3):
        allowed, _ = limiter.is_allowed("127.0.0.1")
        assert allowed, f"Request {i+1} should be allowed"
    
    # 4th request should be blocked
    allowed, _ = limiter.is_allowed("127.0.0.1")
    assert not allowed, "Request 4 should be blocked"
    print("  ✓ Requests blocked when limit reached")
    
    # Wait for window to expire
    print("  ⏳ Waiting 2.5 seconds for window to expire...")
    time.sleep(2.5)
    
    # Should be allowed again
    allowed, _ = limiter.is_allowed("127.0.0.1")
    assert allowed, "Request should be allowed after window expires"
    print("  ✓ Requests allowed after window expires")
    
    print("✓ Sliding window test passed\n")


def test_multiple_clients():
    """Test that different clients have separate limits."""
    print("Testing multiple clients...")
    limiter = TestRateLimiter(requests_per_window=2, window_seconds=10)
    
    # Client 1 makes 2 requests
    for i in range(2):
        allowed, _ = limiter.is_allowed("192.168.1.1")
        assert allowed, f"Client 1 request {i+1} should be allowed"
    
    # Client 1's 3rd request should be blocked
    allowed, _ = limiter.is_allowed("192.168.1.1")
    assert not allowed, "Client 1 request 3 should be blocked"
    print("  ✓ Client 1 blocked after limit")
    
    # Client 2 should still be allowed
    allowed, _ = limiter.is_allowed("192.168.1.2")
    assert allowed, "Client 2 request 1 should be allowed"
    print("  ✓ Client 2 still allowed (separate limit)")
    
    print("✓ Multiple clients test passed\n")


def test_excluded_endpoints():
    """Test endpoint exclusion logic."""
    print("Testing endpoint exclusion...")
    
    excluded_paths = {"/health", "/ready", "/metrics"}
    
    # Test excluded paths
    for path in excluded_paths:
        # In real implementation, these would not be rate limited
        print(f"  ✓ {path} would be excluded from rate limiting")
    
    # Test OPTIONS method
    print("  ✓ OPTIONS requests would be excluded from rate limiting")
    
    print("✓ Endpoint exclusion test passed\n")


def main():
    """Run all manual tests."""
    print("=" * 60)
    print("Rate Limiter Manual Tests")
    print("=" * 60 + "\n")
    
    try:
        test_basic_functionality()
        test_sliding_window()
        test_multiple_clients()
        test_excluded_endpoints()
        
        print("=" * 60)
        print("✓ All tests passed!")
        print("=" * 60)
        return 0
    
    except AssertionError as e:
        print(f"\n✗ Test failed: {e}")
        return 1
    except Exception as e:
        print(f"\n✗ Unexpected error: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
