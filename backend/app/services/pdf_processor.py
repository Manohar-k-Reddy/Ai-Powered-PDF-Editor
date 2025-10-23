import logging
from pathlib import Path
from typing import List
import fitz  # PyMuPDF
from PIL import Image

from app.models.page_info import PageInfo

logger = logging.getLogger(__name__)


class PDFProcessor:
    """Handles PDF to image conversion, thumbnail generation, and PDF compilation."""
    
    def __init__(self):
        """Initialize PDFProcessor."""
        logger.info("PDFProcessor initialized")
    
    def convert_pdf_to_images(
        self,
        pdf_path: str,
        output_dir: str,
        dpi: int = 300
    ) -> List[PageInfo]:
        """
        Convert PDF pages to PNG images at specified DPI.
        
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
            
            # Calculate zoom factor for desired DPI (72 is default PDF DPI)
            zoom = dpi / 72.0
            matrix = fitz.Matrix(zoom, zoom)
            
            for page_num in range(len(doc)):
                page = doc[page_num]
                
                # Render page to pixmap at specified DPI
                pix = page.get_pixmap(matrix=matrix)
                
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
                    height=pix.height
                )
                page_infos.append(page_info)
                
                logger.debug(
                    f"Converted page {page_num + 1}: {pix.width}x{pix.height}px"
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
        original_filename: str
    ) -> str:
        """
        Compile edited images back into PDF.
        
        Args:
            image_paths: List of paths to PNG images (in page order)
            output_path: Directory to save the output PDF
            original_filename: Original PDF filename (without extension)
            
        Returns:
            str: Path to the compiled PDF file
        """
        output_path = Path(output_path)
        output_path.mkdir(parents=True, exist_ok=True)
        
        # Create output filename with "_edited" suffix
        output_filename = f"{original_filename}_edited.pdf"
        pdf_path = output_path / output_filename
        
        try:
            # Create new PDF document
            doc = fitz.open()
            
            logger.info(f"Compiling {len(image_paths)} images to PDF")
            
            for idx, image_path in enumerate(image_paths):
                image_path = Path(image_path)
                
                if not image_path.exists():
                    logger.warning(f"Image not found: {image_path}")
                    continue
                
                # Open image to get dimensions
                img = Image.open(image_path)
                img_width, img_height = img.size
                
                # Create a new page with the same dimensions as the image
                # PyMuPDF uses points (1/72 inch), convert from pixels at 300 DPI
                page_width = img_width * 72 / 300
                page_height = img_height * 72 / 300
                
                page = doc.new_page(width=page_width, height=page_height)
                
                # Insert image to fill the entire page
                page.insert_image(
                    fitz.Rect(0, 0, page_width, page_height),
                    filename=str(image_path)
                )
                
                logger.debug(f"Added page {idx + 1}: {image_path.name}")
            
            # Save PDF
            doc.save(pdf_path)
            doc.close()
            
            logger.info(f"Successfully compiled PDF: {pdf_path}")
            
            return str(pdf_path)
            
        except Exception as e:
            logger.error(f"Error compiling images to PDF: {e}", exc_info=True)
            raise
