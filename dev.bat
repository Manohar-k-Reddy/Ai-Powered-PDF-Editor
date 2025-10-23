@echo off
REM Start both backend and frontend in development mode
echo ========================================
echo Starting ScanScribe Development Environment
echo ========================================
echo.

echo This will start both backend and frontend servers.
echo.
echo Backend will run on: http://localhost:8000
echo Frontend will run on: http://localhost:5173
echo.
echo Press Ctrl+C to stop both servers.
echo.

REM Start backend in a new window
start "ScanScribe Backend" cmd /k "cd backend && call venv\Scripts\activate.bat && python start.py --dev"

REM Wait a moment for backend to start
timeout /t 3 /nobreak > nul

REM Start frontend in a new window
start "ScanScribe Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo Both servers are starting in separate windows...
echo.
