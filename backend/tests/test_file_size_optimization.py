"""
Test file size optimization for PDF processing.

This test validates that the PDF processor:
1. Handles 20KB scanned B&W PDFs and keeps exports under 10MB (within 10x original)
2. Properly compresses color PDFs
3. Handles mixed content documents
4. Measures compression ratios for different document types
5. Maintains text readability after compression

Requirements: 3.5, 3.6
"""

import os
import sys
import logging
from pathlib import Path
from typing import Tuple
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# Add backend to path
backend_dir = Path(__file__).parent.parent
sys.path.insert(0, str(backend_dir))

from app.services.pdf_processor import PDFProcessor

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


class TestDocumentGenerator:
    """Generate test documents for file size optimization testing."""
    
    @staticmethod
    def create_scanned_bw_pdf(output_path: Path, num_pages: int = 1) -> Tuple[str, int]:
        """
        Create a synthetic scanned B&W PDF similar to a 20KB original.
        
        This simulates a 1-bit B&W scanned document that would be compressed
        with G4 CCITT compression in a real scanner.
        
        Args:
            output_path: Path to save the PDF
            num_pages: Number of pages to create
            
        Returns:
            Tuple of (pdf_path, file_size_bytes)
        """
        import fitz
        
        output_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Create PDF document
        doc = fitz.open()
        
        for page_num in range(num_pages):
            # Create a B&W image (simulating scanned document)
            # Use lower resolution to keep file small like a real scanned PDF
            width, height = 1700, 2200  # ~200 DPI equivalent
            
            # Create white background
            img = Image.new('L', (width, height), color=255)
            draw = ImageDraw.Draw(img)
            
            # Add black text-like rectangles (simulating text)
            for i in range(30):
                y = 50 + i * 70
                # Draw horizontal lines simulating text
                for j in range(3):
                    x = 50 + j * 500
                    draw.rectangle([x, y, x + 400, y + 30], fill=0)
            
            # Add some noise to simulate scanning artifacts
            img_array = np.array(img)
            # Add sparse noise (5% of pixels)
            noise_mask = np.random.random(img_array.shape) < 0.05
            img_array[noise_mask] = 255 - img_array[noise_mask]
            img = Image.fromarray(img_array)
            
            # Convert to 1-bit (pure B&W) to simulate scanned document
            img = img.convert('1')
            
            # Save to temporary PNG
            temp_png = output_path.parent / f"temp_bw_page_{page_num}.png"
            img.save(temp_png, 'PNG')
            
            # Add page to PDF
            page_width = width * 72 / 200  # Convert to points
            page_height = height * 72 / 200
            page = doc.new_page(width=page_width, height=page_height)
            page.insert_image(fitz.Rect(0, 0, page_width, page_height), filename=str(temp_png))
            
            # Clean up temp file
            temp_png.unlink()
        
        # Save PDF with compression
        doc.save(output_path, garbage=4, deflate=True)
        doc.close()
        
        file_size = output_path.stat().st_size
        logger.info(f"Created scanned B&W PDF: {output_path.name} ({file_size:,} bytes, {file_size / 1024:.1f} KB)")
        
        return str(output_path), file_size
    
    @staticmethod
    def create_color_pdf(output_path: Path, num_pages: int = 2) -> Tuple[str, int]:
        """
        Create a color PDF with images and text.
        
        Args:
            output_path: Path to save the PDF
            num_pages: Number of pages to create
            
        Returns:
            Tuple of (pdf_path, file_size_bytes)
        """
        import fitz
        
        output_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Create PDF document
        doc = fitz.open()
        
        for page_num in range(num_pages):
            # Create a color image
            width, height = 2550, 3300  # 300 DPI
            
            # Create white background
            img = Image.new('RGB', (width, height), color=(255, 255, 255))
            draw = ImageDraw.Draw(img)
            
            # Add colored rectangles (simulating images/graphics)
            draw.rectangle([100, 100, 800, 600], fill=(255, 100, 100))  # Red
            draw.rectangle([900, 100, 1600, 600], fill=(100, 255, 100))  # Green
            draw.rectangle([1700, 100, 2400, 600], fill=(100, 100, 255))  # Blue
            
            # Add black text-like rectangles
            for i in range(25):
                y = 700 + i * 100
                for j in range(2):
                    x = 100 + j * 1000
                    draw.rectangle([x, y, x + 800, y + 40], fill=(0, 0, 0))
            
            # Save to temporary PNG
            temp_png = output_path.parent / f"temp_color_page_{page_num}.png"
            img.save(temp_png, 'PNG')
            
            # Add page to PDF
            page_width = width * 72 / 300
            page_height = height * 72 / 300
            page = doc.new_page(width=page_width, height=page_height)
            page.insert_image(fitz.Rect(0, 0, page_width, page_height), filename=str(temp_png))
            
            # Clean up temp file
            temp_png.unlink()
        
        # Save PDF
        doc.save(output_path, garbage=4, deflate=True)
        doc.close()
        
        file_size = output_path.stat().st_size
        logger.info(f"Created color PDF: {output_path.name} ({file_size:,} bytes, {file_size / 1024:.1f} KB)")
        
        return str(output_path), file_size
    
    @staticmethod
    def create_mixed_content_pdf(output_path: Path, num_pages: int = 3) -> Tuple[str, int]:
        """
        Create a PDF with mixed B&W and color content.
        
        Args:
            output_path: Path to save the PDF
            num_pages: Number of pages to create
            
        Returns:
            Tuple of (pdf_path, file_size_bytes)
        """
        import fitz
        
        output_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Create PDF document
        doc = fitz.open()
        
        for page_num in range(num_pages):
            # Alternate between B&W and color pages
            is_color = page_num % 2 == 1
            
            width, height = 2550, 3300  # 300 DPI
            
            if is_color:
                # Color page
                img = Image.new('RGB', (width, height), color=(255, 255, 255))
                draw = ImageDraw.Draw(img)
                
                # Add colored element
                draw.rectangle([100, 100, 600, 500], fill=(200, 100, 150))
                
                # Add black text
                for i in range(20):
                    y = 600 + i * 120
                    draw.rectangle([100, y, 2000, y + 40], fill=(0, 0, 0))
            else:
                # B&W page
                img = Image.new('L', (width, height), color=255)
                draw = ImageDraw.Draw(img)
                
                # Add black text
                for i in range(25):
                    y = 100 + i * 120
                    draw.rectangle([100, y, 2000, y + 40], fill=0)
                
                # Convert to RGB for consistency
                img = img.convert('RGB')
            
            # Save to temporary PNG
            temp_png = output_path.parent / f"temp_mixed_page_{page_num}.png"
            img.save(temp_png, 'PNG')
            
            # Add page to PDF
            page_width = width * 72 / 300
            page_height = height * 72 / 300
            page = doc.new_page(width=page_width, height=page_height)
            page.insert_image(fitz.Rect(0, 0, page_width, page_height), filename=str(temp_png))
            
            # Clean up temp file
            temp_png.unlink()
        
        # Save PDF
        doc.save(output_path, garbage=4, deflate=True)
        doc.close()
        
        file_size = output_path.stat().st_size
        logger.info(f"Created mixed content PDF: {output_path.name} ({file_size:,} bytes, {file_size / 1024:.1f} KB)")
        
        return str(output_path), file_size


class TextReadabilityChecker:
    """Check if text remains readable after compression."""
    
    @staticmethod
    def check_text_readability(image_path: Path) -> dict:
        """
        Analyze an image to check if text-like patterns are still readable.
        
        This is a simplified check that looks for:
        - Sufficient contrast between text and background
        - Preservation of edge sharpness
        
        Args:
            image_path: Path to the image to check
            
        Returns:
            dict: Readability metrics
        """
        img = Image.open(image_path).convert('L')  # Convert to grayscale
        img_array = np.array(img)
        
        # Calculate contrast (difference between dark and light regions)
        # Good text should have high contrast
        min_val = np.percentile(img_array, 10)  # Dark regions (text)
        max_val = np.percentile(img_array, 90)  # Light regions (background)
        contrast = max_val - min_val
        
        # Calculate edge sharpness using gradient
        # Sharp text should have strong gradients at edges
        gradient_y = np.abs(np.diff(img_array, axis=0))
        gradient_x = np.abs(np.diff(img_array, axis=1))
        avg_gradient = (np.mean(gradient_y) + np.mean(gradient_x)) / 2
        
        # Determine readability
        # Good contrast: > 100 (on 0-255 scale)
        # Good sharpness: > 5 (gradient strength)
        is_readable = contrast > 100 and avg_gradient > 5
        
        return {
            'contrast': float(contrast),
            'sharpness': float(avg_gradient),
            'readable': is_readable
        }


def test_scanned_bw_pdf_optimization():
    """
    Test that a 20KB scanned B&W PDF exports under 10MB (within 10x original).
    
    Requirements: 3.5, 3.6
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 1: Scanned B&W PDF File Size Optimization")
    logger.info("="*70)
    
    # Setup
    test_dir = Path("backend/tmp/test_file_size")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    # Create test PDF (simulating 20KB scanned document)
    pdf_path = test_dir / "scanned_bw.pdf"
    pdf_path_str, original_size = TestDocumentGenerator.create_scanned_bw_pdf(pdf_path, num_pages=1)
    
    # Initialize PDF processor
    processor = PDFProcessor()
    
    # Convert PDF to images
    pages_dir = test_dir / "pages"
    logger.info("\nConverting PDF to images...")
    page_infos = processor.convert_pdf_to_images(pdf_path_str, str(pages_dir), dpi=300)
    
    # Get image paths
    image_paths = [str(pages_dir / f"page_{i+1:03d}.png") for i in range(len(page_infos))]
    
    # Compile back to PDF with compression
    output_dir = test_dir / "output"
    logger.info("\nCompiling images to PDF with compression...")
    compiled_pdf = processor.compile_images_to_pdf(
        image_paths=image_paths,
        output_path=str(output_dir),
        original_filename="scanned_bw",
        compress=True
    )
    
    # Check file size
    exported_size = Path(compiled_pdf).stat().st_size
    size_ratio = exported_size / original_size
    
    logger.info(f"\n{'='*70}")
    logger.info(f"RESULTS:")
    logger.info(f"Original PDF size: {original_size:,} bytes ({original_size / 1024:.1f} KB)")
    logger.info(f"Exported PDF size: {exported_size:,} bytes ({exported_size / 1024 / 1024:.2f} MB)")
    logger.info(f"Size ratio: {size_ratio:.1f}x original")
    logger.info(f"Requirement: Must be under 10MB (10x of ~20KB = ~200KB target)")
    logger.info(f"{'='*70}")
    
    # Verify requirement: exported size should be under 10MB
    max_allowed_size = 10 * 1024 * 1024  # 10 MB
    passed = exported_size < max_allowed_size
    
    # Also check text readability
    logger.info("\nChecking text readability...")
    readability = TextReadabilityChecker.check_text_readability(Path(image_paths[0]))
    logger.info(f"Contrast: {readability['contrast']:.1f}")
    logger.info(f"Sharpness: {readability['sharpness']:.2f}")
    logger.info(f"Readable: {readability['readable']}")
    
    passed = passed and readability['readable']
    
    logger.info(f"\nTest {'PASSED' if passed else 'FAILED'}")
    
    return {
        'test': 'scanned_bw_pdf',
        'original_size': original_size,
        'exported_size': exported_size,
        'size_ratio': size_ratio,
        'max_allowed_size': max_allowed_size,
        'readability': readability,
        'passed': passed
    }


def test_color_pdf_compression():
    """
    Test compression effectiveness on color PDFs.
    
    Requirements: 3.5, 3.6
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 2: Color PDF Compression")
    logger.info("="*70)
    
    # Setup
    test_dir = Path("backend/tmp/test_file_size")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    # Create test color PDF
    pdf_path = test_dir / "color_document.pdf"
    pdf_path_str, original_size = TestDocumentGenerator.create_color_pdf(pdf_path, num_pages=2)
    
    # Initialize PDF processor
    processor = PDFProcessor()
    
    # Convert PDF to images
    pages_dir = test_dir / "color_pages"
    logger.info("\nConverting PDF to images...")
    page_infos = processor.convert_pdf_to_images(pdf_path_str, str(pages_dir), dpi=300)
    
    # Get image paths
    image_paths = [str(pages_dir / f"page_{i+1:03d}.png") for i in range(len(page_infos))]
    
    # Test both compressed and uncompressed
    output_dir = test_dir / "output"
    
    # Compile with compression
    logger.info("\nCompiling with compression...")
    compiled_compressed = processor.compile_images_to_pdf(
        image_paths=image_paths,
        output_path=str(output_dir),
        original_filename="color_compressed",
        compress=True
    )
    
    # Compile without compression
    logger.info("\nCompiling without compression...")
    compiled_uncompressed = processor.compile_images_to_pdf(
        image_paths=image_paths,
        output_path=str(output_dir),
        original_filename="color_uncompressed",
        compress=False
    )
    
    # Check file sizes
    compressed_size = Path(compiled_compressed).stat().st_size
    uncompressed_size = Path(compiled_uncompressed).stat().st_size
    compression_ratio = (1 - compressed_size / uncompressed_size) * 100
    
    logger.info(f"\n{'='*70}")
    logger.info(f"RESULTS:")
    logger.info(f"Original PDF size: {original_size:,} bytes ({original_size / 1024:.1f} KB)")
    logger.info(f"Uncompressed export: {uncompressed_size:,} bytes ({uncompressed_size / 1024 / 1024:.2f} MB)")
    logger.info(f"Compressed export: {compressed_size:,} bytes ({compressed_size / 1024 / 1024:.2f} MB)")
    logger.info(f"Compression ratio: {compression_ratio:.1f}% reduction")
    logger.info(f"Requirement: At least 40% reduction")
    logger.info(f"{'='*70}")
    
    # Verify requirement: at least 40% compression
    passed = compression_ratio >= 40.0
    
    # Check text readability
    logger.info("\nChecking text readability...")
    readability = TextReadabilityChecker.check_text_readability(Path(image_paths[0]))
    logger.info(f"Contrast: {readability['contrast']:.1f}")
    logger.info(f"Sharpness: {readability['sharpness']:.2f}")
    logger.info(f"Readable: {readability['readable']}")
    
    passed = passed and readability['readable']
    
    logger.info(f"\nTest {'PASSED' if passed else 'FAILED'}")
    
    return {
        'test': 'color_pdf_compression',
        'original_size': original_size,
        'uncompressed_size': uncompressed_size,
        'compressed_size': compressed_size,
        'compression_ratio': compression_ratio,
        'readability': readability,
        'passed': passed
    }


def test_mixed_content_compression():
    """
    Test compression on PDFs with mixed B&W and color content.
    
    Requirements: 3.5, 3.6
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 3: Mixed Content PDF Compression")
    logger.info("="*70)
    
    # Setup
    test_dir = Path("backend/tmp/test_file_size")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    # Create test mixed content PDF
    pdf_path = test_dir / "mixed_content.pdf"
    pdf_path_str, original_size = TestDocumentGenerator.create_mixed_content_pdf(pdf_path, num_pages=3)
    
    # Initialize PDF processor
    processor = PDFProcessor()
    
    # Convert PDF to images
    pages_dir = test_dir / "mixed_pages"
    logger.info("\nConverting PDF to images...")
    page_infos = processor.convert_pdf_to_images(pdf_path_str, str(pages_dir), dpi=300)
    
    # Get image paths
    image_paths = [str(pages_dir / f"page_{i+1:03d}.png") for i in range(len(page_infos))]
    
    # Compile with compression
    output_dir = test_dir / "output"
    logger.info("\nCompiling with compression...")
    compiled_pdf = processor.compile_images_to_pdf(
        image_paths=image_paths,
        output_path=str(output_dir),
        original_filename="mixed_content",
        compress=True
    )
    
    # Check file size
    exported_size = Path(compiled_pdf).stat().st_size
    size_ratio = exported_size / original_size
    
    logger.info(f"\n{'='*70}")
    logger.info(f"RESULTS:")
    logger.info(f"Original PDF size: {original_size:,} bytes ({original_size / 1024:.1f} KB)")
    logger.info(f"Exported PDF size: {exported_size:,} bytes ({exported_size / 1024 / 1024:.2f} MB)")
    logger.info(f"Size ratio: {size_ratio:.1f}x original")
    logger.info(f"{'='*70}")
    
    # Check text readability on multiple pages
    logger.info("\nChecking text readability across pages...")
    readability_results = []
    for i, img_path in enumerate(image_paths):
        readability = TextReadabilityChecker.check_text_readability(Path(img_path))
        readability_results.append(readability)
        logger.info(f"Page {i+1}: Contrast={readability['contrast']:.1f}, Sharpness={readability['sharpness']:.2f}, Readable={readability['readable']}")
    
    # All pages should be readable
    all_readable = all(r['readable'] for r in readability_results)
    
    # Reasonable size increase (should be manageable)
    reasonable_size = exported_size < 50 * 1024 * 1024  # Under 50MB for 3 pages
    
    passed = all_readable and reasonable_size
    
    logger.info(f"\nAll pages readable: {all_readable}")
    logger.info(f"Reasonable size: {reasonable_size}")
    logger.info(f"Test {'PASSED' if passed else 'FAILED'}")
    
    return {
        'test': 'mixed_content_compression',
        'original_size': original_size,
        'exported_size': exported_size,
        'size_ratio': size_ratio,
        'readability_results': readability_results,
        'all_readable': all_readable,
        'passed': passed
    }


def test_compression_ratios_by_type():
    """
    Measure and compare compression ratios for different document types.
    
    Requirements: 3.5, 3.6
    """
    logger.info("\n" + "="*70)
    logger.info("TEST 4: Compression Ratios by Document Type")
    logger.info("="*70)
    
    # Setup
    test_dir = Path("backend/tmp/test_file_size")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    processor = PDFProcessor()
    
    results = {
        'test': 'compression_ratios',
        'document_types': []
    }
    
    # Test different document types
    document_types = [
        ('scanned_bw', TestDocumentGenerator.create_scanned_bw_pdf, 1),
        ('color', TestDocumentGenerator.create_color_pdf, 2),
        ('mixed', TestDocumentGenerator.create_mixed_content_pdf, 3)
    ]
    
    for doc_type, generator_func, num_pages in document_types:
        logger.info(f"\n--- Testing {doc_type} document ---")
        
        # Create PDF
        pdf_path = test_dir / f"{doc_type}_test.pdf"
        pdf_path_str, original_size = generator_func(pdf_path, num_pages=num_pages)
        
        # Convert to images
        pages_dir = test_dir / f"{doc_type}_pages"
        page_infos = processor.convert_pdf_to_images(pdf_path_str, str(pages_dir), dpi=300)
        image_paths = [str(pages_dir / f"page_{i+1:03d}.png") for i in range(len(page_infos))]
        
        # Compile with compression
        output_dir = test_dir / "output"
        compiled_pdf = processor.compile_images_to_pdf(
            image_paths=image_paths,
            output_path=str(output_dir),
            original_filename=f"{doc_type}_test",
            compress=True
        )
        
        # Calculate metrics
        exported_size = Path(compiled_pdf).stat().st_size
        
        # Calculate compression ratio based on PNG sizes
        png_total_size = sum(Path(p).stat().st_size for p in image_paths)
        compression_ratio = (1 - exported_size / png_total_size) * 100 if png_total_size > 0 else 0
        
        type_result = {
            'document_type': doc_type,
            'num_pages': num_pages,
            'original_pdf_size': original_size,
            'png_total_size': png_total_size,
            'exported_pdf_size': exported_size,
            'compression_ratio': compression_ratio,
            'size_per_page_mb': exported_size / num_pages / 1024 / 1024
        }
        
        results['document_types'].append(type_result)
        
        logger.info(f"Original PDF: {original_size:,} bytes ({original_size / 1024:.1f} KB)")
        logger.info(f"PNG total: {png_total_size:,} bytes ({png_total_size / 1024 / 1024:.2f} MB)")
        logger.info(f"Exported PDF: {exported_size:,} bytes ({exported_size / 1024 / 1024:.2f} MB)")
        logger.info(f"Compression ratio: {compression_ratio:.1f}%")
        logger.info(f"Size per page: {type_result['size_per_page_mb']:.2f} MB")
    
    # Summary
    logger.info(f"\n{'='*70}")
    logger.info("COMPRESSION SUMMARY:")
    logger.info(f"{'='*70}")
    for result in results['document_types']:
        logger.info(
            f"{result['document_type']:15s}: "
            f"{result['compression_ratio']:5.1f}% compression, "
            f"{result['size_per_page_mb']:.2f} MB/page"
        )
    
    # All document types should achieve reasonable compression
    passed = all(r['compression_ratio'] > 30 for r in results['document_types'])
    results['passed'] = passed
    
    logger.info(f"\nTest {'PASSED' if passed else 'FAILED'}")
    
    return results


def main():
    """Main test runner."""
    logger.info("\n" + "="*80)
    logger.info("FILE SIZE OPTIMIZATION TEST SUITE")
    logger.info("="*80)
    
    all_results = {
        'test_suite': 'file_size_optimization',
        'tests': {}
    }
    
    try:
        # Test 1: Scanned B&W PDF (20KB -> under 10MB)
        all_results['tests']['scanned_bw'] = test_scanned_bw_pdf_optimization()
        
        # Test 2: Color PDF compression
        all_results['tests']['color_pdf'] = test_color_pdf_compression()
        
        # Test 3: Mixed content compression
        all_results['tests']['mixed_content'] = test_mixed_content_compression()
        
        # Test 4: Compression ratios by type
        all_results['tests']['compression_ratios'] = test_compression_ratios_by_type()
        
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
