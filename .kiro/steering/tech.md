# Technology Stack

## Frontend

- **Framework**: React 18 with TypeScript
- **Canvas**: Konva.js for document manipulation
- **Build Tool**: Vite
- **HTTP Client**: Axios
- **Styling**: CSS modules
- **Performance**: Web Vitals monitoring

## Backend

- **Framework**: FastAPI (Python 3.11+)
- **Server**: Gunicorn with Uvicorn workers
- **PDF Processing**: PyMuPDF (fitz)
- **Image Processing**: Pillow
- **AI Model**: LaMa inpainting via ONNX Runtime
- **Monitoring**: Prometheus metrics, OpenCensus Azure integration

## Infrastructure

- **Containerization**: Docker multi-stage builds
- **Frontend Hosting**: Vercel
- **Backend Hosting**: Azure Container Apps
- **Registry**: Azure Container Registry
- **Monitoring**: Azure Monitor, Application Insights

## Build System

### Development Commands

**Full stack (from root):**
- `setup.bat` - Initial setup (creates venv, installs dependencies)
- `dev.bat` - Start both backend and frontend in dev mode
- `build.bat` - Build both for production

**Backend only:**
- `cd backend`
- `call venv\Scripts\activate` - Activate virtual environment
- `python start.py --dev` - Development mode with hot reload
- `python start.py --prod` - Production mode
- `pip install -r requirements.txt` - Install dependencies

**Frontend only:**
- `cd frontend`
- `npm install` - Install dependencies
- `npm run dev` - Development server (port 5173)
- `npm run build` - Production build
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint

### Testing Commands

**Frontend performance:**
- `cd frontend`
- `npm run test:performance` - Run performance tests

### Deployment Commands

**Backend (Azure):**
```bash
# Build and push to ACR
az acr build --registry $ACR_NAME --image scanscribe-backend:latest --file backend/Dockerfile backend/

# Deploy to Container Apps
az containerapp update --name $APP_NAME --resource-group $RESOURCE_GROUP --image $ACR_LOGIN_SERVER/scanscribe-backend:latest
```

**Frontend (Vercel):**
```bash
cd frontend
vercel --prod
```

## Port Configuration

- **Backend**: 8000 (development and production)
- **Frontend**: 5173 (development)
- **Frontend**: Vercel CDN (production)

## Environment Variables

**Backend:**
- `ENVIRONMENT` - production/development
- `LOG_LEVEL` - INFO/DEBUG/WARNING/ERROR
- `MAX_WORKERS` - Number of Gunicorn workers
- `CORS_ORIGINS` - Allowed CORS origins (comma-separated)
- `WORKER_TIMEOUT` - Worker timeout in seconds (default: 120)

**Frontend:**
- `VITE_API_URL` - Backend API URL
- `VITE_ENVIRONMENT` - Environment name
