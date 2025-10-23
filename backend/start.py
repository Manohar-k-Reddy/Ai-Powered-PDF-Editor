"""
Cross-platform startup script for ScanScribe Backend
Usage: python start.py [--dev|--prod]
"""
import sys
import os
import uvicorn

def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "--dev"
    
    if mode == "--dev":
        print("Starting ScanScribe Backend (Development Mode)...")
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
