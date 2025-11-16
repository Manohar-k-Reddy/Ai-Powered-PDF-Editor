import asyncio
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Optional

import psutil
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import HTTPException

from app.services.session_manager import SessionManager
from app.services.service_registry import get_inpainting_service
from app.api.upload import router as upload_router
from app.api.pages import router as pages_router
from app.api.inpaint import router as inpaint_router
from app.api.export import router as export_router
from app.api.session import router as session_router
from app.api.metrics import router as metrics_router
from app.models.error_response import ErrorResponse
from app.utils.logging_config import setup_logging, get_logger
from app.middleware.tracing import request_tracing_middleware
from app.middleware.rate_limiter import rate_limit_middleware
from app.utils.monitoring import setup_monitoring

# Configure structured logging
# Enable JSON formatting and sampling in production
environment = os.getenv("ENVIRONMENT", "development")
enable_sampling = environment == "production"
sample_rate = 0.1  # 10% sampling in production

setup_logging(
    log_level=os.getenv("LOG_LEVEL", "INFO"),
    enable_sampling=enable_sampling,
    sample_rate=sample_rate,
    use_json=True
)

logger = get_logger(__name__)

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
    
    # Startup: Initialize Azure Monitor integration
    logger.info("Initializing Azure Monitor integration...")
    monitoring_enabled = setup_monitoring()
    if monitoring_enabled:
        logger.info("✓ Azure Monitor integration enabled")
    else:
        logger.info("Azure Monitor integration disabled (no instrumentation key)")
    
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


# Rate limiting middleware (must be added before CORS and tracing)
app.middleware("http")(rate_limit_middleware)

# Request tracing middleware (must be added before CORS)
app.middleware("http")(request_tracing_middleware)

# Configure CORS based on environment
if environment == 'production':
    # Production: Only allow production frontend domains
    allowed_origins_str = os.getenv('CORS_ORIGINS', '')
    if not allowed_origins_str:
        raise ValueError("CORS_ORIGINS must be set in production")
    
    allowed_origins = [origin.strip() for origin in allowed_origins_str.split(',')]
    
    # Validate no wildcards or localhost in production
    for origin in allowed_origins:
        if '*' in origin:
            raise ValueError("Wildcard CORS origin not allowed in production")
        if 'localhost' in origin or '127.0.0.1' in origin:
            raise ValueError("Localhost origins not allowed in production")
else:
    # Development: Only allow localhost
    allowed_origins = ['http://localhost:5173', 'http://localhost:3000']

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],  # Explicit methods
    allow_headers=["Content-Type", "Authorization"],  # Explicit headers
    max_age=3600,  # Cache preflight for 1 hour
)

logger.info(f"CORS configured for {environment}: {allowed_origins}")

# Register routers
app.include_router(upload_router)
app.include_router(pages_router)
app.include_router(inpaint_router)
app.include_router(export_router)
app.include_router(session_router)
app.include_router(metrics_router)

@app.get("/")
async def root():
    return {"message": "ScanScribe API is running"}

@app.get("/health")
async def health_check():
    """
    Basic health check endpoint.
    
    Returns a simple health status with timestamp.
    Used by container orchestration for liveness probes.
    """
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat()
    }

@app.get("/ready")
async def readiness_check():
    """
    Comprehensive readiness check endpoint.
    
    Checks if the service is ready to handle requests by verifying:
    - Inpainting model is loaded
    - Memory usage is acceptable (<90%)
    - Disk usage is acceptable (<90%)
    
    Returns:
        200 OK if ready with detailed status
        503 Service Unavailable if not ready
    """
    checks = {
        "timestamp": datetime.now().isoformat(),
        "ready": True,
        "checks": {}
    }
    
    # Check if inpainting model is loaded
    inpainting_service = get_inpainting_service()
    model_loaded = False
    if inpainting_service is not None:
        model_loaded = getattr(inpainting_service, 'model_loaded', False)
    
    checks["checks"]["inpainting_model"] = {
        "status": "ok" if model_loaded else "unavailable",
        "loaded": model_loaded
    }
    
    if not model_loaded:
        checks["ready"] = False
        logger.warning("Readiness check failed: Inpainting model not loaded")
    
    # Check memory usage
    try:
        memory = psutil.virtual_memory()
        memory_percent = memory.percent
        memory_status = "ok" if memory_percent < 90 else "warning"
        
        checks["checks"]["memory"] = {
            "status": memory_status,
            "percent_used": round(memory_percent, 2),
            "available_mb": round(memory.available / (1024 * 1024), 2),
            "total_mb": round(memory.total / (1024 * 1024), 2)
        }
        
        if memory_percent >= 90:
            logger.warning(f"High memory usage: {memory_percent:.2f}%")
            checks["ready"] = False
    except Exception as e:
        logger.error(f"Failed to check memory usage: {e}")
        checks["checks"]["memory"] = {
            "status": "error",
            "error": str(e)
        }
        checks["ready"] = False
    
    # Check disk usage
    try:
        disk = psutil.disk_usage('/')
        disk_percent = disk.percent
        disk_status = "ok" if disk_percent < 90 else "warning"
        
        checks["checks"]["disk"] = {
            "status": disk_status,
            "percent_used": round(disk_percent, 2),
            "free_gb": round(disk.free / (1024 * 1024 * 1024), 2),
            "total_gb": round(disk.total / (1024 * 1024 * 1024), 2)
        }
        
        if disk_percent >= 90:
            logger.warning(f"High disk usage: {disk_percent:.2f}%")
            checks["ready"] = False
    except Exception as e:
        logger.error(f"Failed to check disk usage: {e}")
        checks["checks"]["disk"] = {
            "status": "error",
            "error": str(e)
        }
        checks["ready"] = False
    
    # Return appropriate status code
    if checks["ready"]:
        return JSONResponse(status_code=status.HTTP_200_OK, content=checks)
    else:
        return JSONResponse(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, content=checks)
