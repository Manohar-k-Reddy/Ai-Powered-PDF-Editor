"""
Configuration management for ScanScribe Backend
Loads settings from environment variables with sensible defaults
"""
import os
from pathlib import Path
from typing import List
from dotenv import load_dotenv

# Load environment variables from .env file if it exists
load_dotenv()


class Settings:
    """Application settings loaded from environment variables"""
    
    # Server Configuration
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))
    
    # CORS Configuration
    CORS_ORIGINS: List[str] = os.getenv(
        "CORS_ORIGINS", 
        "http://localhost:5173,http://localhost:3000"
    ).split(",")
    
    # Session Configuration
    SESSION_MAX_AGE_HOURS: int = int(os.getenv("SESSION_MAX_AGE_HOURS", "24"))
    SESSION_CLEANUP_INTERVAL_MINUTES: int = int(
        os.getenv("SESSION_CLEANUP_INTERVAL_MINUTES", "5")
    )
    
    # File Upload Configuration
    MAX_FILE_SIZE_MB: int = int(os.getenv("MAX_FILE_SIZE_MB", "10"))
    MAX_FILE_SIZE_BYTES: int = MAX_FILE_SIZE_MB * 1024 * 1024
    ALLOWED_FILE_TYPES: List[str] = os.getenv(
        "ALLOWED_FILE_TYPES",
        "pdf,jpg,jpeg,png"
    ).split(",")
    
    # Temporary Storage
    TEMP_DIR: Path = Path(os.getenv("TEMP_DIR", "./tmp/scanscribe"))
    
    # AI Model Configuration
    LAMA_MODEL_PATH: str = os.getenv("LAMA_MODEL_PATH", "./models/lama_model.onnx")
    INPAINTING_TIMEOUT_SECONDS: int = int(
        os.getenv("INPAINTING_TIMEOUT_SECONDS", "10")
    )
    
    # Logging
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    LOG_FORMAT: str = os.getenv("LOG_FORMAT", "json")
    
    @classmethod
    def ensure_directories(cls):
        """Create necessary directories if they don't exist"""
        cls.TEMP_DIR.mkdir(parents=True, exist_ok=True)
        model_dir = Path(cls.LAMA_MODEL_PATH).parent
        model_dir.mkdir(parents=True, exist_ok=True)


# Create global settings instance
settings = Settings()

# Ensure required directories exist
settings.ensure_directories()
