"""Quick script to check inpainted image statistics"""
import numpy as np
from PIL import Image
import glob
import os

# Find the most recent inpainted image
inpainted_files = glob.glob("tmp/scanscribe/*/inpainted/inpainted_*.png")
if not inpainted_files:
    print("No inpainted files found")
    exit()

latest_file = max(inpainted_files, key=os.path.getmtime)
print(f"Checking: {latest_file}")

# Load and analyze
img = Image.open(latest_file)
img_array = np.array(img)

print(f"Shape: {img_array.shape}")
print(f"Dtype: {img_array.dtype}")
print(f"Min value: {img_array.min()}")
print(f"Max value: {img_array.max()}")
print(f"Mean value: {img_array.mean():.2f}")
print(f"Unique values count: {len(np.unique(img_array))}")

# Check if it's all white
if img_array.min() == 255 and img_array.max() == 255:
    print("⚠️  IMAGE IS ALL WHITE!")
elif img_array.min() == img_array.max():
    print(f"⚠️  IMAGE IS ALL SAME VALUE: {img_array.min()}")
else:
    print("✓ Image has varying pixel values")
