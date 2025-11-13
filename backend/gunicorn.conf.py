# Gunicorn configuration file for ScanScribe Backend
# Production-ready configuration for Azure Container Apps deployment

import multiprocessing
import os

# Server socket
bind = "0.0.0.0:8000"
backlog = 2048

# Worker processes
workers = 3
worker_class = "uvicorn.workers.UvicornWorker"
worker_connections = 1000
max_requests = 1000
max_requests_jitter = 100

# Timeouts
timeout = 120  # 120 seconds for long-running inpainting operations
graceful_timeout = 30  # 30 seconds for graceful shutdown
keepalive = 5  # 5 seconds keepalive

# Logging
accesslog = "-"  # Log to stdout
errorlog = "-"   # Log to stderr
loglevel = os.getenv("LOG_LEVEL", "info").lower()
access_log_format = '%(h)s %(l)s %(u)s %(t)s "%(r)s" %(s)s %(b)s "%(f)s" "%(a)s" %(D)s'

# Process naming
proc_name = "scanscribe-backend"

# Server mechanics
daemon = False
pidfile = None
umask = 0
user = None
group = None
tmp_upload_dir = None

# Preload app for better performance
preload_app = True

# Server hooks
def on_starting(server):
    """Called just before the master process is initialized."""
    server.log.info("Starting ScanScribe Backend with Gunicorn")

def on_reload(server):
    """Called to recycle workers during a reload via SIGHUP."""
    server.log.info("Reloading ScanScribe Backend")

def when_ready(server):
    """Called just after the server is started."""
    server.log.info("ScanScribe Backend is ready to accept connections")

def on_exit(server):
    """Called just before exiting Gunicorn."""
    server.log.info("Shutting down ScanScribe Backend")
