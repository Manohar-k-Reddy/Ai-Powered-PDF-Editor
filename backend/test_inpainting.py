"""
Test script to verify LaMa inpainting model is working correctly
"""
import sys
import numpy as np
from PIL import Image
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from app.services.inpainting_service import InpaintingService

def create_test_image_and_mask():
    """Create a simple test image and mask"""
    # Create a 512x512 test image with a gradient
    width, height = 512, 512
    image = np.zeros((height, width, 3), dtype=np.uint8)
    
    # Create gradient
    for y in range(height):
        for x in range(width):
            image[y, x] = [x % 256, y % 256, (x + y) % 256]
    
    # Create a mask with a rectangle in the center
    mask = np.zeros((height, width), dtype=np.uint8)
    mask[200:312, 200:312] = 255  # White rectangle in center
    
    return image, mask

def test_model_loading():
    """Test if the model loads correctly"""
    print("=" * 60)
    print("Testing LaMa Model Loading")
    print("=" * 60)
    
    model_path = Path("models/lama.onnx")
    
    if not model_path.exists():
        print(f"❌ Model file not found at: {model_path}")
        print(f"   Please download the model first.")
        return False
    
    print(f"✓ Model file found: {model_path}")
    print(f"  Size: {model_path.stat().st_size / (1024*1024):.2f} MB")
    
    try:
        service = InpaintingService(str(model_path))
        print(f"✓ Model loaded successfully")
        print(f"  Model loaded: {service.model_loaded}")
        
        if service.session:
            inputs = service.session.get_inputs()
            outputs = service.session.get_outputs()
            
            print(f"\n  Model Inputs:")
            for inp in inputs:
                print(f"    - {inp.name}: {inp.shape} ({inp.type})")
            
            print(f"\n  Model Outputs:")
            for out in outputs:
                print(f"    - {out.name}: {out.shape} ({out.type})")
        
        return True
    except Exception as e:
        print(f"❌ Failed to load model: {e}")
        import traceback
        traceback.print_exc()
        return False

def test_preprocessing():
    """Test image preprocessing"""
    print("\n" + "=" * 60)
    print("Testing Image Preprocessing")
    print("=" * 60)
    
    model_path = Path("models/lama.onnx")
    if not model_path.exists():
        print("❌ Model not found, skipping preprocessing test")
        return False
    
    try:
        service = InpaintingService(str(model_path))
        image, mask = create_test_image_and_mask()
        
        print(f"✓ Created test image: {image.shape}")
        print(f"✓ Created test mask: {mask.shape}")
        
        # Test preprocessing
        processed_image, processed_mask = service.preprocess_image(image, mask)
        
        print(f"✓ Preprocessed image shape: {processed_image.shape}")
        print(f"✓ Preprocessed mask shape: {processed_mask.shape}")
        print(f"  Image range: [{processed_image.min():.3f}, {processed_image.max():.3f}]")
        print(f"  Mask range: [{processed_mask.min():.3f}, {processed_mask.max():.3f}]")
        
        return True
    except Exception as e:
        print(f"❌ Preprocessing failed: {e}")
        import traceback
        traceback.print_exc()
        return False

def test_inference():
    """Test full inference pipeline"""
    print("\n" + "=" * 60)
    print("Testing Full Inference Pipeline")
    print("=" * 60)
    
    model_path = Path("models/lama.onnx")
    if not model_path.exists():
        print("❌ Model not found, skipping inference test")
        return False
    
    try:
        service = InpaintingService(str(model_path))
        image, mask = create_test_image_and_mask()
        
        # Save test inputs
        test_dir = Path("test_output")
        test_dir.mkdir(exist_ok=True)
        
        Image.fromarray(image).save(test_dir / "test_image.png")
        Image.fromarray(mask).save(test_dir / "test_mask.png")
        print(f"✓ Saved test inputs to {test_dir}/")
        
        # Run inference
        print("  Running inference...")
        output_path = test_dir / "test_output.png"
        
        processing_time = service.inpaint(
            image_path=str(test_dir / "test_image.png"),
            mask_path=str(test_dir / "test_mask.png"),
            output_path=str(output_path)
        )
        
        print(f"✓ Inference completed in {processing_time:.3f} seconds")
        print(f"✓ Output saved to: {output_path}")
        
        # Verify output exists
        if output_path.exists():
            output_img = Image.open(output_path)
            print(f"✓ Output image size: {output_img.size}")
            return True
        else:
            print(f"❌ Output file not created")
            return False
            
    except Exception as e:
        print(f"❌ Inference failed: {e}")
        import traceback
        traceback.print_exc()
        return False

def main():
    """Run all tests"""
    print("\n" + "=" * 60)
    print("LaMa Inpainting Model Test Suite")
    print("=" * 60 + "\n")
    
    results = []
    
    # Test 1: Model Loading
    results.append(("Model Loading", test_model_loading()))
    
    # Test 2: Preprocessing
    results.append(("Preprocessing", test_preprocessing()))
    
    # Test 3: Full Inference
    results.append(("Full Inference", test_inference()))
    
    # Summary
    print("\n" + "=" * 60)
    print("Test Summary")
    print("=" * 60)
    
    for test_name, passed in results:
        status = "✓ PASSED" if passed else "❌ FAILED"
        print(f"{test_name:.<40} {status}")
    
    all_passed = all(result[1] for result in results)
    
    print("\n" + "=" * 60)
    if all_passed:
        print("✓ All tests passed! The model is working correctly.")
    else:
        print("❌ Some tests failed. Please check the errors above.")
    print("=" * 60 + "\n")
    
    return 0 if all_passed else 1

if __name__ == "__main__":
    sys.exit(main())
