"""
Manual test script to verify request tracing middleware.

This script makes HTTP requests to the backend and verifies that:
1. X-Request-ID header is present in responses
2. Request IDs are unique
3. Logs contain request information
"""

import requests
import time

BASE_URL = "http://localhost:8000"

def test_middleware():
    print("Testing Request Tracing Middleware")
    print("=" * 50)
    
    # Test 1: Health endpoint
    print("\n1. Testing /health endpoint...")
    response = requests.get(f"{BASE_URL}/health")
    print(f"   Status: {response.status_code}")
    print(f"   X-Request-ID: {response.headers.get('X-Request-ID', 'NOT FOUND')}")
    assert "X-Request-ID" in response.headers, "X-Request-ID header missing!"
    request_id_1 = response.headers["X-Request-ID"]
    print(f"   ✓ Request ID present: {request_id_1}")
    
    # Test 2: Ready endpoint
    print("\n2. Testing /ready endpoint...")
    response = requests.get(f"{BASE_URL}/ready")
    print(f"   Status: {response.status_code}")
    print(f"   X-Request-ID: {response.headers.get('X-Request-ID', 'NOT FOUND')}")
    assert "X-Request-ID" in response.headers, "X-Request-ID header missing!"
    request_id_2 = response.headers["X-Request-ID"]
    print(f"   ✓ Request ID present: {request_id_2}")
    
    # Test 3: Root endpoint
    print("\n3. Testing / endpoint...")
    response = requests.get(f"{BASE_URL}/")
    print(f"   Status: {response.status_code}")
    print(f"   X-Request-ID: {response.headers.get('X-Request-ID', 'NOT FOUND')}")
    assert "X-Request-ID" in response.headers, "X-Request-ID header missing!"
    request_id_3 = response.headers["X-Request-ID"]
    print(f"   ✓ Request ID present: {request_id_3}")
    
    # Test 4: Verify uniqueness
    print("\n4. Verifying request ID uniqueness...")
    assert request_id_1 != request_id_2, "Request IDs should be unique!"
    assert request_id_2 != request_id_3, "Request IDs should be unique!"
    assert request_id_1 != request_id_3, "Request IDs should be unique!"
    print(f"   ✓ All request IDs are unique")
    
    # Test 5: 404 endpoint
    print("\n5. Testing 404 endpoint...")
    response = requests.get(f"{BASE_URL}/nonexistent")
    print(f"   Status: {response.status_code}")
    print(f"   X-Request-ID: {response.headers.get('X-Request-ID', 'NOT FOUND')}")
    assert "X-Request-ID" in response.headers, "X-Request-ID header missing on 404!"
    print(f"   ✓ Request ID present even on 404")
    
    print("\n" + "=" * 50)
    print("✓ All tests passed!")
    print("\nCheck the backend logs to verify:")
    print("  - Request start logs with request_id, method, path, client_ip")
    print("  - Request completion logs with status_code and duration_ms")
    print("  - X-Request-ID header in responses")

if __name__ == "__main__":
    try:
        test_middleware()
    except requests.exceptions.ConnectionError:
        print("\n❌ Error: Could not connect to backend at", BASE_URL)
        print("Please start the backend server first:")
        print("  cd backend")
        print("  python start.py")
    except AssertionError as e:
        print(f"\n❌ Test failed: {e}")
    except Exception as e:
        print(f"\n❌ Unexpected error: {e}")
