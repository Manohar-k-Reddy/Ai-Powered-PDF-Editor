import logging
from pathlib import Path
from typing import List
import fitz  # PyMuPDF
from PIL import Image
import numpy as np

from app.models.page_info import PageInfo
from app.utils.monitoring import record_export_size

logger = logging.getLogger(__name__)


class PDFProcessor:
    """Handles PDF to image conversion, thumbnail generation, and PDF compilation."""
    
    def __init__(self):
        """Initialize PDFProcessor."""
        logger.info("PDFProcessor initialized")
    
    def detect_scanned_document(self, doc: fitz.Document) -> bool:
        """
        Detect if a PDF is a scanned document by analyzing metadata and image characteristics.
        
        Checks for:
        1. Scanner-specific metadata in Producer/Creator fields
        2. Image characteristics like noise levels and texture patterns
        
        Args:
            doc: PyMuPDF document object
            
        Returns:
            bool: True if document appears to be scanned, False otherwise
        """
        try:
            # Check PDF metadata for scanner indicators
            metadata = doc.metadata
            if metadata:
                producer = (metadata.get('producer') or '').lower()
                creator = (metadata.get('creator') or '').lower()
                
                # Common scanner software indicators
                scanner_keywords = [
                    'scan', 'scanner', 'epson', 'canon', 'hp', 'brother',
                    'xerox', 'ricoh', 'fujitsu', 'kodak', 'kofax',
                    'abbyy', 'finereader', 'omnipage', 'readiris',
                    'vuescan', 'paperport', 'scansmart'
                ]
                
                for keyword in scanner_keywords:
                    if keyword in producer or keyword in creator:
                        logger.info(f"Scanned document detected via metadata: {keyword} found in Producer/Creator")
                        return True
            
            # Analyze first page image characteristics
            if len(doc) > 0:
                page = doc[0]
                
                # Get page as low-res image for analysis
                pix = page.get_pixmap(dpi=72)
                
                # Convert to PIL Image for analysis
                img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                
                # Convert to numpy array
                arr = np.array(img)
                
                # Calculate noise level using standard deviation of pixel differences
                # Scanned documents typically have higher noise due to paper texture
                gray = np.mean(arr, axis=2)  # Convert to grayscale
                
                # Calculate local variance (noise indicator)
                # Use a simple approach: std dev of differences between adjacent pixels
                horizontal_diff = np.diff(gray, axis=1)
                vertical_diff = np.diff(gray, axis=0)
                
                noise_level = np.std(horizontal_diff) + np.std(vertical_diff)
                
                # Threshold for noise level (empirically determined)
                # Scanned documents typically have noise_level > 15
                # Digital PDFs typically have noise_level < 10
                NOISE_THRESHOLD = 12.0
                
                if noise_level > NOISE_THRESHOLD:
                    logger.info(f"Scanned document detected via image analysis: noise_level={noise_level:.2f}")
                    return True
                else:
                    logger.debug(f"Document appears digital: noise_level={noise_level:.2f}")
            
            return False
            
        except Exception as e:
            logger.warning(f"Error detecting scanned document: {e}")
            # Default to False if detection fails
            return False
    
    def detect_colorspace(self, page: fitz.Page) -> str:
        """
        Detect optimal colorspace for a PDF page.
        
        Analyzes the page at low resolution to determine if it's grayscale
        or color by checking if R==G==B for all pixels.
        
        Args:
            page: PyMuPDF page object
            
        Returns:
            str: 'gray' for B&W/grayscale documents, 'rgb' for color documents
        """
        # Get page pixmap at low resolution (72 DPI) for fast analysis
        pix = page.get_pixmap(dpi=72)
        
        # Check if page is already grayscale (single channel)
        if pix.n == 1:
            logger.debug(f"Page is already grayscale (n={pix.n})")
            return 'gray'
        
        # For RGB or RGBA images, check if all channels are equal
        if pix.n >= 3:
            # Convert pixmap to PIL Image for easier analysis
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            
            # Convert to numpy array for efficient comparison
            arr = np.array(img)
            
            # Check if R==G==B for all pixels (indicates grayscale)
            # Compare red and green channels
            r_equals_g = np.all(arr[:, :, 0] == arr[:, :, 1])
            # Compare green and blue channels
            g_equals_b = np.all(arr[:, :, 1] == arr[:, :, 2])
            
            is_grayscale = r_equals_g and g_equals_b
            
            if is_grayscale:
                logger.debug("Page detected as grayscale (R==G==B)")
                return 'gray'
            else:
                logger.debug("Page detected as color (R!=G!=B)")
                return 'rgb'
        
        # Default to RGB for other cases
        logger.debug(f"Page defaulting to RGB (n={pix.n})")
        return 'rgb'
    
    def convert_pdf_to_images(
        self,
        pdf_path: str,
        output_dir: str,
        dpi: int = 300
    ) -> List[PageInfo]:
        """
        Convert PDF pages to PNG images at specified DPI with optimal colorspace.
        
        Detects whether each page is grayscale or color and uses the appropriate
        colorspace to minimize memory usage and file size. Also detects if the
        document is scanned for realistic text rendering.
        
        Args:
            pdf_path: Path to the input PDF file
            output_dir: Directory to save converted PNG images
            dpi: Resolution for conversion (default: 300)
            
        Returns:
            List[PageInfo]: List of PageInfo objects with page details
        """
        pdf_path = Path(pdf_path)
        output_dir = Path(output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)
        
        page_infos = []
        
        try:
            # Open PDF document
            try:
                doc = fitz.open(pdf_path)
            except Exception as e:
                logger.error(f"Failed to open PDF file: {e}")
                raise ValueError(f"Invalid or corrupted PDF file: {str(e)}")
            
            logger.info(f"Converting PDF with {len(doc)} pages at {dpi} DPI")
            
            # Detect if document is scanned (applies to all pages)
            is_scanned = self.detect_scanned_document(doc)
            logger.info(f"Document scanned status: {is_scanned}")
            
            # Calculate zoom factor for desired DPI (72 is default PDF DPI)
            zoom = dpi / 72.0
            matrix = fitz.Matrix(zoom, zoom)
            
            for page_num in range(len(doc)):
                page = doc[page_num]
                
                # Detect optimal colorspace for this page
                colorspace = self.detect_colorspace(page)
                logger.info(f"Page {page_num + 1}: Using '{colorspace}' colorspace")
                
                # Render page to pixmap at specified DPI with detected colorspace
                # Using 'gray' for B&W documents (8-bit = 4x smaller than RGBA)
                # Using 'rgb' for color documents (24-bit = 25% smaller than RGBA)
                pix = page.get_pixmap(matrix=matrix, colorspace=colorspace)
                
                # Calculate size reduction compared to RGBA
                # RGBA would be: width * height * 4 bytes
                rgba_size = pix.width * pix.height * 4
                actual_size = len(pix.samples)
                size_reduction = (1 - actual_size / rgba_size) * 100
                
                logger.info(
                    f"Page {page_num + 1} size reduction: {size_reduction:.1f}% "
                    f"(RGBA: {rgba_size:,} bytes -> {colorspace.upper()}: {actual_size:,} bytes)"
                )
                
                # Save as PNG
                page_filename = f"page_{page_num + 1:03d}.png"
                page_path = output_dir / page_filename
                pix.save(page_path)
                
                # Create PageInfo object
                page_info = PageInfo(
                    page_number=page_num + 1,
                    image_url=f"/api/pages/{{document_id}}/{page_num + 1}",
                    thumbnail_url=f"/api/thumbnails/{{document_id}}/{page_num + 1}",
                    width=pix.width,
                    height=pix.height,
                    is_scanned=is_scanned
                )
                page_infos.append(page_info)
                
                logger.debug(
                    f"Converted page {page_num + 1}: {pix.width}x{pix.height}px "
                    f"using {colorspace} colorspace"
                )
            
            doc.close()
            logger.info(f"Successfully converted {len(page_infos)} pages")
            
        except Exception as e:
            logger.error(f"Error converting PDF to images: {e}", exc_info=True)
            raise
        
        return page_infos
    
    def generate_thumbnail(
        self,
        image_path: str,
        output_path: str,
        max_width: int = 150
    ) -> str:
        """
        Generate thumbnail maintaining aspect ratio.
        
        Args:
            image_path: Path to the source image
            output_path: Path to save the thumbnail
            max_width: Maximum width in pixels (default: 150)
            
        Returns:
            str: Path to the generated thumbnail
        """
        image_path = Path(image_path)
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        
        try:
            # Open image
            img = Image.open(image_path)
            
            # Calculate new dimensions maintaining aspect ratio
            width, height = img.size
            aspect_ratio = height / width
            new_width = max_width
            new_height = int(new_width * aspect_ratio)
            
            # Resize image
            thumbnail = img.resize((new_width, new_height), Image.Resampling.LANCZOS)
            
            # Save thumbnail
            thumbnail.save(output_path, "PNG")
            
            logger.debug(
                f"Generated thumbnail: {image_path.name} -> "
                f"{new_width}x{new_height}px"
            )
            
            return str(output_path)
            
        except Exception as e:
            logger.error(f"Error generating thumbnail: {e}", exc_info=True)
            raise
    
    def compile_images_to_pdf(
        self,
        image_paths: List[str],
        output_path: str,
        original_filename: str,
        compress: bool = True
    ) -> str:
        """
        Compile edited images back into PDF with optional JPEG compression.
        
        Args:
            image_paths: List of paths to PNG images (in page order)
            output_path: Directory to save the output PDF
            original_filename: Original PDF filename (without extension)
            compress: Whether to apply JPEG compression (default: True)
            
        Returns:
            str: Path to the compiled PDF file
        """
        import io
        
        output_path = Path(output_path)
        output_path.mkdir(parents=True, exist_ok=True)
        
        # Create output filename with "_edited" suffix
        output_filename = f"{original_filename}_edited.pdf"
        pdf_path = output_path / output_filename
        
        try:
            # Create new PDF document
            doc = fitz.open()
            
            logger.info(f"Compiling {len(image_paths)} images to PDF (compress={compress})")
            
            # Initialize compression statistics tracking
            total_original_size = 0
            total_compressed_size = 0
            page_statistics = []  # Track per-page compression stats
            
            for idx, image_path in enumerate(image_paths):
                image_path = Path(image_path)
                
                if not image_path.exists():
                    logger.warning(f"Image not found: {image_path}")
                    continue
                
                # Open image with PIL
                img = Image.open(image_path)
                img_width, img_height = img.size
                
                # Track original image size
                original_size = image_path.stat().st_size
                total_original_size += original_size
                
                # Create a new page with the same dimensions as the image
                # PyMuPDF uses points (1/72 inch), convert from pixels at 300 DPI
                page_width = img_width * 72 / 300
                page_height = img_height * 72 / 300
                
                page = doc.new_page(width=page_width, height=page_height)
                
                if compress:
                    # Convert image to PDF-friendly format
                    if img.mode == 'RGBA':
                        # Create white background for RGBA images
                        background = Image.new('RGB', img.size, (255, 255, 255))
                        background.paste(img, mask=img.split()[3])  # Use alpha channel as mask
                        img = background
                        logger.debug(f"Page {idx + 1}: Converted RGBA to RGB with white background")
                    elif img.mode == 'LA':
                        # Convert LA (grayscale with alpha) to L (grayscale)
                        img = img.convert('L')
                        logger.debug(f"Page {idx + 1}: Converted LA to L (grayscale)")
                    elif img.mode not in ('RGB', 'L'):
                        # Convert other modes to RGB
                        img = img.convert('RGB')
                        logger.debug(f"Page {idx + 1}: Converted {img.mode} to RGB")
                    
                    # Compress to JPEG in memory at 85% quality
                    jpeg_buffer = io.BytesIO()
                    img.save(jpeg_buffer, format='JPEG', quality=85, optimize=True)
                    jpeg_data = jpeg_buffer.getvalue()
                    
                    # Track compressed size
                    compressed_size = len(jpeg_data)
                    total_compressed_size += compressed_size
                    
                    # Calculate per-page compression ratio
                    page_compression_ratio = (1 - compressed_size / original_size) * 100 if original_size > 0 else 0
                    
                    # Store page statistics for monitoring
                    page_statistics.append({
                        'page_number': idx + 1,
                        'original_size': original_size,
                        'compressed_size': compressed_size,
                        'compression_ratio': page_compression_ratio,
                        'dimensions': f"{img_width}x{img_height}",
                        'mode': img.mode
                    })
                    
                    # Insert compressed JPEG stream into PDF page
                    page.insert_image(
                        fitz.Rect(0, 0, page_width, page_height),
                        stream=jpeg_data
                    )
                    
                    logger.info(
                        f"Page {idx + 1}: Compressed JPEG - "
                        f"Original: {original_size:,} bytes, "
                        f"Compressed: {compressed_size:,} bytes, "
                        f"Ratio: {page_compression_ratio:.1f}% reduction"
                    )
                else:
                    # "Non-compressed" mode: Use high-quality JPEG (95%) instead of raw PNG
                    # This prevents timeouts from massive PNG files while maintaining quality
                    if img.mode == 'RGBA':
                        # Create white background for RGBA images
                        background = Image.new('RGB', img.size, (255, 255, 255))
                        background.paste(img, mask=img.split()[3])
                        img = background
                        logger.debug(f"Page {idx + 1}: Converted RGBA to RGB with white background")
                    elif img.mode == 'LA':
                        img = img.convert('L')
                        logger.debug(f"Page {idx + 1}: Converted LA to L (grayscale)")
                    elif img.mode not in ('RGB', 'L'):
                        img = img.convert('RGB')
                        logger.debug(f"Page {idx + 1}: Converted {img.mode} to RGB")
                    
                    # Use high-quality JPEG (95%) for "non-compressed" mode
                    jpeg_buffer = io.BytesIO()
                    img.save(jpeg_buffer, format='JPEG', quality=95, optimize=True)
                    jpeg_data = jpeg_buffer.getvalue()
                    
                    # Track size
                    compressed_size = len(jpeg_data)
                    total_compressed_size += compressed_size
                    
                    # Insert high-quality JPEG
                    page.insert_image(
                        fitz.Rect(0, 0, page_width, page_height),
                        stream=jpeg_data
                    )
                    
                    # Track statistics
                    page_statistics.append({
                        'page_number': idx + 1,
                        'original_size': original_size,
                        'compressed_size': compressed_size,
                        'compression_ratio': (1 - compressed_size / original_size) * 100 if original_size > 0 else 0,
                        'dimensions': f"{img_width}x{img_height}",
                        'mode': img.mode
                    })
                    
                    logger.info(
                        f"Page {idx + 1}: High-quality JPEG (95%) - "
                        f"Original: {original_size:,} bytes, "
                        f"Size: {compressed_size:,} bytes"
                    )
            
            # Save PDF
            doc.save(pdf_path)
            doc.close()
            
            # Get final PDF file size
            final_pdf_size = pdf_path.stat().st_size
            
            # Log comprehensive compression statistics
            if compress and total_original_size > 0:
                # Calculate overall compression ratio
                overall_compression_ratio = (1 - total_compressed_size / total_original_size) * 100
                
                # Calculate average compression ratio across pages
                avg_compression_ratio = sum(p['compression_ratio'] for p in page_statistics) / len(page_statistics) if page_statistics else 0
                
                # Log summary statistics
                logger.info(
                    f"=== Compression Statistics Summary ==="
                )
                logger.info(
                    f"Total pages processed: {len(page_statistics)}"
                )
                logger.info(
                    f"Total original size: {total_original_size:,} bytes ({total_original_size / 1024 / 1024:.2f} MB)"
                )
                logger.info(
                    f"Total compressed size: {total_compressed_size:,} bytes ({total_compressed_size / 1024 / 1024:.2f} MB)"
                )
                logger.info(
                    f"Final PDF size: {final_pdf_size:,} bytes ({final_pdf_size / 1024 / 1024:.2f} MB)"
                )
                logger.info(
                    f"Overall compression ratio: {overall_compression_ratio:.1f}% reduction"
                )
                logger.info(
                    f"Average per-page compression: {avg_compression_ratio:.1f}% reduction"
                )
                logger.info(
                    f"Size reduction: {total_original_size - total_compressed_size:,} bytes saved"
                )
                
                # Log per-page statistics for monitoring trends
                logger.info("Per-page compression details:")
                for stat in page_statistics:
                    logger.info(
                        f"  Page {stat['page_number']}: "
                        f"{stat['original_size']:,} -> {stat['compressed_size']:,} bytes "
                        f"({stat['compression_ratio']:.1f}% reduction) "
                        f"[{stat['dimensions']}, {stat['mode']}]"
                    )
                
                # Log metrics for monitoring file size trends
                logger.info(
                    f"METRICS: pdf_compilation_original_size={total_original_size} "
                    f"pdf_compilation_compressed_size={total_compressed_size} "
                    f"pdf_compilation_final_size={final_pdf_size} "
                    f"pdf_compilation_ratio={overall_compression_ratio:.2f} "
                    f"pdf_compilation_pages={len(page_statistics)}"
                )
            else:
                # Log statistics for high-quality (non-compressed) export
                if total_original_size > 0 and total_compressed_size > 0:
                    overall_compression_ratio = (1 - total_compressed_size / total_original_size) * 100
                    logger.info(
                        f"PDF compiled with high-quality JPEG (95%): {len(page_statistics)} pages"
                    )
                    logger.info(
                        f"Total original size: {total_original_size:,} bytes ({total_original_size / 1024 / 1024:.2f} MB)"
                    )
                    logger.info(
                        f"Total size: {total_compressed_size:,} bytes ({total_compressed_size / 1024 / 1024:.2f} MB)"
                    )
                    logger.info(
                        f"Final PDF size: {final_pdf_size:,} bytes ({final_pdf_size / 1024 / 1024:.2f} MB)"
                    )
                    logger.info(
                        f"Size reduction: {overall_compression_ratio:.1f}% (from PNG to JPEG 95%)"
                    )
                else:
                    logger.info(
                        f"PDF compiled: {len(page_statistics)} pages, "
                        f"Final size: {final_pdf_size:,} bytes ({final_pdf_size / 1024 / 1024:.2f} MB)"
                    )
                logger.info(
                    f"METRICS: pdf_compilation_final_size={final_pdf_size} "
                    f"pdf_compilation_pages={len(page_statistics)} "
                    f"pdf_compilation_quality=high"
                )
            
            logger.info(f"Successfully compiled PDF: {pdf_path}")
            
            # Record export size metric for Azure Monitor
            record_export_size(final_pdf_size)
            
            return str(pdf_path)
            
        except Exception as e:
            logger.error(f"Error compiling images to PDF: {e}", exc_info=True)
            raise
