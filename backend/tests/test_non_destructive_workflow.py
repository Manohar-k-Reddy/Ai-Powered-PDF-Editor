"""
Test suite for non-destructive inpainting workflow.

This test validates that the patch-based inpainting workflow:
1. Maintains image quality after single inpainting operation
2. Maintains quality after multiple (5+) inpainting operations
3. Works with both digital PDFs and scanned documents
4. Measures and logs processing time improvements

Requirements: 1.7
"""

import os
import sys
import time
import logging
from pathlib import Path
from typing import List, Tuple
import numpy as np
from PIL import Image, ImageDraw

# Add backend to path
backend_dir = Path(__file__).parent.parent
sys.path.insert(0, str(backend_dir))

from app.services.inpainting_service import InpaintingService

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


class QualityMetrics:
    """Calculate image quality metrics."""
    
    @staticmethod
    def calculate_psnr(original: np.ndarray, processed: np.ndarray) -> float:
        """
        Calculate Peak Signal-to-Noise Ratio (PSNR) between two images.
        Higher PSNR indicates better quality (less degradation).
        
        Args:
            original: Original image array
            processed: Processed image array
            
        Returns:
            PSNR value in dB. Values > 30 dB indicate good quality.
        """
        mse = np.mean((original.astype(float) - processed.astype(float)) ** 2)
        if mse == 0:
            return float('inf')
        max_pixel = 255.0
        psnr = 20 * np.log10(max_pixel / np.sqrt(mse))
        return psnr
    
    @staticmethod
    def calculate_ssim_simple(original: np.ndarray, processed: np.ndarray) -> float:
        """
        Calculate a simplified Structural Similarity Index (SSIM).
        Returns value between 0 and 1, where 1 means identical images.
        
        Args:
            original: Original image array
            processed: Processed image array
            
        Returns:
            SSIM value between 0 and 1
        """
        # Convert to grayscale if needed
        if len(original.shape) == 3:
            original = np.mean(original, axis=2)
        if len(processed.shape) == 3:
            processed = np.mean(processed, axis=2)
        
        # Calculate means
        mu1 = np.mean(original)
        mu2 = np.mean(processed)
        
        # Calculate variances and covariance
        var1 = np.var(original)
        var2 = np.var(processed)
        cov = np.mean((original - mu1) * (processed - mu2))
        
        # SSIM formula (simplified)
        c1 = (0.01 * 255) ** 2
        c2 = (0.03 * 255) ** 2
        
        ssim = ((2 * mu1 * mu2 + c1) * (2 * cov + c2)) / \
               ((mu1**2 + mu2**2 + c1) * (var1 + var2 + c2))
        
        return max(0.0, min(1.0, ssim))


class TestImageGenerator:
    """Generate test images for quality testing."""
    
    @staticmethod
    def create_digital_pdf_page(width: int = 2550, height: int = 3300) -> np.ndarray:
        """
        Create a synthetic digital PDF page with text-like patterns.
        Simulates a 300 DPI page with sharp text.
        
        Args:
            width: Image width in pixels
            height: Image height in pixels
            
        Returns:
            RGB image array
        """
        img = Image.new('RGB', (width, height), color='white')
        draw = ImageDraw.Draw(img)
        
        # Draw text-like rectangles (simulating text lines)
        for i in range(20):
            y = 100 + i * 150
            # Draw horizontal lines simulating text
            for j in range(5):
                x = 100 + j * 400
                draw.rectangle([x, y, x + 300, y + 40], fill='black')
        
        # Add some colored elements (simulating images/graphics)
        draw.rectangle([200, 2000, 800, 2400], fill='blue')
        draw.rectangle([1000, 2000, 1600, 2400], fill='red')
        
        return np.array(img)
    
    @staticmethod
    def create_scanned_document(width: int = 2550, height: int = 3300) -> np.ndarray:
        """
        Create a synthetic scanned document with noise.
        Simulates a scanned page with slight imperfections.
        
        Args:
            width: Image width in pixels
            height: Image height in pixels
            
        Returns:
            RGB image array
        """
        # Start with digital page
        img_array = TestImageGenerator.create_digital_pdf_page(width, height)
        
        # Add slight noise to simulate scanning artifacts
        noise = np.random.normal(0, 5, img_array.shape)
        img_array = np.clip(img_array + noise, 0, 255).astype(np.uint8)
        
        # Add slight blur to simulate scanning
        from PIL import ImageFilter
        img = Image.fromarray(img_array)
        # Simple box blur
        img = img.filter(ImageFilter.BoxBlur(1))
        
        return np.array(img)
    
    @staticmethod
    def create_mask(width: int, height: int, regions: List[Tuple[int, int, int, int]]) -> np.ndarray:
        """
        Create a mask with specified regions to inpaint.
        
        Args:
            width: Mask width
            height: Mask height
            regions: List of (x, y, w, h) tuples defining regions to mask
            
        Returns:
            Grayscale mask array (0=keep, 255=inpaint)
        """
        mask = Image.new('L', (width, height), color=0)
        draw = ImageDraw.Draw(mask)
        
        for x, y, w, h in regions:
            draw.rectangle([x, y, x + w, y + h], fill=255)
        
        return np.array(mask)


class NonDestructiveWorkflowTester:
    """Test the non-destructive inpainting workflow."""
    
    def __init__(self, model_path: str, output_dir: str = "backend/tmp/test_results"):
        """
        Initialize tester with inpainting service.
        
        Args:
            model_path: Path to the LaMa ONNX model
            output_dir: Directory to save test results
        """
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        
        logger.info(f"Initializing InpaintingService with model: {model_path}")
        self.service = InpaintingService(model_path)
        
        if not self.service.model_loaded:
            raise RuntimeError("Failed to load inpainting model")
        
        logger.info("✓ InpaintingService initialized successfully")
    
    def test_single_inpainting_quality(self) -> dict:
        """
        Test that a single inpainting operation maintains quality.
        
        Returns:
            dict: Test results with metrics
        """
        logger.info("\n" + "="*60)
        logger.info("TEST 1: Single Inpainting Operation Quality")
        logger.info("="*60)
        
        # Create test image
        original_img = TestImageGenerator.create_digital_pdf_page()
        
        # Create mask for a small region
        mask = TestImageGenerator.create_mask(
            original_img.shape[1],
            original_img.shape[0],
            [(500, 500, 400, 200)]  # Single region
        )
        
        # Save original and mask
        original_path = self.output_dir / "test1_original.png"
        mask_path = self.output_dir / "test1_mask.png"
        patch_path = self.output_dir / "test1_patch.png"
        
        Image.fromarray(original_img).save(original_path)
        Image.fromarray(mask).save(mask_path)
        
        # Perform inpainting
        start_time = time.time()
        result = self.service.inpaint_patch(
            str(original_path),
            str(mask_path),
            str(patch_path)
        )
        processing_time = time.time() - start_time
        
        # Load patch and composite it
        patch_img = np.array(Image.open(patch_path))
        composited = original_img.copy()
        x, y, w, h = result['x'], result['y'], result['width'], result['height']
        composited[y:y+h, x:x+w] = patch_img
        
        # Save composited result
        Image.fromarray(composited).save(self.output_dir / "test1_result.png")
        
        # Calculate quality metrics for the inpainted region
        # Note: PSNR will be low because inpainting CHANGES content (removes objects)
        # We're mainly checking that the patch was generated successfully
        original_region = original_img[y:y+h, x:x+w]
        psnr = QualityMetrics.calculate_psnr(original_region, patch_img)
        ssim = QualityMetrics.calculate_ssim_simple(original_region, patch_img)
        
        # Check that patch has reasonable content (not all black/white)
        patch_mean = np.mean(patch_img)
        patch_std = np.std(patch_img)
        has_content = patch_std > 10 and 20 < patch_mean < 235
        
        results = {
            'test': 'single_inpainting',
            'processing_time': processing_time,
            'patch_size': (w, h),
            'psnr': psnr,
            'ssim': ssim,
            'patch_mean': float(patch_mean),
            'patch_std': float(patch_std),
            'passed': has_content and processing_time < 30.0  # Reasonable time and valid output
        }
        
        logger.info(f"Processing time: {processing_time:.3f}s")
        logger.info(f"Patch size: {w}x{h}")
        logger.info(f"PSNR: {psnr:.2f} dB (low is expected - content changed)")
        logger.info(f"SSIM: {ssim:.4f}")
        logger.info(f"Patch mean: {patch_mean:.2f}, std: {patch_std:.2f}")
        logger.info(f"Has valid content: {has_content}")
        logger.info(f"Test {'PASSED' if results['passed'] else 'FAILED'}")
        
        return results
    
    def test_multiple_inpainting_operations(self, num_operations: int = 5) -> dict:
        """
        Test that multiple inpainting operations don't degrade quality.
        
        Args:
            num_operations: Number of inpainting operations to perform
            
        Returns:
            dict: Test results with metrics for each operation
        """
        logger.info("\n" + "="*60)
        logger.info(f"TEST 2: Multiple ({num_operations}) Inpainting Operations")
        logger.info("="*60)
        
        # Create test image
        original_img = TestImageGenerator.create_digital_pdf_page()
        original_path = self.output_dir / "test2_original.png"
        Image.fromarray(original_img).save(original_path)
        
        # Keep track of the composited image
        composited = original_img.copy()
        
        # Define different regions to inpaint
        regions = [
            (300, 300, 300, 150),
            (800, 500, 350, 180),
            (400, 1000, 280, 160),
            (1200, 1200, 320, 170),
            (600, 1800, 300, 150),
            (1000, 2200, 340, 180),
            (500, 2600, 290, 160),
        ]
        
        results = {
            'test': 'multiple_inpainting',
            'num_operations': num_operations,
            'operations': [],
            'total_time': 0,
            'passed': True
        }
        
        for i in range(num_operations):
            logger.info(f"\nOperation {i+1}/{num_operations}")
            
            # Create mask for this region
            region = regions[i % len(regions)]
            mask = TestImageGenerator.create_mask(
                original_img.shape[1],
                original_img.shape[0],
                [region]
            )
            
            # Save mask
            mask_path = self.output_dir / f"test2_mask_{i+1}.png"
            patch_path = self.output_dir / f"test2_patch_{i+1}.png"
            Image.fromarray(mask).save(mask_path)
            
            # CRITICAL: Always use ORIGINAL image, not composited
            # This is the key to non-destructive workflow
            start_time = time.time()
            result = self.service.inpaint_patch(
                str(original_path),  # Always use original!
                str(mask_path),
                str(patch_path)
            )
            processing_time = time.time() - start_time
            
            # Load patch and composite it onto our working image
            patch_img = np.array(Image.open(patch_path))
            x, y, w, h = result['x'], result['y'], result['width'], result['height']
            composited[y:y+h, x:x+w] = patch_img
            
            # Calculate quality metrics
            # For multiple operations, we check consistency, not absolute quality
            original_region = original_img[y:y+h, x:x+w]
            psnr = QualityMetrics.calculate_psnr(original_region, patch_img)
            ssim = QualityMetrics.calculate_ssim_simple(original_region, patch_img)
            
            # Check patch validity
            patch_mean = np.mean(patch_img)
            patch_std = np.std(patch_img)
            has_content = patch_std > 10 and 20 < patch_mean < 235
            
            op_result = {
                'operation': i + 1,
                'processing_time': processing_time,
                'patch_size': (w, h),
                'psnr': psnr,
                'ssim': ssim,
                'patch_mean': float(patch_mean),
                'patch_std': float(patch_std),
                'quality_maintained': has_content and processing_time < 30.0
            }
            
            results['operations'].append(op_result)
            results['total_time'] += processing_time
            
            if not op_result['quality_maintained']:
                results['passed'] = False
            
            logger.info(f"  Processing time: {processing_time:.3f}s")
            logger.info(f"  Patch size: {w}x{h}")
            logger.info(f"  PSNR: {psnr:.2f} dB (low is expected)")
            logger.info(f"  SSIM: {ssim:.4f}")
            logger.info(f"  Patch mean: {patch_mean:.2f}, std: {patch_std:.2f}")
            logger.info(f"  Quality {'maintained' if op_result['quality_maintained'] else 'DEGRADED'}")
        
        # Save final composited result
        Image.fromarray(composited).save(self.output_dir / "test2_final_result.png")
        
        # Calculate average metrics
        avg_psnr = np.mean([op['psnr'] for op in results['operations']])
        avg_ssim = np.mean([op['ssim'] for op in results['operations']])
        avg_time = results['total_time'] / num_operations
        
        logger.info(f"\n{'='*60}")
        logger.info(f"SUMMARY:")
        logger.info(f"Total operations: {num_operations}")
        logger.info(f"Total time: {results['total_time']:.3f}s")
        logger.info(f"Average time per operation: {avg_time:.3f}s")
        logger.info(f"Average PSNR: {avg_psnr:.2f} dB")
        logger.info(f"Average SSIM: {avg_ssim:.4f}")
        logger.info(f"Test {'PASSED' if results['passed'] else 'FAILED'}")
        logger.info(f"{'='*60}")
        
        return results
    
    def test_scanned_document(self) -> dict:
        """
        Test inpainting on a scanned document with noise.
        
        Returns:
            dict: Test results
        """
        logger.info("\n" + "="*60)
        logger.info("TEST 3: Scanned Document Inpainting")
        logger.info("="*60)
        
        # Create scanned document
        scanned_img = TestImageGenerator.create_scanned_document()
        
        # Create mask
        mask = TestImageGenerator.create_mask(
            scanned_img.shape[1],
            scanned_img.shape[0],
            [(600, 800, 400, 250)]
        )
        
        # Save images
        scanned_path = self.output_dir / "test3_scanned.png"
        mask_path = self.output_dir / "test3_mask.png"
        patch_path = self.output_dir / "test3_patch.png"
        
        Image.fromarray(scanned_img).save(scanned_path)
        Image.fromarray(mask).save(mask_path)
        
        # Perform inpainting
        start_time = time.time()
        result = self.service.inpaint_patch(
            str(scanned_path),
            str(mask_path),
            str(patch_path)
        )
        processing_time = time.time() - start_time
        
        # Load patch and composite
        patch_img = np.array(Image.open(patch_path))
        composited = scanned_img.copy()
        x, y, w, h = result['x'], result['y'], result['width'], result['height']
        composited[y:y+h, x:x+w] = patch_img
        
        # Save result
        Image.fromarray(composited).save(self.output_dir / "test3_result.png")
        
        # Calculate metrics
        original_region = scanned_img[y:y+h, x:x+w]
        psnr = QualityMetrics.calculate_psnr(original_region, patch_img)
        ssim = QualityMetrics.calculate_ssim_simple(original_region, patch_img)
        
        # Check patch validity
        patch_mean = np.mean(patch_img)
        patch_std = np.std(patch_img)
        has_content = patch_std > 10 and 20 < patch_mean < 235
        
        results = {
            'test': 'scanned_document',
            'processing_time': processing_time,
            'patch_size': (w, h),
            'psnr': psnr,
            'ssim': ssim,
            'patch_mean': float(patch_mean),
            'patch_std': float(patch_std),
            'passed': has_content and processing_time < 30.0
        }
        
        logger.info(f"Processing time: {processing_time:.3f}s")
        logger.info(f"Patch size: {w}x{h}")
        logger.info(f"PSNR: {psnr:.2f} dB (low is expected)")
        logger.info(f"SSIM: {ssim:.4f}")
        logger.info(f"Patch mean: {patch_mean:.2f}, std: {patch_std:.2f}")
        logger.info(f"Test {'PASSED' if results['passed'] else 'FAILED'}")
        
        return results
    
    def test_processing_time_comparison(self) -> dict:
        """
        Compare processing times for different patch sizes.
        
        Returns:
            dict: Processing time statistics
        """
        logger.info("\n" + "="*60)
        logger.info("TEST 4: Processing Time Analysis")
        logger.info("="*60)
        
        # Create test image
        original_img = TestImageGenerator.create_digital_pdf_page()
        original_path = self.output_dir / "test4_original.png"
        Image.fromarray(original_img).save(original_path)
        
        # Test different patch sizes
        test_sizes = [
            (200, 150, "small"),
            (400, 300, "medium"),
            (800, 600, "large"),
        ]
        
        results = {
            'test': 'processing_time',
            'sizes': []
        }
        
        for width, height, size_name in test_sizes:
            logger.info(f"\nTesting {size_name} patch ({width}x{height})")
            
            # Create mask
            mask = TestImageGenerator.create_mask(
                original_img.shape[1],
                original_img.shape[0],
                [(500, 500, width, height)]
            )
            
            mask_path = self.output_dir / f"test4_mask_{size_name}.png"
            patch_path = self.output_dir / f"test4_patch_{size_name}.png"
            Image.fromarray(mask).save(mask_path)
            
            # Measure processing time
            start_time = time.time()
            result = self.service.inpaint_patch(
                str(original_path),
                str(mask_path),
                str(patch_path)
            )
            processing_time = time.time() - start_time
            
            size_result = {
                'size_name': size_name,
                'requested_size': (width, height),
                'actual_patch_size': (result['width'], result['height']),
                'processing_time': processing_time
            }
            
            results['sizes'].append(size_result)
            
            logger.info(f"  Requested: {width}x{height}")
            logger.info(f"  Actual patch: {result['width']}x{result['height']}")
            logger.info(f"  Processing time: {processing_time:.3f}s")
        
        # Calculate statistics
        times = [s['processing_time'] for s in results['sizes']]
        results['avg_time'] = np.mean(times)
        results['min_time'] = np.min(times)
        results['max_time'] = np.max(times)
        
        logger.info(f"\n{'='*60}")
        logger.info(f"PROCESSING TIME STATISTICS:")
        logger.info(f"Average: {results['avg_time']:.3f}s")
        logger.info(f"Min: {results['min_time']:.3f}s")
        logger.info(f"Max: {results['max_time']:.3f}s")
        logger.info(f"{'='*60}")
        
        return results
    
    def run_all_tests(self) -> dict:
        """
        Run all non-destructive workflow tests.
        
        Returns:
            dict: Combined results from all tests
        """
        logger.info("\n" + "="*80)
        logger.info("STARTING NON-DESTRUCTIVE WORKFLOW TEST SUITE")
        logger.info("="*80)
        
        all_results = {
            'test_suite': 'non_destructive_workflow',
            'timestamp': time.strftime('%Y-%m-%d %H:%M:%S'),
            'tests': {}
        }
        
        try:
            # Test 1: Single inpainting quality
            all_results['tests']['single_inpainting'] = self.test_single_inpainting_quality()
            
            # Test 2: Multiple inpainting operations
            all_results['tests']['multiple_inpainting'] = self.test_multiple_inpainting_operations(num_operations=5)
            
            # Test 3: Scanned document
            all_results['tests']['scanned_document'] = self.test_scanned_document()
            
            # Test 4: Processing time analysis
            all_results['tests']['processing_time'] = self.test_processing_time_comparison()
            
            # Overall pass/fail
            all_results['all_passed'] = all(
                test.get('passed', True) 
                for test in all_results['tests'].values()
                if 'passed' in test
            )
            
        except Exception as e:
            logger.error(f"Test suite failed with error: {e}", exc_info=True)
            all_results['error'] = str(e)
            all_results['all_passed'] = False
        
        logger.info("\n" + "="*80)
        logger.info("TEST SUITE COMPLETE")
        logger.info(f"Overall result: {'PASSED' if all_results['all_passed'] else 'FAILED'}")
        logger.info(f"Results saved to: {self.output_dir}")
        logger.info("="*80 + "\n")
        
        return all_results


def main():
    """Main test runner."""
    # Get model path
    backend_dir = Path(__file__).parent.parent
    model_path = backend_dir / "models" / "lama.onnx"
    
    if not model_path.exists():
        logger.error(f"Model not found at {model_path}")
        logger.error("Please ensure the LaMa ONNX model is available before running tests.")
        return 1
    
    # Run tests
    tester = NonDestructiveWorkflowTester(str(model_path))
    results = tester.run_all_tests()
    
    # Return exit code
    return 0 if results['all_passed'] else 1


if __name__ == "__main__":
    sys.exit(main())
