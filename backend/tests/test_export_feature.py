"""
Test export feature with compression options.

This test validates that the export API:
1. Accepts compression enabled/disabled parameter
2. Achieves at least 40% file size reduction with compression
3. Maintains visual quality of compressed PDFs
4. Returns proper file size information

Requirements: 4.4, 4.5
"""

import os
import sys
import logging
from pathlib import Path
from typing import Tuple
import numpy as np
from PIL import Image, ImageDraw
import base64
import io

# Add backend to path
backend_dir = Path(__file__).parent.parent
sys.path.insert(0, str(backend_dir))

from app.services.pdf_processor import PDFProcessor
from app.models.export_request import ExportRequest, ExportPageData

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


class TestImageGenerator:
    """Generate test images for export testing."""
    
    @staticmethod
    def create_test_page_image(width: int = 2550, height: int = 3300) -> Image.Image:
        """
        Create a test page image with text-like content.
        
        Args:
            width: Image width in pixels
            height: Image height in pixels
            
        Returns:
            PIL Image object
        """
        # Create white background
        img = Image.new('RGB', (width, height), color=(255, 255, 255))
        draw = ImageDraw.Draw(img)
        
        # Add colored header
        draw.rectangle([0, 0, width, 200], fill=(70, 130, 180))  # Steel blue
        
        # Add title text simulation (white rectangles on blue)
        draw.rectangle([100, 50, 1000, 120], fill=(255, 255, 255))
        
        # Add black text-like rectangles (simulating paragraphs)
        for i in range(30):
            y = 250 + i * 100
            # Vary line lengths to simulate text
            line_width = 2000 if i % 3 != 0 else 1500
            draw.rectangle([100, y, 100 + line_width, y + 40], fill=(0, 0, 0))
        
        # Add some colored elements (simulating highlights or images)
        draw.rectangle([100, 3000, 600, 3200], fill=(255, 200, 100))  # Orange box
        draw.rectangle([700, 3000, 1200, 3200], fill=(100, 200, 255))  # Blue box
        
        return img
    
    @staticmethod
    def image_to_base64(img: Image.Image) -> str:
        """
        Convert PIL Image to base64 string.
        
        Args:
            img: PIL Image object
            
        Returns:
            Base64 encoded string (without data URL prefix)
        """
        buffer = io.BytesIO()
        img.save(buffer, format='PNG')
        img_bytes = buffer.getvalue()
        return base64.b64encode(img_bytes).decode('utf-8')


class VisualQualityChecker:
    """Check visual quality of compressed images."""
    
    @staticmethod
    def calculate_psnr(original: Image.Image, compressed: Image.Image) -> float:
        """
        Calculate Peak Signal-to-Noise Ratio between two images.
        
        Higher PSNR indicates better quality. Typical values:
        - > 40 dB: Excellent quality
        - 30-40 dB: Good quality
        - 20-30 dB: Acceptable quality
        - < 20 dB: Poor quality
        
        Args:
            original: Original image
            compressed: Compressed image
            
        Returns:
            PSNR value in dB
        """
        # Ensure same size
        if original.size != compressed.size:
            compressed = compressed.resize(original.size, Image.Resampling.LANCZOS)
        
        # Convert to numpy arrays
        orig_array = np.array(original.convert('RGB')).astype(np.float64)
        comp_array = np.array(compressed.convert('RGB')).astype(np.float64)
        
        # Calculate MSE
        mse = np.mean((orig_array - comp_array) ** 2)
        
        if mse == 0:
            return float('inf')  # Perfect match
        
        # Calculate PSNR
        max_pixel = 255.0
        psnr = 20 * np.log10(max_pixel / np.sqrt(mse))
        
        return psnr
    
    @staticmethod
    def calculate_ssim_simple(original: Image.Image, compressed: Image.Image) -> float:
        """
        Calculate a simplified Structural Similarity Index.
        
        This is a simplified version that checks:
        - Luminance similarity
        - Contrast similarity
        - Structure similarity
        
        Returns value between 0 and 1, where 1 is perfect similarity.
        
        Args:
            original: Original image
            compressed: Compressed image
            
        Returns:
            SSIM value (0-1)
        """
        # Ensure same size
        if original.size != compressed.size:
            compressed = compressed.resize(original.size, Image.Resampling.LANCZOS)
        
        # Convert to grayscale for simplicity
        orig_gray = np.array(original.convert('L')).astype(np.float64)
        comp_gray = np.array(compressed.convert('L')).astype(np.float64)
        
        # Calculate means
        mu1 = np.mean(orig_gray)
        mu2 = np.mean(comp_gray)
        
        # Calculate variances
        var1 = np.var(orig_gray)
        var2 = np.var(comp_gray)
        
        # Calculate covariance
        covar = np.mean((orig_gray - mu1) * (comp_gray - mu2))
        
        # Constants for stability
        c1 = (0.01 * 255) ** 2
        c2 = (0.03 * 255) ** 2
        
        # Calculate SSIM
        luminance = (2 * mu1 * mu2 + c1) / (mu1**2 + mu2**2 + c1)
        contrast = (2 * np.sqrt(var1) * np.sqrt(var2) + c2) / (var1 + var2 + c2)
        structure = (covar + c2/2) / (np.sqrt(var1) * np.sqrt(var2) + c2/2)
        
        ssim = luminance * contrast * structure
        
        return max(0.0, min(1.0, ssim))  # Clamp to [0, 1]


def test_export_api_compression_parameter():
    """
    Test that export API accepts and respects compression parameter.
    
    Requirements: 4.2, 4.3, 4.4
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 1: Export API Compression Parameter")
    logger.info("="*70)
    
    # Setup
    test_dir = Path("backend/tmp/test_export")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    # Create test images
    logger.info("\nCreating test page images...")
    test_images = []
    for i in range(3):
        img = TestImageGenerator.create_test_page_image()
        img_path = test_dir / f"test_page_{i+1}.png"
        img.save(img_path, 'PNG')
        test_images.append(str(img_path))
        logger.info(f"Created test image {i+1}: {img_path.stat().st_size:,} bytes")
    
    # Initialize PDF processor
    processor = PDFProcessor()
    
    # Test with compression=True
    logger.info("\n--- Testing with compress=True ---")
    output_dir_compressed = test_dir / "output_compressed"
    pdf_compressed = processor.compile_images_to_pdf(
        image_paths=test_images,
        output_path=str(output_dir_compressed),
        original_filename="test_compressed",
        compress=True
    )
    
    compressed_size = Path(pdf_compressed).stat().st_size
    logger.info(f"Compressed PDF size: {compressed_size:,} bytes ({compressed_size / 1024 / 1024:.2f} MB)")
    
    # Test with compression=False
    logger.info("\n--- Testing with compress=False ---")
    output_dir_uncompressed = test_dir / "output_uncompressed"
    pdf_uncompressed = processor.compile_images_to_pdf(
        image_paths=test_images,
        output_path=str(output_dir_uncompressed),
        original_filename="test_uncompressed",
        compress=False
    )
    
    uncompressed_size = Path(pdf_uncompressed).stat().st_size
    logger.info(f"Uncompressed PDF size: {uncompressed_size:,} bytes ({uncompressed_size / 1024 / 1024:.2f} MB)")
    
    # Calculate compression ratio
    compression_ratio = (1 - compressed_size / uncompressed_size) * 100
    
    logger.info(f"\n{'='*70}")
    logger.info(f"RESULTS:")
    logger.info(f"Uncompressed: {uncompressed_size:,} bytes ({uncompressed_size / 1024 / 1024:.2f} MB)")
    logger.info(f"Compressed: {compressed_size:,} bytes ({compressed_size / 1024 / 1024:.2f} MB)")
    logger.info(f"Compression ratio: {compression_ratio:.1f}%")
    logger.info(f"{'='*70}")
    
    # Verify compression actually reduced size
    passed = compressed_size < uncompressed_size
    
    logger.info(f"\nTest {'PASSED' if passed else 'FAILED'}")
    
    return {
        'test': 'compression_parameter',
        'compressed_size': compressed_size,
        'uncompressed_size': uncompressed_size,
        'compression_ratio': compression_ratio,
        'passed': passed
    }


def test_minimum_compression_ratio():
    """
    Test that compression achieves at least 40% file size reduction.
    
    Requirements: 4.4
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 2: Minimum 40% Compression Ratio")
    logger.info("="*70)
    
    # Setup
    test_dir = Path("backend/tmp/test_export")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    # Create test images with various content types
    logger.info("\nCreating diverse test images...")
    test_images = []
    
    # Image 1: Text-heavy page
    img1 = TestImageGenerator.create_test_page_image()
    img1_path = test_dir / "text_heavy.png"
    img1.save(img1_path, 'PNG')
    test_images.append(str(img1_path))
    
    # Image 2: Mixed content
    img2 = Image.new('RGB', (2550, 3300), color=(255, 255, 255))
    draw = ImageDraw.Draw(img2)
    # Add gradient-like pattern (more compressible)
    for i in range(0, 3300, 10):
        color_val = int(255 * (i / 3300))
        draw.rectangle([0, i, 2550, i+10], fill=(color_val, color_val, 255))
    img2_path = test_dir / "mixed_content.png"
    img2.save(img2_path, 'PNG')
    test_images.append(str(img2_path))
    
    # Image 3: Simple content (highly compressible)
    img3 = Image.new('RGB', (2550, 3300), color=(255, 255, 255))
    draw = ImageDraw.Draw(img3)
    draw.rectangle([100, 100, 2450, 3200], fill=(240, 240, 240))
    draw.rectangle([200, 200, 2350, 3100], fill=(0, 0, 0))
    img3_path = test_dir / "simple_content.png"
    img3.save(img3_path, 'PNG')
    test_images.append(str(img3_path))
    
    # Initialize PDF processor
    processor = PDFProcessor()
    
    # Compile without compression
    output_dir = test_dir / "output_ratio_test"
    pdf_uncompressed = processor.compile_images_to_pdf(
        image_paths=test_images,
        output_path=str(output_dir),
        original_filename="ratio_test_uncompressed",
        compress=False
    )
    
    # Compile with compression
    pdf_compressed = processor.compile_images_to_pdf(
        image_paths=test_images,
        output_path=str(output_dir),
        original_filename="ratio_test_compressed",
        compress=True
    )
    
    # Calculate compression ratio
    uncompressed_size = Path(pdf_uncompressed).stat().st_size
    compressed_size = Path(pdf_compressed).stat().st_size
    compression_ratio = (1 - compressed_size / uncompressed_size) * 100
    
    logger.info(f"\n{'='*70}")
    logger.info(f"RESULTS:")
    logger.info(f"Uncompressed: {uncompressed_size:,} bytes ({uncompressed_size / 1024 / 1024:.2f} MB)")
    logger.info(f"Compressed: {compressed_size:,} bytes ({compressed_size / 1024 / 1024:.2f} MB)")
    logger.info(f"Compression ratio: {compression_ratio:.1f}%")
    logger.info(f"Requirement: At least 40% reduction")
    logger.info(f"{'='*70}")
    
    # Verify requirement: at least 40% compression
    passed = compression_ratio >= 40.0
    
    logger.info(f"\nTest {'PASSED' if passed else 'FAILED'}")
    
    return {
        'test': 'minimum_compression_ratio',
        'uncompressed_size': uncompressed_size,
        'compressed_size': compressed_size,
        'compression_ratio': compression_ratio,
        'minimum_required': 40.0,
        'passed': passed
    }


def test_visual_quality_after_compression():
    """
    Test that compressed PDFs maintain acceptable visual quality.
    
    Uses PSNR and SSIM metrics to verify quality.
    
    Requirements: 4.5
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 3: Visual Quality After Compression")
    logger.info("="*70)
    
    # Setup
    test_dir = Path("backend/tmp/test_export")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    # Create test image
    logger.info("\nCreating test image...")
    original_img = TestImageGenerator.create_test_page_image()
    original_path = test_dir / "quality_test_original.png"
    original_img.save(original_path, 'PNG')
    
    # Initialize PDF processor
    processor = PDFProcessor()
    
    # Compile to PDF with compression
    output_dir = test_dir / "output_quality_test"
    pdf_compressed = processor.compile_images_to_pdf(
        image_paths=[str(original_path)],
        output_path=str(output_dir),
        original_filename="quality_test",
        compress=True
    )
    
    logger.info(f"Compressed PDF created: {pdf_compressed}")
    
    # Extract the compressed image from PDF for comparison
    import fitz  # PyMuPDF
    doc = fitz.open(pdf_compressed)
    page = doc[0]
    pix = page.get_pixmap(dpi=300)
    
    # Save extracted image
    extracted_path = test_dir / "quality_test_extracted.png"
    pix.save(extracted_path)
    doc.close()
    
    # Load images for comparison
    original_img_compare = Image.open(original_path)
    compressed_img = Image.open(extracted_path)
    
    logger.info(f"\nOriginal image size: {original_img_compare.size}")
    logger.info(f"Compressed image size: {compressed_img.size}")
    
    # Calculate quality metrics
    logger.info("\nCalculating quality metrics...")
    
    psnr = VisualQualityChecker.calculate_psnr(original_img_compare, compressed_img)
    ssim = VisualQualityChecker.calculate_ssim_simple(original_img_compare, compressed_img)
    
    logger.info(f"\n{'='*70}")
    logger.info(f"QUALITY METRICS:")
    logger.info(f"PSNR: {psnr:.2f} dB")
    logger.info(f"SSIM: {ssim:.4f}")
    logger.info(f"\nQuality Assessment:")
    logger.info(f"  PSNR > 30 dB: {'✓' if psnr > 30 else '✗'} (Good quality threshold)")
    logger.info(f"  SSIM > 0.90: {'✓' if ssim > 0.90 else '✗'} (High similarity threshold)")
    logger.info(f"{'='*70}")
    
    # Quality thresholds:
    # PSNR > 30 dB indicates good quality
    # SSIM > 0.90 indicates high structural similarity
    passed = psnr > 30.0 and ssim > 0.90
    
    logger.info(f"\nTest {'PASSED' if passed else 'FAILED'}")
    
    return {
        'test': 'visual_quality',
        'psnr': psnr,
        'ssim': ssim,
        'psnr_threshold': 30.0,
        'ssim_threshold': 0.90,
        'passed': passed
    }


def test_export_request_model():
    """
    Test that ExportRequest model properly handles compress parameter.
    
    Requirements: 4.2, 4.3
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 4: ExportRequest Model")
    logger.info("="*70)
    
    # Create test image data
    test_img = TestImageGenerator.create_test_page_image(width=100, height=100)
    img_base64 = TestImageGenerator.image_to_base64(test_img)
    
    # Test 1: Default compress=True
    logger.info("\n--- Test 1: Default compress parameter ---")
    request1 = ExportRequest(
        document_id="test-doc-1",
        pages=[
            ExportPageData(page_number=1, image_data=img_base64)
        ]
    )
    
    logger.info(f"Default compress value: {request1.compress}")
    assert request1.compress == True, "Default compress should be True"
    logger.info("✓ Default compress=True works correctly")
    
    # Test 2: Explicit compress=False
    logger.info("\n--- Test 2: Explicit compress=False ---")
    request2 = ExportRequest(
        document_id="test-doc-2",
        pages=[
            ExportPageData(page_number=1, image_data=img_base64)
        ],
        compress=False
    )
    
    logger.info(f"Explicit compress value: {request2.compress}")
    assert request2.compress == False, "Explicit compress=False should work"
    logger.info("✓ Explicit compress=False works correctly")
    
    # Test 3: Explicit compress=True
    logger.info("\n--- Test 3: Explicit compress=True ---")
    request3 = ExportRequest(
        document_id="test-doc-3",
        pages=[
            ExportPageData(page_number=1, image_data=img_base64)
        ],
        compress=True
    )
    
    logger.info(f"Explicit compress value: {request3.compress}")
    assert request3.compress == True, "Explicit compress=True should work"
    logger.info("✓ Explicit compress=True works correctly")
    
    logger.info(f"\n{'='*70}")
    logger.info("All ExportRequest model tests passed")
    logger.info(f"{'='*70}")
    
    return {
        'test': 'export_request_model',
        'passed': True
    }


def test_file_size_information():
    """
    Test that export provides file size information.
    
    Requirements: 4.6
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 5: File Size Information")
    logger.info("="*70)
    
    # Setup
    test_dir = Path("backend/tmp/test_export")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    # Create test image
    test_img = TestImageGenerator.create_test_page_image()
    img_path = test_dir / "filesize_test.png"
    test_img.save(img_path, 'PNG')
    
    # Initialize PDF processor
    processor = PDFProcessor()
    
    # Compile with compression
    output_dir = test_dir / "output_filesize"
    pdf_path = processor.compile_images_to_pdf(
        image_paths=[str(img_path)],
        output_path=str(output_dir),
        original_filename="filesize_test",
        compress=True
    )
    
    # Get file size
    file_size = Path(pdf_path).stat().st_size
    file_size_mb = file_size / (1024 * 1024)
    
    logger.info(f"\n{'='*70}")
    logger.info(f"FILE SIZE INFORMATION:")
    logger.info(f"PDF path: {pdf_path}")
    logger.info(f"File size: {file_size:,} bytes")
    logger.info(f"File size: {file_size_mb:.2f} MB")
    logger.info(f"{'='*70}")
    
    # Verify file size is available and reasonable
    passed = file_size > 0 and file_size < 50 * 1024 * 1024  # Between 0 and 50MB
    
    logger.info(f"\nTest {'PASSED' if passed else 'FAILED'}")
    
    return {
        'test': 'file_size_information',
        'file_size_bytes': file_size,
        'file_size_mb': file_size_mb,
        'passed': passed
    }


def main():
    """Main test runner."""
    logger.info("\n" + "="*80)
    logger.info("EXPORT FEATURE TEST SUITE")
    logger.info("="*80)
    
    all_results = {
        'test_suite': 'export_feature',
        'tests': {}
    }
    
    try:
        # Test 1: Compression parameter
        all_results['tests']['compression_parameter'] = test_export_api_compression_parameter()
        
        # Test 2: Minimum compression ratio (40%)
        all_results['tests']['minimum_compression'] = test_minimum_compression_ratio()
        
        # Test 3: Visual quality after compression
        all_results['tests']['visual_quality'] = test_visual_quality_after_compression()
        
        # Test 4: ExportRequest model
        all_results['tests']['export_request_model'] = test_export_request_model()
        
        # Test 5: File size information
        all_results['tests']['file_size_info'] = test_file_size_information()
        
        # Overall pass/fail
        all_results['all_passed'] = all(
            test.get('passed', True)
            for test in all_results['tests'].values()
        )
        
    except Exception as e:
        logger.error(f"Test suite failed with error: {e}", exc_info=True)
        all_results['error'] = str(e)
        all_results['all_passed'] = False
    
    logger.info("\n" + "="*80)
    logger.info("TEST SUITE COMPLETE")
    logger.info(f"Overall result: {'PASSED' if all_results['all_passed'] else 'FAILED'}")
    logger.info("="*80 + "\n")
    
    return 0 if all_results['all_passed'] else 1


if __name__ == "__main__":
    sys.exit(main())
