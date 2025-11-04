# ScanScribe

AI-powered web-based editor for erasing unwanted content from scanned PDF documents and adding new text with handwritten-style fonts.

## Project Structure

```
scanscribe/
├── backend/          # FastAPI backend
│   ├── app/
│   │   ├── api/      # API endpoints
│   │   ├── models/   # Data models
│   │   ├── services/ # Business logic
│   │   └── main.py   # Application entry point
│   └── requirements.txt
├── frontend/         # React + TypeScript frontend
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── hooks/
│   │   ├── types/
│   │   └── utils/
│   └── package.json
└── .kiro/           # Kiro specs
```

## Quick Start

### Prerequisites

- **Python 3.10+** - [Download Python](https://www.python.org/downloads/)
- **Node.js 18+** - [Download Node.js](https://nodejs.org/)
- **Git** (optional) - For cloning the repository

### Initial Setup (First Time Only)

1. **Clone or download the project:**
   ```bash
   git clone <repository-url>
   cd scanscribe
   ```

2. **Run the setup script:**
   ```bash
   setup.bat
   ```
   
   This will:
   - Create Python virtual environment in `backend/venv/`
   - Install all backend dependencies
   - Install all frontend dependencies

### Running the Project

**Option 1: Start both servers at once (Recommended)**

Open a terminal in the project root and run:
```bash
dev.bat
```

This opens two separate windows:
- **Backend:** http://localhost:8000 (API server with hot reload)
- **Frontend:** http://localhost:5173 (Development server with HMR)

**Option 2: Start servers individually**

In separate terminals:

Backend:
```bash
cd backend
call venv\Scripts\activate
python start.py --dev
```

Frontend:
```bash
cd frontend
npm run dev
```

### Accessing the Application

Once both servers are running:

- **Open your browser:** http://localhost:5173
- **API Documentation:** http://localhost:8000/docs (Swagger UI)
- **Alternative API Docs:** http://localhost:8000/redoc

### Stopping the Servers

Press `Ctrl+C` in each terminal window to stop the servers.

### Production Build

To build for production deployment:
```bash
build.bat
```

Output:
- Backend: `backend/dist/`
- Frontend: `frontend/dist/`

## Development Scripts

### Windows Batch Scripts

- **`setup.bat`** - Initial setup (creates venv, installs dependencies)
- **`dev.bat`** - Start both backend and frontend in development mode
- **`build.bat`** - Build both backend and frontend for production
- **`backend/dev.bat`** - Start backend only
- **`backend/build.bat`** - Build backend only
- **`frontend/dev.bat`** - Start frontend only
- **`frontend/build.bat`** - Build frontend only

### Manual Commands

**Backend:**
```bash
cd backend
python -m venv venv
call venv\Scripts\activate
pip install -r requirements.txt
python start.py --dev    # Development mode
python start.py --prod   # Production mode
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev              # Development mode
npm run build            # Production build
npm run preview          # Preview production build
```

## Troubleshooting

### Setup Issues

**"Python not found"**
- Install Python 3.10+ and ensure it's in your PATH
- Restart your terminal after installation

**"npm not found"**
- Install Node.js 18+ and ensure it's in your PATH
- Restart your terminal after installation

### Runtime Issues

**Backend won't start**
- Ensure port 8000 is not in use
- Check if virtual environment is activated
- Verify dependencies: `pip install -r backend/requirements.txt`

**Frontend won't start**
- Ensure port 5173 is not in use
- Verify dependencies: `cd frontend && npm install`

**"LaMa model not found" warning**
- This is expected if you haven't downloaded the AI model
- All features work except AI-powered inpainting
- To add the model, place `lama_model.onnx` in `backend/models/`

**CORS errors in browser**
- Ensure both backend and frontend are running
- Check that backend is on port 8000 and frontend on port 5173
- Clear browser cache and reload

**Port already in use**
- Backend (8000): `netstat -ano | findstr :8000` then `taskkill /PID <pid> /F`
- Frontend (5173): `netstat -ano | findstr :5173` then `taskkill /PID <pid> /F`

## Features

- Upload PDF, JPG, or PNG documents
- AI-powered content removal using LaMa inpainting
- Add text with handwritten-style fonts
- Multi-page document support
- Zoom and pan canvas
- Undo/redo functionality
- Export edited documents as PDF

## Technology Stack

**Frontend:**
- React 18 + TypeScript
- Konva.js for canvas manipulation
- Vite for build tooling
- Axios for API communication

**Backend:**
- FastAPI (Python)
- PyMuPDF for PDF processing
- Pillow for image manipulation
- ONNX Runtime for AI inference
- LaMa model for inpainting

## Production Deployment

For production deployment instructions, see the comprehensive spec:
- **Requirements:** `.kiro/specs/scanscribe-production-ready/requirements.md`
- **Design:** `.kiro/specs/scanscribe-production-ready/design.md`
- **Tasks:** `.kiro/specs/scanscribe-production-ready/tasks.md`

The production spec covers:
- Azure Container Apps deployment (backend)
- Vercel deployment (frontend)
- Docker containerization
- Performance optimization
- Monitoring and observability
- Cost optimization strategies

## Contributing

This project uses Kiro specs for feature development. See `.kiro/specs/` for active specifications.

## License

Proprietary
