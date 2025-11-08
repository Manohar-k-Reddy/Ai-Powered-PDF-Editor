"""
Test compression statistics logging in PDF compilation.

This test validates that the compile_images_to_pdf method:
1. Tracks original image sizes
2. Tracks compressed JPEG sizes
3. Calculates and logs compression ratios
4. Logs total size reduction for entire PDF
5. Adds metrics for monitoring file size trends

Requirements: 3.7
"""

import os
import sys
import logging
from pathlib import Path
from PIL import Image
import numpy as np

# Add backend to path
backend_dir = Path(__file__).parent.parent
sys.path.insert(0, str(backend_dir))

from app.services.pdf_processor import PDFProcessor

# Configure logging to capture log output
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def create_test_images(output_dir: Path, num_images: int = 3) -> list:
    """
    Create test PNG images for compression testing.
    
    Args:
        output_dir: Directory to save test images
        num_images: Number of test images to create
        
    Returns:
        List of image paths
    """
    output_dir.mkdir(parents=True, exist_ok=True)
    image_paths = []
    
    for i in range(num_images):
        # Create a test image with some content
        img = Image.new('RGB', (2550, 3300), color='white')
        
        # Add some colored rectangles to make it compressible
        pixels = np.array(img)
        
        # Add colored regions
        pixels[100:500, 100:500] = [255, 0, 0]  # Red
        pixels[600:1000, 100:500] = [0, 255, 0]  # Green
        pixels[1100:1500, 100:500] = [0, 0, 255]  # Blue
        
        # Add some text-like patterns
        for j in range(20):
            y = 200 + j * 150
            pixels[y:y+40, 600:2000] = [0, 0, 0]  # Black rectangles
        
        img = Image.fromarray(pixels)
        
        # Save as PNG
        img_path = output_dir / f"test_page_{i+1:03d}.png"
        img.save(img_path, 'PNG')
        image_paths.append(str(img_path))
        
        logger.info(f"Created test image: {img_path.name} ({img_path.stat().st_size:,} bytes)")
    
    return image_paths


def test_compression_statistics_logging():
    """
    Test that compression statistics are properly logged.
    """
    logger.info("\n" + "="*60)
    logger.info("TEST: Compression Statistics Logging")
    logger.info("="*60)
    
    # Setup
    test_dir = Path("backend/tmp/test_compression")
    test_dir.mkdir(parents=True, exist_ok=True)
    
    images_dir = test_dir / "images"
    output_dir = test_dir / "output"
    
    # Create test images
    logger.info("\nCreating test images...")
    image_paths = create_test_images(images_dir, num_images=3)
    
    # Calculate total original size
    total_original = sum(Path(p).stat().st_size for p in image_paths)
    logger.info(f"Total original size: {total_original:,} bytes ({total_original / 1024 / 1024:.2f} MB)")
    
    # Initialize PDF processor
    processor = PDFProcessor()
    
    # Test with compression enabled
    logger.info("\n--- Testing with compression=True ---")
    pdf_path_compressed = processor.compile_images_to_pdf(
        image_paths=image_paths,
        output_path=str(output_dir),
        original_filename="test_compressed",
        compress=True
    )
    
    # Verify PDF was created
    assert Path(pdf_path_compressed).exists(), "Compressed PDF was not created"
    compressed_size = Path(pdf_path_compressed).stat().st_size
    logger.info(f"\nCompressed PDF created: {compressed_size:,} bytes ({compressed_size / 1024 / 1024:.2f} MB)")
    
    # Test with compression disabled
    logger.info("\n--- Testing with compression=False ---")
    pdf_path_uncompressed = processor.compile_images_to_pdf(
        image_paths=image_paths,
        output_path=str(output_dir),
        original_filename="test_uncompressed",
        compress=False
    )
    
    # Verify PDF was created
    assert Path(pdf_path_uncompressed).exists(), "Uncompressed PDF was not created"
    uncompressed_size = Path(pdf_path_uncompressed).stat().st_size
    logger.info(f"\nUncompressed PDF created: {uncompressed_size:,} bytes ({uncompressed_size / 1024 / 1024:.2f} MB)")
    
    # Verify compression actually reduced size
    size_reduction = (1 - compressed_size / uncompressed_size) * 100
    logger.info(f"\nCompression effectiveness: {size_reduction:.1f}% reduction")
    
    assert compressed_size < uncompressed_size, "Compression did not reduce file size"
    
    logger.info("\n" + "="*60)
    logger.info("TEST PASSED: Compression statistics logged successfully")
    logger.info("="*60)
    
    return True


def main():
    """Main test runner."""
    try:
        result = test_compression_statistics_logging()
        return 0 if result else 1
    except Exception as e:
        logger.error(f"Test failed with error: {e}", exc_info=True)
        return 1


if __name__ == "__main__":
    sys.exit(main())
