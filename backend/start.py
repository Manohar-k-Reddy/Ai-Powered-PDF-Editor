"""
Cross-platform startup script for ScanScribe Backend
Usage: python start.py [--dev|--prod]
"""
import sys
import os
from pathlib import Path


def load_dotenv():
    """Load environment variables from .env file if it exists."""
    env_file = Path(__file__).parent / '.env'
    if env_file.exists():
        print(f"Loading environment from {env_file}")
        with open(env_file) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#') and '=' in line:
                    key, value = line.split('=', 1)
                    os.environ.setdefault(key.strip(), value.strip())


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "--dev"
    
    # Load .env file BEFORE importing uvicorn/app
    load_dotenv()
    
    # Import uvicorn AFTER loading env vars
    import uvicorn
    
    if mode == "--dev":
        # Set development environment
        os.environ.setdefault('ENVIRONMENT', 'development')
        print("=" * 50)
        print("  ScanScribe Backend - DEVELOPMENT Mode")
        print("  Storage: Local file system (backend/tmp/sessions/)")
        print("=" * 50)
        uvicorn.run(
            "app.main:app",
            host="0.0.0.0",
            port=8000,
            reload=True,
            log_level="info"
        )
    elif mode == "--prod":
        print("Starting ScanScribe Backend (Production Mode)...")
        uvicorn.run(
            "app.main:app",
            host="0.0.0.0",
            port=8000,
            workers=4,
            log_level="warning"
        )
    else:
        print("Usage: python start.py [--dev|--prod]")
        sys.exit(1)

if __name__ == "__main__":
    main()
