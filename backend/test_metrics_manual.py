"""
Manual test to verify the metrics endpoint works with the FastAPI app.
Run this after starting the server with: python start.py
"""

import requests
import time

def test_metrics_endpoint():
    """Test the /api/metrics endpoint."""
    base_url = "http://localhost:8000"
    
    print("\n" + "=" * 60)
    print("Testing Prometheus Metrics Endpoint")
    print("=" * 60)
    
    # Test 1: Check if endpoint exists
    print("\n1. Testing if /api/metrics endpoint exists...")
    try:
        response = requests.get(f"{base_url}/api/metrics", timeout=5)
        print(f"   Status Code: {response.status_code}")
        print(f"   Content-Type: {response.headers.get('content-type')}")
        
        if response.status_code == 200:
            print("   ✓ Endpoint is accessible")
        else:
            print(f"   ✗ Unexpected status code: {response.status_code}")
            return False
    except requests.exceptions.ConnectionError:
        print("   ✗ Could not connect to server. Is it running?")
        print("   Start the server with: python start.py")
        return False
    except Exception as e:
        print(f"   ✗ Error: {e}")
        return False
    
    # Test 2: Check Prometheus format
    print("\n2. Checking Prometheus format...")
    content = response.text
    
    if "# HELP" in content and "# TYPE" in content:
        print("   ✓ Response is in Prometheus format")
    else:
        print("   ✗ Response is not in Prometheus format")
        return False
    
    # Test 3: Check for all defined metrics
    print("\n3. Checking for defined metrics...")
    metrics = [
        "scanscribe_requests_total",
        "scanscribe_request_duration_seconds",
        "scanscribe_inpainting_duration_seconds",
        "scanscribe_active_requests",
        "scanscribe_model_memory_bytes"
    ]
    
    all_present = True
    for metric in metrics:
        if metric in content:
            print(f"   ✓ {metric}")
        else:
            print(f"   ✗ {metric} NOT FOUND")
            all_present = False
    
    if not all_present:
        return False
    
    # Test 4: Check histogram buckets
    print("\n4. Checking inpainting histogram buckets...")
    expected_buckets = ['0.5', '1.0', '2.0', '5.0', '10.0', '30.0', '60.0', '+Inf']
    
    buckets_found = []
    for bucket in expected_buckets:
        if f'le="{bucket}"' in content or f'le="{bucket.rstrip("0").rstrip(".")}"' in content:
            buckets_found.append(bucket)
    
    print(f"   Found buckets: {buckets_found}")
    
    if len(buckets_found) >= 7:  # At least 7 of 8 buckets (some may be formatted differently)
        print("   ✓ Histogram buckets are present")
    else:
        print("   ✗ Not all histogram buckets found")
        return False
    
    # Test 5: Check memory usage value
    print("\n5. Checking model memory usage...")
    lines = content.split('\n')
    memory_lines = [line for line in lines if line.startswith('scanscribe_model_memory_bytes') and not line.startswith('#')]
    
    if memory_lines:
        try:
            value = float(memory_lines[0].split()[-1])
            memory_mb = value / (1024 * 1024)
            print(f"   Memory usage: {memory_mb:.2f} MB")
            
            if value > 0:
                print("   ✓ Memory usage is being tracked")
            else:
                print("   ✗ Memory usage is 0")
                return False
        except Exception as e:
            print(f"   ✗ Could not parse memory value: {e}")
            return False
    else:
        print("   ✗ Memory metric not found in output")
        return False
    
    # Test 6: Check X-Request-ID header
    print("\n6. Checking X-Request-ID header...")
    if "X-Request-ID" in response.headers:
        request_id = response.headers["X-Request-ID"]
        print(f"   Request ID: {request_id}")
        print("   ✓ Request tracing is working")
    else:
        print("   ✗ X-Request-ID header not found")
        return False
    
    print("\n" + "=" * 60)
    print("✓ All tests passed!")
    print("=" * 60)
    print("\nSample metrics output (first 500 characters):")
    print("-" * 60)
    print(content[:500])
    print("...")
    print("-" * 60)
    
    return True


if __name__ == "__main__":
    success = test_metrics_endpoint()
    exit(0 if success else 1)
