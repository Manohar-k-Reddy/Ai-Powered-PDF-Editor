"""
Structured logging configuration for ScanScribe backend.

Provides JSON-formatted logging with request tracing, log sampling,
and configurable log levels for production environments.
"""

import json
import logging
import os
import random
from datetime import datetime
from typing import Any, Dict


class JSONFormatter(logging.Formatter):
    """
    Custom formatter that outputs logs as JSON.
    
    Includes standard fields: timestamp, level, logger, message, module, function, line
    Optionally includes: exception info, request_id
    """
    
    def format(self, record: logging.LogRecord) -> str:
        """
        Format log record as JSON string.
        
        Args:
            record: Log record to format
            
        Returns:
            JSON-formatted log string
        """
        log_data: Dict[str, Any] = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
        }
        
        # Add exception info if present
        if record.exc_info:
            log_data["exception"] = self.formatException(record.exc_info)
        
        # Add request_id if available in record
        if hasattr(record, "request_id"):
            log_data["request_id"] = record.request_id
        
        # Add any extra fields passed to the logger
        if hasattr(record, "extra_fields"):
            log_data.update(record.extra_fields)
        
        return json.dumps(log_data)


class SamplingFilter(logging.Filter):
    """
    Filter that samples logs at a specified rate.
    
    Useful for reducing log volume in production while maintaining
    visibility into system behavior.
    """
    
    def __init__(self, sample_rate: float = 0.1):
        """
        Initialize sampling filter.
        
        Args:
            sample_rate: Fraction of logs to keep (0.0 to 1.0)
                        Default 0.1 = 10% sampling
        """
        super().__init__()
        self.sample_rate = max(0.0, min(1.0, sample_rate))
    
    def filter(self, record: logging.LogRecord) -> bool:
        """
        Determine if log record should be emitted.
        
        Always allows ERROR and CRITICAL logs through.
        Samples other levels based on sample_rate.
        
        Args:
            record: Log record to filter
            
        Returns:
            True if log should be emitted, False otherwise
        """
        # Always log errors and critical messages
        if record.levelno >= logging.ERROR:
            return True
        
        # Sample other log levels
        return random.random() < self.sample_rate


def setup_logging(
    log_level: str = None,
    enable_sampling: bool = False,
    sample_rate: float = 0.1,
    use_json: bool = True
) -> None:
    """
    Configure application logging with structured JSON output.
    
    Args:
        log_level: Log level (DEBUG, INFO, WARNING, ERROR, CRITICAL)
                  If None, reads from LOG_LEVEL environment variable (default: INFO)
        enable_sampling: Whether to enable log sampling for production
        sample_rate: Fraction of logs to keep when sampling (default: 0.1 = 10%)
        use_json: Whether to use JSON formatting (default: True)
    """
    # Get log level from parameter or environment variable
    if log_level is None:
        log_level = os.getenv("LOG_LEVEL", "INFO").upper()
    
    # Validate log level
    numeric_level = getattr(logging, log_level, logging.INFO)
    
    # Get root logger
    root_logger = logging.getLogger()
    root_logger.setLevel(numeric_level)
    
    # Remove existing handlers
    root_logger.handlers.clear()
    
    # Create console handler
    console_handler = logging.StreamHandler()
    console_handler.setLevel(numeric_level)
    
    # Set formatter
    if use_json:
        formatter = JSONFormatter()
    else:
        formatter = logging.Formatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
        )
    console_handler.setFormatter(formatter)
    
    # Add sampling filter if enabled
    if enable_sampling:
        sampling_filter = SamplingFilter(sample_rate=sample_rate)
        console_handler.addFilter(sampling_filter)
    
    # Add handler to root logger
    root_logger.addHandler(console_handler)
    
    # Log configuration
    root_logger.info(
        f"Logging configured: level={log_level}, json={use_json}, "
        f"sampling={enable_sampling}, sample_rate={sample_rate}"
    )


def get_logger(name: str) -> logging.Logger:
    """
    Get a logger instance with the specified name.
    
    Args:
        name: Logger name (typically __name__)
        
    Returns:
        Logger instance
    """
    return logging.getLogger(name)


def add_request_id_to_log(logger: logging.Logger, request_id: str, message: str, level: int = logging.INFO, **kwargs) -> None:
    """
    Log a message with request_id attached.
    
    Args:
        logger: Logger instance
        request_id: Request ID to attach
        message: Log message
        level: Log level (default: INFO)
        **kwargs: Additional keyword arguments for logger
    """
    extra = kwargs.get("extra", {})
    extra["request_id"] = request_id
    kwargs["extra"] = extra
    
    logger.log(level, message, **kwargs)
