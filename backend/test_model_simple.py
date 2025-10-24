"""
Simple test to verify LaMa model loads and runs
"""
import numpy as np
from PIL import Image
import onnxruntime as ort
from pathlib import Path

def test_model():
    model_path = Path("models/lama.onnx")
    
    print("=" * 60)
    print("LaMa Model Simple Test")
    print("=" * 60)
    
    # Check model exists
    if not model_path.exists():
        print(f"❌ Model not found at: {model_path}")
        return False
    
    print(f"✓ Model found: {model_path}")
    print(f"  Size: {model_path.stat().st_size / (1024*1024):.2f} MB\n")
    
    # Load model
    try:
        session = ort.InferenceSession(
            str(model_path),
            providers=['CPUExecutionProvider']
        )
        print("✓ Model loaded successfully\n")
        
        # Print model info
        inputs = session.get_inputs()
        outputs = session.get_outputs()
        
        print("Model Inputs:")
        for inp in inputs:
            print(f"  - {inp.name}: {inp.shape} ({inp.type})")
        
        print("\nModel Outputs:")
        for out in outputs:
            print(f"  - {out.name}: {out.shape} ({inp.type})")
        
        # Create test data
        print("\n" + "=" * 60)
        print("Running Test Inference")
        print("=" * 60)
        
        # Create dummy input (batch=1, channels=3, height=512, width=512)
        test_image = np.random.rand(1, 3, 512, 512).astype(np.float32)
        test_mask = np.random.rand(1, 1, 512, 512).astype(np.float32)
        
        print(f"✓ Created test image: {test_image.shape}")
        print(f"✓ Created test mask: {test_mask.shape}")
        
        # Run inference
        print("\n  Running inference...")
        import time
        start = time.time()
        
        result = session.run(
            [outputs[0].name],
            {
                inputs[0].name: test_image,
                inputs[1].name: test_mask
            }
        )
        
        elapsed = time.time() - start
        
        print(f"✓ Inference completed in {elapsed:.3f} seconds")
        print(f"✓ Output shape: {result[0].shape}")
        print(f"  Output range: [{result[0].min():.3f}, {result[0].max():.3f}]")
        
        print("\n" + "=" * 60)
        print("✓ All tests passed! Model is working correctly.")
        print("=" * 60)
        
        return True
        
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    import sys
    sys.exit(0 if test_model() else 1)
