import logging
import time
from pathlib import Path
from typing import Tuple, Optional
import numpy as np
from PIL import Image
import onnxruntime as ort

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
