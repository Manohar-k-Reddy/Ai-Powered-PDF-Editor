import logging
import time
from pathlib import Path
from typing import Tuple, Optional
import numpy as np
from PIL import Image
import onnxruntime as ort

from app.utils.monitoring import record_inpainting_duration

logger = logging.getLogger(__name__)


class InpaintingService:
    """Handles AI-powered inpainting using the LaMa model with ONNX Runtime."""
    
    def __init__(self, model_path: Optional[str] = None):
        """
        Initialize ONNX Runtime session with LaMa model.
        
        Args:
            model_path: Path to the ONNX model file. If None, model loading is skipped
                       (useful for testing or when model is not yet available)
        """
        self.session = None
        self.model_loaded = False
        
        if model_path and Path(model_path).exists():
            try:
                # Initialize ONNX Runtime session with CPU execution provider
                self.session = ort.InferenceSession(
                    model_path,
                    providers=['CPUExecutionProvider']
                )
                self.model_loaded = True
                logger.info(f"InpaintingService initialized with model: {model_path}")
                logger.info(f"Model inputs: {[input.name for input in self.session.get_inputs()]}")
                logger.info(f"Model outputs: {[output.name for output in self.session.get_outputs()]}")
            except Exception as e:
                logger.error(f"Failed to load ONNX model: {e}", exc_info=True)
                raise RuntimeError(f"Failed to initialize inpainting model: {str(e)}")
        else:
            logger.warning(
                f"InpaintingService initialized without model "
                f"(model_path: {model_path}, exists: {Path(model_path).exists() if model_path else False})"
            )

    def calculate_bounding_box(
        self,
        mask: np.ndarray,
        padding: int = 20
    ) -> Optional[Tuple[int, int, int, int]]:
        """
        Calculate bounding box of non-zero pixels in mask with padding.
        
        This method finds the minimal rectangular region that encompasses all
        masked pixels (non-zero values), then adds padding around it. This is
        used to crop the inpainting region to the smallest necessary area,
        improving performance and quality.
        
        Args:
            mask: Binary mask array (H, W) where non-zero values indicate
                  the region to inpaint. Typically 0 = keep, 255 = inpaint.
            padding: Number of pixels to add around the bounding box on all sides.
                     Default is 20 pixels. Padding is clipped to image boundaries.
            
        Returns:
            Tuple of (x_min, y_min, x_max, y_max) representing the bounding box
            coordinates, or None if no non-zero pixels are found in the mask.
            Coordinates are in image space where (0, 0) is top-left.
        """
        try:
            # Ensure mask is 2D
            if len(mask.shape) == 3:
                # If mask has multiple channels, take the first channel
                mask = mask[:, :, 0]
            
            # Find all non-zero pixels (masked regions)
            rows = np.any(mask > 0, axis=1)
            cols = np.any(mask > 0, axis=0)
            
            # Check if any mask pixels exist
            if not np.any(rows) or not np.any(cols):
                logger.warning("No mask pixels found in calculate_bounding_box")
                return None
            
            # Get the indices of the first and last non-zero rows/columns
            y_indices = np.where(rows)[0]
            x_indices = np.where(cols)[0]
            
            y_min, y_max = y_indices[0], y_indices[-1]
            x_min, x_max = x_indices[0], x_indices[-1]
            
            # Add padding and clip to image boundaries
            height, width = mask.shape
            x_min = max(0, x_min - padding)
            y_min = max(0, y_min - padding)
            x_max = min(width, x_max + padding + 1)  # +1 because max is exclusive in slicing
            y_max = min(height, y_max + padding + 1)
            
            bbox = (x_min, y_min, x_max, y_max)
            bbox_width = x_max - x_min
            bbox_height = y_max - y_min
            
            logger.info(
                f"Bounding box calculated: ({x_min}, {y_min}) to ({x_max}, {y_max}) "
                f"[width: {bbox_width}px, height: {bbox_height}px, padding: {padding}px]"
            )
            logger.debug(
                f"Mask shape: {mask.shape}, "
                f"Non-zero pixels: {np.count_nonzero(mask)}, "
                f"Bounding box area: {bbox_width * bbox_height}px"
            )
            
            return bbox
            
        except Exception as e:
            logger.error(f"Error calculating bounding box: {e}", exc_info=True)
            raise

    def preprocess_image(
        self,
        image: np.ndarray,
        mask: np.ndarray,
        target_size: Optional[Tuple[int, int]] = None
    ) -> Tuple[np.ndarray, np.ndarray]:
        """
        Prepare image and mask for model input.
        
        Converts images to the format expected by the LaMa model:
        - Resizes to target size if specified
        - Normalizes pixel values to [0, 1] range
        - Converts to NCHW format (batch, channels, height, width)
        - Ensures mask is binary (white=inpaint, black=keep)
        
        Args:
            image: Input RGB image as numpy array (H, W, C) with values [0, 255]
            mask: Input mask as numpy array (H, W) or (H, W, C) with values [0, 255]
            target_size: Optional (width, height) tuple to resize images
            
        Returns:
            Tuple[np.ndarray, np.ndarray]: Preprocessed (image, mask) ready for inference
        """
        try:
            # Ensure image is RGB
            if len(image.shape) == 2:
                # Grayscale to RGB
                image = np.stack([image] * 3, axis=-1)
            elif image.shape[2] == 4:
                # RGBA to RGB
                image = image[:, :, :3]
            
            # Ensure mask is single channel
            if len(mask.shape) == 3:
                # Convert to grayscale by taking first channel or averaging
                mask = mask[:, :, 0]
            
            # Ensure mask is binary (0 or 1)
            # LaMa expects: White (255) = inpaint area = 1, Black (0) = keep area = 0
            # But some models expect inverted, so let's try inverting
            mask = (mask > 127).astype(np.float32)
            # INVERT: Try 1 - mask if the output is all white
            # mask = 1.0 - mask  # Uncomment if needed
            
            # Resize if target size specified
            if target_size:
                image_pil = Image.fromarray(image.astype(np.uint8))
                mask_pil = Image.fromarray((mask * 255).astype(np.uint8))
                
                image_pil = image_pil.resize(target_size, Image.Resampling.LANCZOS)
                mask_pil = mask_pil.resize(target_size, Image.Resampling.NEAREST)
                
                image = np.array(image_pil)
                mask = np.array(mask_pil).astype(np.float32) / 255.0
            
            # Normalize image to [0, 1]
            image = image.astype(np.float32) / 255.0
            
            # Convert to NCHW format (add batch dimension)
            # From (H, W, C) to (1, C, H, W)
            image = np.transpose(image, (2, 0, 1))
            image = np.expand_dims(image, axis=0)
            
            # Mask: from (H, W) to (1, 1, H, W)
            mask = np.expand_dims(mask, axis=0)
            mask = np.expand_dims(mask, axis=0)
            
            logger.debug(
                f"Preprocessed image shape: {image.shape}, "
                f"mask shape: {mask.shape}, "
                f"image range: [{image.min():.3f}, {image.max():.3f}], "
                f"mask range: [{mask.min():.3f}, {mask.max():.3f}]"
            )
            
            return image, mask
            
        except Exception as e:
            logger.error(f"Error preprocessing image: {e}", exc_info=True)
            raise

    def inpaint(
        self,
        image_path: str,
        mask_path: str,
        output_path: str
    ) -> float:
        """
        Perform inpainting and return processing time.
        
        Loads the image and mask, runs model inference, and saves the result.
        Measures and returns the total processing time.
        
        Args:
            image_path: Path to the input image file
            mask_path: Path to the mask image file (white=inpaint, black=keep)
            output_path: Path to save the inpainted result
            
        Returns:
            float: Processing time in seconds
            
        Raises:
            RuntimeError: If model is not loaded or inference fails
        """
        if not self.model_loaded or self.session is None:
            raise RuntimeError(
                "Inpainting model not loaded. Cannot perform inference."
            )
        
        start_time = time.time()
        
        try:
            # Load image and mask
            logger.info(f"Loading image: {image_path}")
            image = np.array(Image.open(image_path).convert('RGB'))
            original_size = (image.shape[1], image.shape[0])  # (width, height)
            
            logger.info(f"Loading mask: {mask_path}")
            mask = np.array(Image.open(mask_path).convert('L'))
            
            logger.info(
                f"Original image size: {original_size}, "
                f"shape: {image.shape}, mask shape: {mask.shape}"
            )
            
            # Preprocess image and mask (resize to 512x512 for LaMa model)
            image_input, mask_input = self.preprocess_image(image, mask, target_size=(512, 512))
            
            # Get input names from the model
            input_names = [input.name for input in self.session.get_inputs()]
            output_names = [output.name for output in self.session.get_outputs()]
            
            logger.info(f"Running inference with inputs: {input_names}")
            
            # Prepare inputs for the model
            # Common LaMa model expects: image and mask
            inputs = {
                input_names[0]: image_input.astype(np.float32),
                input_names[1]: mask_input.astype(np.float32)
            }
            
            # Run inference
            inference_start = time.time()
            outputs = self.session.run(output_names, inputs)
            inference_time = time.time() - inference_start
            
            logger.info(f"Inference completed in {inference_time:.3f} seconds")
            
            # Get the output (first output is typically the inpainted image)
            output = outputs[0]
            logger.info(f"Model output shape: {output.shape}, dtype: {output.dtype}, range: [{output.min():.3f}, {output.max():.3f}]")
            
            # Postprocess output
            result_image = self.postprocess_output(output, original_size)
            logger.info(f"Result image shape: {result_image.shape}, dtype: {result_image.dtype}, range: [{result_image.min()}, {result_image.max()}]")
            
            # Save result
            output_path = Path(output_path)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            
            result_pil = Image.fromarray(result_image)
            result_pil.save(output_path, "PNG")
            
            total_time = time.time() - start_time
            
            logger.info(
                f"Inpainting completed in {total_time:.3f} seconds "
                f"(inference: {inference_time:.3f}s). Saved to: {output_path}"
            )
            
            return total_time
            
        except Exception as e:
            logger.error(f"Error during inpainting: {e}", exc_info=True)
            raise RuntimeError(f"Inpainting failed: {str(e)}")

    def inpaint_patch(
        self,
        image_path: str,
        mask_path: str,
        output_path: str
    ) -> dict:
        """
        Perform patch-based inpainting that preserves original image quality.
        
        This method implements a non-destructive inpainting workflow:
        1. Loads the original high-res image and mask (NOT previously inpainted versions)
        2. Calculates bounding box of the masked region
        3. Crops only the masked region with padding from both image and mask
        4. Resizes ONLY the crop to 512x512 for the LaMa model
        5. Runs LaMa inference on the 512x512 crop
        6. Resizes the 512x512 result back to original crop dimensions
        7. Saves the patch and returns coordinates for frontend layering
        
        This approach prevents quality degradation from multiple inpainting operations
        by never modifying the original base image.
        
        Args:
            image_path: Path to the original high-resolution image (NOT previously inpainted)
            mask_path: Path to the mask image (white=inpaint, black=keep)
            output_path: Path to save the inpainted patch
            
        Returns:
            dict: Contains:
                - patch_path (str): Path to the saved patch image
                - x (int): X coordinate of patch placement
                - y (int): Y coordinate of patch placement
                - width (int): Width of the patch in pixels
                - height (int): Height of the patch in pixels
                - processing_time (float): Total processing time in seconds
                
        Raises:
            RuntimeError: If model is not loaded or inference fails
            ValueError: If no mask pixels are found
        """
        if not self.model_loaded or self.session is None:
            raise RuntimeError(
                "Inpainting model not loaded. Cannot perform inference."
            )
        
        start_time = time.time()
        
        try:
            # Load original high-res image and mask
            logger.info(f"Loading original image: {image_path}")
            original_img = Image.open(image_path).convert('RGB')
            original_array = np.array(original_img)
            
            logger.info(f"Loading mask: {mask_path}")
            mask_img = Image.open(mask_path).convert('L')
            mask_array = np.array(mask_img)
            
            logger.info(
                f"Original image size: {original_img.size} (W x H), "
                f"array shape: {original_array.shape}"
            )
            logger.info(f"Mask size: {mask_img.size}, array shape: {mask_array.shape}")
            
            # Calculate bounding box of the masked region
            bbox = self.calculate_bounding_box(mask_array, padding=20)
            
            if bbox is None:
                raise ValueError("No mask pixels found - cannot perform inpainting")
            
            x_min, y_min, x_max, y_max = bbox
            crop_width = x_max - x_min
            crop_height = y_max - y_min
            
            logger.info(
                f"Bounding box: ({x_min}, {y_min}) to ({x_max}, {y_max}), "
                f"crop size: {crop_width}x{crop_height}"
            )
            
            # Crop the region from original image and mask
            # PIL crop uses (left, upper, right, lower) format
            cropped_img = original_img.crop((x_min, y_min, x_max, y_max))
            cropped_mask = mask_img.crop((x_min, y_min, x_max, y_max))
            
            logger.info(f"Cropped image size: {cropped_img.size}")
            
            # Convert cropped images to numpy arrays
            cropped_img_array = np.array(cropped_img)
            cropped_mask_array = np.array(cropped_mask)
            
            # Resize ONLY the crop to 512x512 for LaMa model
            model_size = 512
            logger.info(f"Resizing crop to {model_size}x{model_size} for model inference")
            
            # Preprocess the cropped region for the model
            img_input, mask_input = self.preprocess_image(
                cropped_img_array,
                cropped_mask_array,
                target_size=(model_size, model_size)
            )
            
            # Get input/output names from the model
            input_names = [input.name for input in self.session.get_inputs()]
            output_names = [output.name for output in self.session.get_outputs()]
            
            logger.info(f"Running LaMa inference on {model_size}x{model_size} crop")
            
            # Prepare inputs for the model
            inputs = {
                input_names[0]: img_input.astype(np.float32),
                input_names[1]: mask_input.astype(np.float32)
            }
            
            # Run inference on the 512x512 crop
            inference_start = time.time()
            outputs = self.session.run(output_names, inputs)
            inference_time = time.time() - inference_start
            
            logger.info(f"Inference completed in {inference_time:.3f} seconds")
            
            # Get the output
            output = outputs[0]
            logger.debug(
                f"Model output shape: {output.shape}, "
                f"range: [{output.min():.3f}, {output.max():.3f}]"
            )
            
            # Postprocess output and resize back to original crop dimensions
            # This resizes the 512x512 result back to crop_width x crop_height
            original_crop_size = (crop_width, crop_height)
            inpainted_patch_array = self.postprocess_output(output, original_crop_size)
            
            logger.info(
                f"Resized result back to original crop size: "
                f"{crop_width}x{crop_height}"
            )
            
            # Save the patch
            output_path = Path(output_path)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            
            inpainted_patch = Image.fromarray(inpainted_patch_array)
            inpainted_patch.save(output_path, 'PNG')
            
            processing_time = time.time() - start_time
            
            logger.info(
                f"✓ Patch-based inpainting completed in {processing_time:.3f}s "
                f"(inference: {inference_time:.3f}s). "
                f"Patch saved to: {output_path}"
            )
            
            # Return patch information for frontend layering
            result = {
                'patch_path': str(output_path),
                'x': int(x_min),
                'y': int(y_min),
                'width': int(crop_width),
                'height': int(crop_height),
                'processing_time': float(processing_time)
            }
            
            logger.info(
                f"Patch coordinates: x={result['x']}, y={result['y']}, "
                f"size={result['width']}x{result['height']}"
            )
            
            # Record inpainting duration metric for Azure Monitor
            record_inpainting_duration(processing_time)
            
            return result
            
        except Exception as e:
            logger.error(f"Error during patch-based inpainting: {e}", exc_info=True)
            raise RuntimeError(f"Patch-based inpainting failed: {str(e)}")

    def postprocess_output(
        self,
        output: np.ndarray,
        original_size: Tuple[int, int]
    ) -> np.ndarray:
        """
        Convert model output back to image format.
        
        Denormalizes the output, converts from NCHW to HWC format,
        resizes to original dimensions, and converts to uint8.
        
        Args:
            output: Model output in NCHW format with values typically in [0, 1] or [-1, 1]
            original_size: (width, height) tuple of the original image dimensions
            
        Returns:
            np.ndarray: Image array in HWC format with uint8 values [0, 255]
        """
        try:
            # Remove batch dimension: (1, C, H, W) -> (C, H, W)
            if len(output.shape) == 4:
                output = output[0]
            
            # Convert from NCHW to HWC: (C, H, W) -> (H, W, C)
            output = np.transpose(output, (1, 2, 0))
            
            # Denormalize based on output range
            if output.max() > 1.0:
                # Model output is already in [0, 255] range
                output = np.clip(output, 0.0, 255.0).astype(np.uint8)
            else:
                # Model output is in [0, 1] or [-1, 1] range
                if output.min() < 0:
                    # Assume [-1, 1] range, convert to [0, 1]
                    output = (output + 1.0) / 2.0
                
                # Clip to [0, 1] range and convert to [0, 255] uint8
                output = np.clip(output, 0.0, 1.0)
                output = (output * 255.0).astype(np.uint8)
            
            # Resize to original dimensions if needed
            current_size = (output.shape[1], output.shape[0])  # (width, height)
            if current_size != original_size:
                output_pil = Image.fromarray(output)
                output_pil = output_pil.resize(original_size, Image.Resampling.LANCZOS)
                output = np.array(output_pil)
            
            logger.debug(
                f"Postprocessed output shape: {output.shape}, "
                f"dtype: {output.dtype}, "
                f"range: [{output.min()}, {output.max()}]"
            )
            
            return output
            
        except Exception as e:
            logger.error(f"Error postprocessing output: {e}", exc_info=True)
            raise
