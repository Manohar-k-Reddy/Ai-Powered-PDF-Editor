@echo off
REM Development startup script for ScanScribe Backend
echo Starting ScanScribe Backend (Development Mode)...
echo.

REM Activate virtual environment
call venv\Scripts\activate.bat

REM Start Uvicorn with hot reload
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
