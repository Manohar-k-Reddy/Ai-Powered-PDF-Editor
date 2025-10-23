@echo off
echo ========================================
echo ScanScribe Project Setup
echo ========================================
echo.

echo Setting up Backend...
cd backend
echo Creating Python virtual environment...
python -m venv venv
call venv\Scripts\activate.bat
echo Installing Python dependencies...
pip install -r requirements.txt
cd ..
echo Backend setup complete!
echo.

echo Setting up Frontend...
cd frontend
echo Installing Node.js dependencies...
call npm install
cd ..
echo Frontend setup complete!
echo.

echo ========================================
echo Setup Complete!
echo ========================================
echo.
echo To start the backend:
echo   cd backend
echo   venv\Scripts\activate
echo   uvicorn app.main:app --reload
echo.
echo To start the frontend:
echo   cd frontend
echo   npm run dev
echo.
