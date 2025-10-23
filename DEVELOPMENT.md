# ScanScribe Development Guide

## Quick Start

### Initial Setup
Run the setup script to install all dependencies:
```bash
setup.bat
```

### Development Mode

#### Start Both Servers (Recommended)
```bash
dev.bat
```
This will start both backend and frontend in separate windows:
- Backend: http://localhost:8000
- Frontend: http://localhost:5173

#### Start Backend Only
```bash
cd backend
dev.bat
```
Or using Python directly:
```bash
cd backend
venv\Scripts\activate
python start.py --dev
```

#### Start Frontend Only
```bash
cd frontend
dev.bat
```
Or using npm:
```bash
cd frontend
npm run dev
```

## Environment Configuration

### Backend Configuration
1. Copy `backend/.env.example` to `backend/.env`
2. Modify values as needed:
   - `HOST`: Server host (default: 0.0.0.0)
   - `PORT`: Server port (default: 8000)
   - `CORS_ORIGINS`: Allowed frontend origins
   - `SESSION_MAX_AGE_HOURS`: Session expiration time
   - `TEMP_DIR`: Temporary file storage location

### Frontend Configuration
1. Copy `frontend/.env.example` to `frontend/.env`
2. Modify values as needed:
   - `VITE_API_BASE_URL`: Backend API URL
   - `VITE_MAX_FILE_SIZE_MB`: Maximum upload file size
   - `VITE_MAX_ZOOM`: Maximum canvas zoom level

## Production Build

### Build Both
```bash
build.bat
```

### Build Backend Only
```bash
cd backend
build.bat
```
Output: `backend/dist/`

### Build Frontend Only
```bash
cd frontend
build.bat
```
Output: `frontend/dist/`

## Running in Production

### Backend
```bash
cd backend/dist
python start.py --prod
```

### Frontend
Serve the `frontend/dist/` folder using any static file server:
```bash
cd frontend
npm run preview
```

## Development Scripts Reference

### Root Level Scripts
- `setup.bat` - Initial project setup (install dependencies)
- `dev.bat` - Start both backend and frontend in development mode
- `build.bat` - Build both backend and frontend for production

### Backend Scripts
- `backend/dev.bat` - Start backend development server
- `backend/build.bat` - Build backend for production
- `backend/start.py` - Cross-platform startup script

### Frontend Scripts
- `frontend/dev.bat` - Start frontend development server
- `frontend/build.bat` - Build frontend for production

### NPM Scripts (Frontend)
- `npm run dev` - Start Vite dev server
- `npm run build` - Build production bundle
- `npm run preview` - Preview production build locally
- `npm run lint` - Run ESLint

## API Documentation

When the backend is running, visit:
- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## Troubleshooting

### Backend won't start
1. Ensure virtual environment is activated
2. Check if port 8000 is already in use
3. Verify all dependencies are installed: `pip install -r requirements.txt`

### Frontend won't start
1. Ensure Node.js is installed (v18+)
2. Check if port 5173 is already in use
3. Verify all dependencies are installed: `npm install`

### CORS errors
1. Check `CORS_ORIGINS` in backend `.env` file
2. Ensure frontend URL is included in allowed origins
3. Restart backend after changing CORS configuration

### File upload fails
1. Check `MAX_FILE_SIZE_MB` configuration
2. Verify `TEMP_DIR` exists and is writable
3. Check available disk space

## Project Structure

```
scanscribe/
├── backend/
│   ├── app/
│   │   ├── api/          # API endpoints
│   │   ├── models/       # Pydantic models
│   │   ├── services/     # Business logic
│   │   └── utils/        # Utility functions
│   ├── venv/             # Python virtual environment
│   ├── requirements.txt  # Python dependencies
│   ├── start.py          # Startup script
│   ├── dev.bat           # Development script
│   └── build.bat         # Build script
├── frontend/
│   ├── src/
│   │   ├── components/   # React components
│   │   ├── contexts/     # React contexts
│   │   ├── hooks/        # Custom hooks
│   │   ├── types/        # TypeScript types
│   │   └── utils/        # Utility functions
│   ├── package.json      # Node dependencies
│   ├── dev.bat           # Development script
│   └── build.bat         # Build script
├── setup.bat             # Initial setup
├── dev.bat               # Start both servers
└── build.bat             # Build both for production
```

## Testing

### Backend Tests
```bash
cd backend
venv\Scripts\activate
pytest tests/ -v
```

### Frontend Tests
```bash
cd frontend
npm run test
```

## Performance Monitoring

### Backend
- Check logs for processing times
- Monitor `/tmp/scanscribe/` directory size
- Track API response times in logs

### Frontend
- Use browser DevTools Performance tab
- Monitor canvas FPS in development mode
- Check Network tab for API call times
