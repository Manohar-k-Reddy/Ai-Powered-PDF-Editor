import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import HTTPException

from app.services.session_manager import SessionManager
from app.api.upload import router as upload_router
from app.api.pages import router as pages_router
from app.api.inpaint import router as inpaint_router
from app.api.export import router as export_router
from app.api.session import router as session_router
from app.models.error_response import ErrorResponse

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Global session manager instance
session_manager = SessionManager()

# Background task control
cleanup_task = None


async def cleanup_sessions_periodically():
    """Background task that runs session cleanup every 5 minutes."""
    while True:
        try:
            await asyncio.sleep(300)  # 5 minutes
            logger.info("Running periodic session cleanup...")
            sessions_removed = session_manager.cleanup_old_sessions(max_age_hours=24)
            logger.info(f"Periodic cleanup completed: {sessions_removed} sessions removed")
        except Exception as e:
            logger.error(f"Error during periodic cleanup: {e}", exc_info=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application lifespan events."""
    global cleanup_task
    
    # Startup: Start background cleanup task
    logger.info("Starting session cleanup background task...")
    cleanup_task = asyncio.create_task(cleanup_sessions_periodically())
    
    yield
    
    # Shutdown: Cancel background task
    logger.info("Stopping session cleanup background task...")
    if cleanup_task:
        cleanup_task.cancel()
        try:
            await cleanup_task
        except asyncio.CancelledError:
            logger.info("Session cleanup task cancelled successfully")


app = FastAPI(title="ScanScribe API", version="1.0.0", lifespan=lifespan)

# Custom exception handler for HTTPException to return ErrorResponse format
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """
    Custom exception handler to format HTTP exceptions as ErrorResponse.
    
    This ensures consistent error response format across all endpoints.
    """
    error_type_map = {
        status.HTTP_400_BAD_REQUEST: "Bad Request",
        status.HTTP_413_REQUEST_ENTITY_TOO_LARGE: "File Too Large",
        status.HTTP_415_UNSUPPORTED_MEDIA_TYPE: "Unsupported Media Type",
        status.HTTP_500_INTERNAL_SERVER_ERROR: "Internal Server Error",
        status.HTTP_503_SERVICE_UNAVAILABLE: "Service Unavailable",
    }
    
    error_response = ErrorResponse(
        error=error_type_map.get(exc.status_code, "Error"),
        message=exc.detail,
        timestamp=datetime.now()
    )
    
    return JSONResponse(
        status_code=exc.status_code,
        content=error_response.model_dump(mode='json')
    )


# Custom exception handler for all other exceptions
@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    """
    Catch-all exception handler for unexpected errors.
    Logs the full error and returns a generic error response.
    """
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    
    error_response = ErrorResponse(
        error="Internal Server Error",
        message="An unexpected error occurred. Please try again later.",
        timestamp=datetime.now()
    )
    
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=error_response.model_dump(mode='json')
    )


# CORS configuration for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(upload_router)
app.include_router(pages_router)
app.include_router(inpaint_router)
app.include_router(export_router)
app.include_router(session_router)

@app.get("/")
async def root():
    return {"message": "ScanScribe API is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}
