import uuid
import json
import logging
import aiofiles
from pathlib import Path
from typing import List
from fastapi import APIRouter, UploadFile, File, HTTPException, status
from PIL import Image

from app.models.upload_response import UploadResponse
from app.models.page_info import PageInfo
from app.models.error_response import ErrorResponse
from app.services.session_manager import SessionManager
from app.services.pdf_processor import PDFProcessor
from app.services.document_registry import DocumentRegistry
from app.utils.file_validator import validate_file_type, validate_file_size

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["upload"])

# Initialize services
session_manager = SessionManager()
pdf_processor = PDFProcessor()
document_registry = DocumentRegistry()


@router.post(
    "/upload",
    response_model=UploadResponse,
    status_code=status.HTTP_200_OK,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid request"},
        413: {"model": ErrorResponse, "description": "File too large"},
        415: {"model": ErrorResponse, "description": "Unsupported file format"},
    }
)
async def upload_file(file: UploadFile = File(...)) -> UploadResponse:
    """
    Upload and process a PDF or image file.
    
    Accepts PDF, JPG, or PNG files up to 10MB per page.
    Converts PDF pages to images and generates thumbnails.
    
    Args:
        file: Uploaded file (multipart/form-data)
        
    Returns:
        UploadResponse: Session ID, document ID, and page information
        
    Raises:
        HTTPException: 400 for invalid requests, 413 for oversized files,
                      415 for unsupported formats
    """
    logger.info(f"Received upload request: {file.filename}")
    
    try:
        # Validate that a file was provided
        if not file or not file.filename:
            logger.warning("No file provided in upload request")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No file provided. Please upload a PDF, JPG, or PNG file."
            )
        
        # Read file content
        try:
            file_content = await file.read()
        except Exception as e:
            logger.error(f"Error reading file content: {e}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unable to read file content. The file may be corrupted."
            )
        
        file_size = len(file_content)
        
        # Validate that file is not empty
        if file_size == 0:
            logger.warning(f"Empty file uploaded: {file.filename}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The uploaded file is empty. Please upload a valid file."
            )
        
        # Validate file type using magic number
        is_valid_type, file_type, type_error = validate_file_type(
            file_content[:32],  # Read first 32 bytes for magic number check
            file.filename
        )
        
        if not is_valid_type:
            logger.warning(f"Invalid file type: {file.filename}")
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=type_error
            )
        
        # Validate file size
        is_valid_size, size_error = validate_file_size(file_size, file_type)
        
        if not is_valid_size:
            logger.warning(f"File size exceeded: {file.filename} ({file_size} bytes)")
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=size_error
            )
        
        # Create new session
        session_id = session_manager.create_session()
        document_id = str(uuid.uuid4())
        
        logger.info(f"Created session {session_id} for document {document_id}")
        
        # Save uploaded file to blob storage
        original_filename = Path(file.filename).stem
        file_extension = file_type if file_type != 'jpg' else 'jpg'
        
        session_manager.upload_file_to_session(
            session_id=session_id,
            subdirectory="original",
            filename=f"original.{file_extension}",
            data=file_content
        )
        
        # Save metadata with original filename
        import datetime
        metadata = {
            'original_filename': original_filename,
            'file_type': file_type,
            'uploaded_at': datetime.datetime.now().isoformat()
        }
        metadata_json = json.dumps(metadata).encode('utf-8')
        session_manager.upload_file_to_session(
            session_id=session_id,
            subdirectory="metadata",
            filename="metadata.json",
            data=metadata_json
        )
        
        logger.info(f"Saved uploaded file to blob storage")
        
        # Process file based on type
        pages: List[PageInfo] = []
        
        if file_type == 'pdf':
            # Convert PDF to images
            pages = await process_pdf(
                session_id,
                file_content,
                document_id
            )
        else:
            # Process single image file
            pages = await process_image(
                session_id,
                file_content,
                document_id,
                file_type
            )
        
        # Register document in registry for page serving
        document_registry.register_document(document_id, session_id)
        
        logger.info(
            f"Upload complete: {len(pages)} page(s) processed for document {document_id}"
        )
        
        return UploadResponse(
            session_id=session_id,
            document_id=document_id,
            pages=pages
        )
        
    except HTTPException:
        # Re-raise HTTP exceptions (already have proper status codes and messages)
        raise
    except ValueError as e:
        # Handle validation errors
        logger.error(f"Validation error during upload: {e}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid file data: {str(e)}"
        )
    except IOError as e:
        # Handle file I/O errors
        logger.error(f"File I/O error during upload: {e}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to process file. The file may be corrupted or in an unsupported format."
        )
    except Exception as e:
        # Handle unexpected errors
        logger.error(f"Unexpected error processing upload: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"An error occurred while processing the file. Please try again or contact support if the issue persists."
        )


async def process_pdf(
    session_id: str,
    pdf_content: bytes,
    document_id: str
) -> List[PageInfo]:
    """
    Process PDF file: convert to images and generate thumbnails.
    
    Args:
        session_id: Session UUID
        pdf_content: PDF file content as bytes
        document_id: UUID of the document
        
    Returns:
        List[PageInfo]: Information about converted pages
    """
    import tempfile
    import os
    
    # Create temporary directory for processing
    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)
        pdf_path = temp_path / "original.pdf"
        pages_dir = temp_path / "pages"
        thumbnails_dir = temp_path / "thumbnails"
        pages_dir.mkdir()
        thumbnails_dir.mkdir()
        
        # Write PDF to temp file
        async with aiofiles.open(pdf_path, 'wb') as f:
            await f.write(pdf_content)
        
        # Convert PDF to images
        page_infos = pdf_processor.convert_pdf_to_images(
            pdf_path=str(pdf_path),
            output_dir=str(pages_dir),
            dpi=300
        )
        
        # Generate thumbnails and upload to blob storage
        for page_info in page_infos:
            page_filename = f"page_{page_info.page_number:03d}.png"
            thumb_filename = f"thumb_{page_info.page_number:03d}.png"
            
            page_path = pages_dir / page_filename
            thumb_path = thumbnails_dir / thumb_filename
            
            pdf_processor.generate_thumbnail(
                image_path=str(page_path),
                output_path=str(thumb_path),
                max_width=150
            )
            
            # Upload page and thumbnail to blob storage
            async with aiofiles.open(page_path, 'rb') as f:
                page_data = await f.read()
                session_manager.upload_file_to_session(
                    session_id=session_id,
                    subdirectory="pages",
                    filename=page_filename,
                    data=page_data
                )
            
            async with aiofiles.open(thumb_path, 'rb') as f:
                thumb_data = await f.read()
                session_manager.upload_file_to_session(
                    session_id=session_id,
                    subdirectory="thumbnails",
                    filename=thumb_filename,
                    data=thumb_data
                )
            
            # Update URLs with actual document_id
            page_info.image_url = f"/api/pages/{document_id}/{page_info.page_number}"
            page_info.thumbnail_url = f"/api/thumbnails/{document_id}/{page_info.page_number}"
        
        logger.info(f"Processed PDF: {len(page_infos)} pages converted and uploaded to blob storage")
        return page_infos


async def process_image(
    session_id: str,
    image_content: bytes,
    document_id: str,
    file_type: str
) -> List[PageInfo]:
    """
    Process single image file: save as page and generate thumbnail.
    
    Args:
        session_id: Session UUID
        image_content: Image file content as bytes
        document_id: UUID of the document
        file_type: Type of image (jpg or png)
        
    Returns:
        List[PageInfo]: Information about the single page
    """
    import tempfile
    import io
    
    # Create temporary directory for processing
    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)
        image_path = temp_path / f"original.{file_type}"
        page_filename = "page_001.png"
        thumb_filename = "thumb_001.png"
        page_path = temp_path / page_filename
        thumb_path = temp_path / thumb_filename
        
        # Write image to temp file
        async with aiofiles.open(image_path, 'wb') as f:
            await f.write(image_content)
        
        # Open and save as PNG to ensure consistent format
        img = Image.open(image_path)
        img.save(page_path, "PNG")
        
        # Get image dimensions
        width, height = img.size
        
        # Generate thumbnail
        pdf_processor.generate_thumbnail(
            image_path=str(page_path),
            output_path=str(thumb_path),
            max_width=150
        )
        
        # Upload page and thumbnail to blob storage
        async with aiofiles.open(page_path, 'rb') as f:
            page_data = await f.read()
            session_manager.upload_file_to_session(
                session_id=session_id,
                subdirectory="pages",
                filename=page_filename,
                data=page_data
            )
        
        async with aiofiles.open(thumb_path, 'rb') as f:
            thumb_data = await f.read()
            session_manager.upload_file_to_session(
                session_id=session_id,
                subdirectory="thumbnails",
                filename=thumb_filename,
                data=thumb_data
            )
        
        # Create PageInfo (images uploaded directly are not scanned documents)
        page_info = PageInfo(
            page_number=1,
            image_url=f"/api/pages/{document_id}/1",
            thumbnail_url=f"/api/thumbnails/{document_id}/1",
            width=width,
            height=height,
            is_scanned=False
        )
        
        logger.info(f"Processed image: {width}x{height}px and uploaded to blob storage")
        return [page_info]
