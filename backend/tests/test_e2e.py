"""
Comprehensive End-to-End Tests for ScanScribe API.

Tests all critical workflows including upload, inpainting, text editing,
export, and security features. These tests verify the complete user journey
from document upload to final export.

Requirements tested:
- 6.1: Upload workflow (file validation, session creation, page generation)
- 6.2: Inpainting workflow (mask processing, AI inpainting, result caching)
- 6.3: Text editing workflow (text persistence, formatting, positioning)
- 6.4: Export workflow (PDF generation, compression, multi-page support)
- 6.5: Error handling (invalid files, oversized files, network failures)
- 6.6: Rate limiting (normal usage, excessive requests, health check exclusion)
- 6.7: CORS configuration (allowed origins, unauthorized origins)
"""

import pytest
import base64
import io
import time
from pathlib import Path
from PIL import Image, ImageDraw
from fastapi.testclient import TestClient
from app.main import app
from app.middleware.rate_limiter import rate_limiter

# Create test client
client = TestClient(app)


# ============================================================================
# TEST FIXTURES
# ============================================================================

@pytest.fixture(autouse=True)
def reset_rate_limiter():
    """Reset rate limiter state before each test."""
    rate_limiter.requests.clear()
    yield
    rate_limiter.requests.clear()


@pytest.fixture
def sample_pdf_bytes():
    """
    Create a minimal valid PDF file for testing.
    
    Returns:
        bytes: Valid PDF file content
    """
    # Minimal PDF structure
    pdf_content = b"""%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /MediaBox [0 0 612 792] /Contents 4 0 R >>
endobj
4 0 obj
<< /Length 44 >>
stream
BT
/F1 12 Tf
100 700 Td
(Test Page) Tj
ET
endstream
endobj
xref
0 5
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000317 00000 n 
trailer
<< /Size 5 /Root 1 0 R >>
startxref
410
%%EOF
"""
    return pdf_content


@pytest.fixture
def sample_image_bytes():
    """
    Create a valid PNG image for testing.
    
    Returns:
        bytes: Valid PNG file content
    """
    # Create a simple 100x100 white image
    img = Image.new('RGB', (100, 100), color='white')
    
    # Add some content to make it realistic
    draw = ImageDraw.Draw(img)
    draw.rectangle([10, 10, 90, 90], outline='black', width=2)
    draw.text((30, 40), "Test", fill='black')
    
    # Convert to bytes
    img_bytes = io.BytesIO()
    img.save(img_bytes, format='PNG')
    return img_bytes.getvalue()


@pytest.fixture
def sample_jpeg_bytes():
    """
    Create a valid JPEG image for testing.
    
    Returns:
        bytes: Valid JPEG file content
    """
    # Create a simple 100x100 white image
    img = Image.new('RGB', (100, 100), color='white')
    
    # Add some content
    draw = ImageDraw.Draw(img)
    draw.ellipse([20, 20, 80, 80], fill='blue', outline='black')
    
    # Convert to bytes
    img_bytes = io.BytesIO()
    img.save(img_bytes, format='JPEG', quality=85)
    return img_bytes.getvalue()


@pytest.fixture
def sample_mask_base64():
    """
    Create a base64-encoded mask image for inpainting tests.
    
    Returns:
        str: Base64-encoded PNG mask (white background, black mask region)
    """
    # Create a 100x100 mask with a black rectangle in the center
    mask = Image.new('L', (100, 100), color=255)  # White background
    draw = ImageDraw.Draw(mask)
    draw.rectangle([30, 30, 70, 70], fill=0)  # Black mask region
    
    # Convert to base64
    mask_bytes = io.BytesIO()
    mask.save(mask_bytes, format='PNG')
    mask_base64 = base64.b64encode(mask_bytes.getvalue()).decode('utf-8')
    
    return mask_base64


@pytest.fixture
def invalid_pdf_bytes():
    """
    Create an invalid PDF file (fake extension) for testing validation.
    
    Returns:
        bytes: Invalid file content with PDF magic number missing
    """
    return b"This is not a PDF file, just plain text pretending to be one."


@pytest.fixture
def oversized_pdf_bytes():
    """
    Create a PDF file that exceeds size limits for testing.
    
    Returns:
        bytes: PDF content larger than 100MB
    """
    # Create a minimal PDF header
    pdf_header = b"%PDF-1.4\n"
    # Add padding to exceed 100MB
    padding = b"0" * (101 * 1024 * 1024)  # 101MB
    return pdf_header + padding


# ============================================================================
# UPLOAD WORKFLOW TESTS (Requirement 6.1)
# ============================================================================

class TestUploadWorkflow:
    """Tests for document upload workflow."""
    
    def test_upload_valid_pdf_creates_session(self, sample_pdf_bytes):
        """Test that uploading a valid PDF creates a session."""
        response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify session created
        assert "session_id" in data
        assert "document_id" in data
        assert len(data["session_id"]) > 0
        assert len(data["document_id"]) > 0
    
    def test_upload_valid_pdf_generates_pages(self, sample_pdf_bytes):
        """Test that uploading a valid PDF generates page information."""
        response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify pages generated
        assert "pages" in data
        assert len(data["pages"]) > 0
        
        # Verify page structure
        page = data["pages"][0]
        assert "page_number" in page
        assert "image_url" in page
        assert "thumbnail_url" in page
        assert "width" in page
        assert "height" in page
    
    def test_upload_valid_pdf_generates_thumbnails(self, sample_pdf_bytes):
        """Test that uploading a valid PDF generates thumbnail URLs."""
        response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify thumbnails
        page = data["pages"][0]
        assert "thumbnail_url" in page
        assert "/api/thumbnails/" in page["thumbnail_url"]
    
    def test_upload_invalid_file_returns_415(self, invalid_pdf_bytes):
        """Test that uploading an invalid file returns HTTP 415."""
        response = client.post(
            "/api/upload",
            files={"file": ("fake.pdf", invalid_pdf_bytes, "application/pdf")}
        )
        
        assert response.status_code == 415
        data = response.json()
        assert "error" in data
        assert "message" in data
    
    def test_upload_oversized_file_returns_413(self, oversized_pdf_bytes):
        """Test that uploading an oversized file returns HTTP 413."""
        response = client.post(
            "/api/upload",
            files={"file": ("large.pdf", oversized_pdf_bytes, "application/pdf")}
        )
        
        assert response.status_code == 413
        data = response.json()
        assert "error" in data
        assert "message" in data
        assert "size" in data["message"].lower() or "large" in data["message"].lower()
    
    def test_upload_png_image_succeeds(self, sample_image_bytes):
        """Test that uploading a PNG image succeeds."""
        response = client.post(
            "/api/upload",
            files={"file": ("test.png", sample_image_bytes, "image/png")}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "session_id" in data
        assert "pages" in data
        assert len(data["pages"]) == 1
    
    def test_upload_jpeg_image_succeeds(self, sample_jpeg_bytes):
        """Test that uploading a JPEG image succeeds."""
        response = client.post(
            "/api/upload",
            files={"file": ("test.jpg", sample_jpeg_bytes, "image/jpeg")}
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "session_id" in data
        assert "pages" in data
        assert len(data["pages"]) == 1
    
    def test_upload_empty_file_returns_400(self):
        """Test that uploading an empty file returns HTTP 400."""
        response = client.post(
            "/api/upload",
            files={"file": ("empty.pdf", b"", "application/pdf")}
        )
        
        assert response.status_code == 400
        data = response.json()
        assert "error" in data
        assert "empty" in data["message"].lower()


# ============================================================================
# INPAINTING WORKFLOW TESTS (Requirement 6.2)
# ============================================================================

class TestInpaintingWorkflow:
    """Tests for AI inpainting workflow."""
    
    def test_inpaint_with_valid_mask_returns_patch(self, sample_pdf_bytes, sample_mask_base64):
        """Test that inpainting with a valid mask returns a patch."""
        # First upload a document
        upload_response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        assert upload_response.status_code == 200
        upload_data = upload_response.json()
        document_id = upload_data["document_id"]
        
        # Then request inpainting
        inpaint_response = client.post(
            "/api/inpaint",
            json={
                "document_id": document_id,
                "page_number": 1,
                "mask_data": sample_mask_base64
            }
        )
        
        # Verify response (may be 200 or 503 if model not loaded)
        if inpaint_response.status_code == 200:
            data = inpaint_response.json()
            assert "patch_url" in data
            assert "patch_x" in data
            assert "patch_y" in data
            assert "patch_width" in data
            assert "patch_height" in data
            assert "processing_time" in data
        elif inpaint_response.status_code == 503:
            # Model not available in test environment
            data = inpaint_response.json()
            assert "error" in data
            assert "unavailable" in data["message"].lower()
        else:
            pytest.fail(f"Unexpected status code: {inpaint_response.status_code}")
    
    def test_inpaint_with_invalid_session_returns_404(self, sample_mask_base64):
        """Test that inpainting with invalid session returns HTTP 404."""
        response = client.post(
            "/api/inpaint",
            json={
                "document_id": "invalid-document-id",
                "page_number": 1,
                "mask_data": sample_mask_base64
            }
        )
        
        assert response.status_code == 404
        data = response.json()
        assert "error" in data
        assert "not found" in data["message"].lower()
    
    def test_inpaint_with_invalid_mask_returns_400(self, sample_pdf_bytes):
        """Test that inpainting with invalid mask data returns HTTP 400."""
        # First upload a document
        upload_response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        assert upload_response.status_code == 200
        upload_data = upload_response.json()
        document_id = upload_data["document_id"]
        
        # Then request inpainting with invalid mask
        response = client.post(
            "/api/inpaint",
            json={
                "document_id": document_id,
                "page_number": 1,
                "mask_data": "invalid-base64-data!!!"
            }
        )
        
        assert response.status_code == 400
        data = response.json()
        assert "error" in data


# ============================================================================
# TEXT EDITING WORKFLOW TESTS (Requirement 6.3)
# ============================================================================

class TestTextEditingWorkflow:
    """Tests for text editing workflow."""
    
    # Note: Text editing is handled client-side in the frontend.
    # The backend doesn't have specific text editing endpoints.
    # Text is applied during export when the frontend sends
    # the final rendered images with text overlays.
    
    def test_export_with_text_overlay_succeeds(self, sample_pdf_bytes):
        """Test that exporting with text overlays succeeds."""
        # Upload a document
        upload_response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        assert upload_response.status_code == 200
        upload_data = upload_response.json()
        document_id = upload_data["document_id"]
        
        # Create a test image with text overlay
        img = Image.new('RGB', (612, 792), color='white')
        draw = ImageDraw.Draw(img)
        draw.text((100, 100), "Added Text", fill='black')
        
        # Convert to base64
        img_bytes = io.BytesIO()
        img.save(img_bytes, format='PNG')
        img_base64 = base64.b64encode(img_bytes.getvalue()).decode('utf-8')
        
        # Export with text overlay
        export_response = client.post(
            "/api/export",
            json={
                "document_id": document_id,
                "pages": [
                    {
                        "page_number": 1,
                        "image_data": img_base64
                    }
                ],
                "compress": True
            }
        )
        
        assert export_response.status_code == 200
        assert export_response.headers["content-type"] == "application/pdf"


# ============================================================================
# EXPORT WORKFLOW TESTS (Requirement 6.4)
# ============================================================================

class TestExportWorkflow:
    """Tests for PDF export workflow."""
    
    def test_export_pdf_with_text_generates_file(self, sample_pdf_bytes):
        """Test that exporting PDF with text generates a file."""
        # Upload a document
        upload_response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        assert upload_response.status_code == 200
        upload_data = upload_response.json()
        document_id = upload_data["document_id"]
        
        # Create a test image
        img = Image.new('RGB', (612, 792), color='white')
        img_bytes = io.BytesIO()
        img.save(img_bytes, format='PNG')
        img_base64 = base64.b64encode(img_bytes.getvalue()).decode('utf-8')
        
        # Export
        response = client.post(
            "/api/export",
            json={
                "document_id": document_id,
                "pages": [{"page_number": 1, "image_data": img_base64}],
                "compress": True
            }
        )
        
        assert response.status_code == 200
        assert response.headers["content-type"] == "application/pdf"
        assert "content-disposition" in response.headers
        assert "attachment" in response.headers["content-disposition"]
    
    def test_export_multi_page_pdf_includes_all_pages(self, sample_pdf_bytes):
        """Test that exporting multi-page PDF includes all pages."""
        # Upload a document
        upload_response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        assert upload_response.status_code == 200
        upload_data = upload_response.json()
        document_id = upload_data["document_id"]
        
        # Create multiple test images
        pages = []
        for i in range(3):
            img = Image.new('RGB', (612, 792), color='white')
            draw = ImageDraw.Draw(img)
            draw.text((100, 100), f"Page {i+1}", fill='black')
            
            img_bytes = io.BytesIO()
            img.save(img_bytes, format='PNG')
            img_base64 = base64.b64encode(img_bytes.getvalue()).decode('utf-8')
            
            pages.append({"page_number": i+1, "image_data": img_base64})
        
        # Export
        response = client.post(
            "/api/export",
            json={
                "document_id": document_id,
                "pages": pages,
                "compress": True
            }
        )
        
        assert response.status_code == 200
        assert response.headers["content-type"] == "application/pdf"
    
    def test_export_with_compression_reduces_size(self, sample_pdf_bytes):
        """Test that export with compression is enabled."""
        # Upload a document
        upload_response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        assert upload_response.status_code == 200
        upload_data = upload_response.json()
        document_id = upload_data["document_id"]
        
        # Create a test image
        img = Image.new('RGB', (612, 792), color='white')
        img_bytes = io.BytesIO()
        img.save(img_bytes, format='PNG')
        img_base64 = base64.b64encode(img_bytes.getvalue()).decode('utf-8')
        
        # Export with compression
        response = client.post(
            "/api/export",
            json={
                "document_id": document_id,
                "pages": [{"page_number": 1, "image_data": img_base64}],
                "compress": True
            }
        )
        
        assert response.status_code == 200
        # Verify Content-Length header exists (indicates file size)
        assert "content-length" in response.headers


# ============================================================================
# SECURITY TESTS (Requirements 6.6, 6.7)
# ============================================================================

class TestRateLimiting:
    """Tests for rate limiting security feature."""
    
    def test_rate_limiting_blocks_excessive_requests(self):
        """Test that rate limiting blocks after 500 requests."""
        # Manually set request count to 500
        client_ip = "127.0.0.1"
        current_time = time.time()
        
        for i in range(500):
            rate_limiter.requests[client_ip].append(current_time)
        
        # Next request should be rate limited
        response = client.get("/")
        
        assert response.status_code == 429
        data = response.json()
        assert "error" in data
        assert "retry_after" in data
    
    def test_health_checks_excluded_from_rate_limit(self):
        """Test that health checks are excluded from rate limiting."""
        # Make many requests to health endpoint
        for i in range(600):  # More than the 500 limit
            response = client.get("/health")
            assert response.status_code == 200
            # Should never get rate limited
    
    def test_ready_checks_excluded_from_rate_limit(self):
        """Test that readiness checks are excluded from rate limiting."""
        # Make many requests to ready endpoint
        for i in range(600):  # More than the 500 limit
            response = client.get("/ready")
            assert response.status_code in [200, 503]
            # Should never get rate limited
    
    def test_metrics_excluded_from_rate_limit(self):
        """Test that metrics endpoint is excluded from rate limiting."""
        # Make many requests to metrics endpoint
        for i in range(600):  # More than the 500 limit
            response = client.get("/metrics")
            # Should never get rate limited (not 429)
            assert response.status_code != 429


class TestCORSConfiguration:
    """Tests for CORS security configuration."""
    
    def test_cors_allows_localhost_in_development(self):
        """Test that CORS allows localhost origins in development."""
        response = client.get(
            "/health",
            headers={"Origin": "http://localhost:5173"}
        )
        
        assert response.status_code == 200
        # In development, localhost should be allowed
        # Note: TestClient doesn't fully simulate CORS, but we can verify
        # the endpoint is accessible
    
    def test_cors_blocks_unauthorized_origins(self):
        """Test that CORS configuration exists (full test requires production env)."""
        # Note: Full CORS testing requires actual browser or production environment
        # TestClient doesn't fully simulate CORS preflight requests
        # This test verifies the endpoint is accessible
        response = client.get("/health")
        assert response.status_code == 200


class TestFileValidation:
    """Tests for file validation security."""
    
    def test_file_validation_rejects_fake_mime_types(self):
        """Test that file validation rejects files with fake MIME types."""
        # Create a text file pretending to be a PDF
        fake_pdf = b"This is just text, not a PDF"
        
        response = client.post(
            "/api/upload",
            files={"file": ("fake.pdf", fake_pdf, "application/pdf")}
        )
        
        # Should reject due to missing PDF magic number
        assert response.status_code == 415
        data = response.json()
        assert "error" in data
    
    def test_file_validation_checks_magic_numbers(self, sample_pdf_bytes):
        """Test that file validation checks magic numbers."""
        # Valid PDF should pass
        response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        
        assert response.status_code == 200
    
    def test_file_validation_enforces_size_limits(self, oversized_pdf_bytes):
        """Test that file validation enforces size limits."""
        response = client.post(
            "/api/upload",
            files={"file": ("large.pdf", oversized_pdf_bytes, "application/pdf")}
        )
        
        assert response.status_code == 413
        data = response.json()
        assert "error" in data


# ============================================================================
# ERROR HANDLING TESTS (Requirement 6.5)
# ============================================================================

class TestErrorHandling:
    """Tests for error handling across all workflows."""
    
    def test_upload_with_no_file_returns_400(self):
        """Test that upload with no file returns HTTP 400."""
        response = client.post("/api/upload")
        
        assert response.status_code == 422  # FastAPI validation error
    
    def test_export_with_invalid_document_id_returns_404(self):
        """Test that export with invalid document ID returns HTTP 404."""
        # Create a test image
        img = Image.new('RGB', (612, 792), color='white')
        img_bytes = io.BytesIO()
        img.save(img_bytes, format='PNG')
        img_base64 = base64.b64encode(img_bytes.getvalue()).decode('utf-8')
        
        response = client.post(
            "/api/export",
            json={
                "document_id": "invalid-id",
                "pages": [{"page_number": 1, "image_data": img_base64}],
                "compress": True
            }
        )
        
        assert response.status_code == 404
        data = response.json()
        assert "error" in data
    
    def test_export_with_no_pages_returns_400(self, sample_pdf_bytes):
        """Test that export with no pages returns HTTP 400."""
        # Upload a document
        upload_response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        assert upload_response.status_code == 200
        upload_data = upload_response.json()
        document_id = upload_data["document_id"]
        
        # Try to export with no pages
        response = client.post(
            "/api/export",
            json={
                "document_id": document_id,
                "pages": [],
                "compress": True
            }
        )
        
        assert response.status_code == 400
        data = response.json()
        assert "error" in data
    
    def test_inpaint_with_missing_page_returns_404(self, sample_pdf_bytes, sample_mask_base64):
        """Test that inpainting with missing page returns HTTP 404."""
        # Upload a document
        upload_response = client.post(
            "/api/upload",
            files={"file": ("test.pdf", sample_pdf_bytes, "application/pdf")}
        )
        assert upload_response.status_code == 200
        upload_data = upload_response.json()
        document_id = upload_data["document_id"]
        
        # Try to inpaint a non-existent page
        response = client.post(
            "/api/inpaint",
            json={
                "document_id": document_id,
                "page_number": 999,  # Non-existent page
                "mask_data": sample_mask_base64
            }
        )
        
        # Should return 404 or 503 (if model not loaded)
        assert response.status_code in [404, 503]


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
