@echo off
REM Production build script for ScanScribe Backend
echo ========================================
echo Building ScanScribe Backend for Production
echo ========================================
echo.

REM Activate virtual environment
call venv\Scripts\activate.bat

echo Checking dependencies...
pip install -r requirements.txt --quiet

echo.
echo Running tests...
python -m pytest tests/ -v

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Build failed: Tests did not pass
    exit /b 1
)

echo.
echo Creating distribution package...
if not exist dist mkdir dist

REM Copy application files
xcopy /E /I /Y app dist\app
copy requirements.txt dist\
copy start.py dist\
copy .env.example dist\

echo.
echo ========================================
echo Build Complete!
echo ========================================
echo.
echo Distribution files are in: dist\
echo.
echo To deploy:
echo   1. Copy dist\ folder to production server
echo   2. Create .env file from .env.example
echo   3. Install dependencies: pip install -r requirements.txt
echo   4. Run: python start.py --prod
echo.
