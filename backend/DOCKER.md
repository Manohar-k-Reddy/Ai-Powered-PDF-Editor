# Docker Build and Run Instructions

## Building the Docker Image

From the `backend` directory, run:

```bash
docker build -t scanscribe-backend:latest .
```

## Running the Container Locally

```bash
docker run -p 8000:8000 \
  -e ENVIRONMENT=production \
  -e LOG_LEVEL=INFO \
  scanscribe-backend:latest
```

## Running with Volume Mounts (for persistent sessions)

```bash
docker run -p 8000:8000 \
  -v $(pwd)/sessions:/app/sessions \
  -v $(pwd)/tmp:/app/tmp \
  -e ENVIRONMENT=production \
  -e LOG_LEVEL=INFO \
  scanscribe-backend:latest
```

## Health Check

Once the container is running, verify health:

```bash
curl http://localhost:8000/health
```

Expected response:
```json
{"status": "healthy"}
```

## Environment Variables

The following environment variables can be configured:

- `ENVIRONMENT`: Set to `production` for production deployment
- `LOG_LEVEL`: Logging level (DEBUG, INFO, WARNING, ERROR)
- `MAX_WORKERS`: Number of Gunicorn workers (default: 3)

## Multi-Stage Build Benefits

This Dockerfile uses a multi-stage build approach:

1. **Builder Stage**: Installs build dependencies (gcc, g++) and compiles Python packages
2. **Runtime Stage**: Contains only the compiled packages and application code

Benefits:
- Smaller final image size (no build tools in production)
- Improved security (minimal attack surface)
- Faster deployment and startup times

## Security Features

- Runs as non-root user (`appuser`)
- Minimal runtime dependencies
- No build tools in final image
- Health check for container orchestration

## Production Configuration

The container is configured for production with:
- 3 Gunicorn workers with Uvicorn worker class
- 120-second timeout for long-running inpainting operations
- Preload enabled for faster worker startup
- Health check endpoint at `/health`
- Proper logging to stdout/stderr
