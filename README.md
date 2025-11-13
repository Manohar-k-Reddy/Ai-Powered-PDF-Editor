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

ScanScribe is designed for production deployment with the backend on Azure Container Apps and the frontend on Vercel. This architecture provides scalability, reliability, and cost-effectiveness.

### Architecture Overview

```mermaid
graph TB
    subgraph "User Layer"
        U[Users/Browsers]
    end
    
    subgraph "Frontend - Vercel"
        V[Vercel CDN]
        F[React Frontend<br/>Static Assets]
    end
    
    subgraph "Backend - Azure Container Apps"
        ACA[Azure Container Apps<br/>Environment]
        subgraph "Container"
            API[FastAPI Backend<br/>2 CPU / 4GB RAM]
            LAMA[LaMa AI Model<br/>Inpainting Service]
        end
        SCALE[Auto-Scaling<br/>1-10 Replicas]
    end
    
    subgraph "Storage & Monitoring"
        STORAGE[Azure Files<br/>Session Storage]
        MONITOR[Azure Monitor<br/>Logs & Metrics]
    end
    
    U -->|HTTPS| V
    V -->|Serves| F
    F -->|API Calls| API
    API -->|Uses| LAMA
    API -->|Stores| STORAGE
    API -->|Sends Telemetry| MONITOR
    SCALE -.->|Manages| API
    
    style U fill:#e1f5ff
    style V fill:#00c7b7
    style F fill:#00c7b7
    style API fill:#0078d4
    style LAMA fill:#0078d4
    style STORAGE fill:#ffd700
    style MONITOR fill:#ffd700
```

### Quick Deployment Guide

#### Prerequisites

- **Azure Account** with active subscription
- **Azure CLI** (v2.50.0+) installed and configured
- **Docker** installed locally
- **Vercel Account** for frontend hosting
- **Vercel CLI** installed (`npm install -g vercel`)

#### Backend Deployment (Azure Container Apps)

1. **Login to Azure and set variables:**
   ```bash
   az login
   az account set --subscription "YOUR_SUBSCRIPTION_ID"
   
   RESOURCE_GROUP="scanscribe-prod-rg"
   LOCATION="eastus"
   ACR_NAME="scanscribeacr"  # Must be globally unique
   APP_NAME="scanscribe-backend"
   ```

2. **Create resources:**
   ```bash
   # Create resource group
   az group create --name $RESOURCE_GROUP --location $LOCATION
   
   # Create Azure Container Registry
   az acr create --resource-group $RESOURCE_GROUP --name $ACR_NAME --sku Basic --admin-enabled true
   
   # Create Container Apps environment
   az containerapp env create --name scanscribe-env --resource-group $RESOURCE_GROUP --location $LOCATION
   ```

3. **Build and push Docker image:**
   ```bash
   # Build in Azure Container Registry (recommended)
   az acr build --registry $ACR_NAME --image scanscribe-backend:latest --file backend/Dockerfile backend/
   ```

4. **Deploy container app:**
   ```bash
   # Get ACR credentials
   ACR_LOGIN_SERVER=$(az acr show --name $ACR_NAME --query loginServer -o tsv)
   ACR_USERNAME=$(az acr credential show --name $ACR_NAME --query username -o tsv)
   ACR_PASSWORD=$(az acr credential show --name $ACR_NAME --query passwords[0].value -o tsv)
   
   # Create container app
   az containerapp create \
     --name $APP_NAME \
     --resource-group $RESOURCE_GROUP \
     --environment scanscribe-env \
     --image $ACR_LOGIN_SERVER/scanscribe-backend:latest \
     --registry-server $ACR_LOGIN_SERVER \
     --registry-username $ACR_USERNAME \
     --registry-password $ACR_PASSWORD \
     --target-port 8000 \
     --ingress external \
     --cpu 2.0 \
     --memory 4Gi \
     --min-replicas 1 \
     --max-replicas 10 \
     --env-vars ENVIRONMENT=production LOG_LEVEL=INFO MAX_WORKERS=3
   
   # Get backend URL
   az containerapp show --name $APP_NAME --resource-group $RESOURCE_GROUP --query properties.configuration.ingress.fqdn -o tsv
   ```

#### Frontend Deployment (Vercel)

1. **Deploy via Vercel CLI:**
   ```bash
   cd frontend
   vercel login
   vercel --prod
   ```

2. **Configure environment variables in Vercel:**
   - Go to Project Settings → Environment Variables
   - Add: `VITE_API_URL=https://YOUR_BACKEND_URL.azurecontainerapps.io`
   - Add: `VITE_ENVIRONMENT=production`

3. **Redeploy to apply environment variables:**
   ```bash
   vercel --prod
   ```

**Alternative:** Connect your Git repository to Vercel for automatic deployments on push.

### Environment Variables

#### Backend (Azure Container Apps)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `ENVIRONMENT` | Yes | `production` | Application environment |
| `LOG_LEVEL` | Yes | `INFO` | Logging level (DEBUG/INFO/WARNING/ERROR) |
| `MAX_WORKERS` | Yes | `3` | Number of Gunicorn workers |
| `CORS_ORIGINS` | Yes | - | Allowed CORS origins (comma-separated) |
| `WORKER_TIMEOUT` | No | `120` | Worker timeout in seconds |
| `SESSION_TIMEOUT` | No | `3600` | Session timeout (1 hour) |

Set environment variables:
```bash
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --set-env-vars NEW_VAR=value
```

#### Frontend (Vercel)

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_API_URL` | Yes | Backend API URL |
| `VITE_ENVIRONMENT` | Yes | Environment name (production/staging) |

### Updating Deployments

**Backend updates:**
```bash
# Build new version
az acr build --registry $ACR_NAME --image scanscribe-backend:latest --file backend/Dockerfile backend/

# Deploy update
az containerapp update --name $APP_NAME --resource-group $RESOURCE_GROUP --image $ACR_LOGIN_SERVER/scanscribe-backend:latest
```

**Frontend updates:**
```bash
cd frontend
vercel --prod
```

Or push to your connected Git repository for automatic deployment.

### Rollback Procedures

**Backend rollback:**
```bash
# List revisions
az containerapp revision list --name $APP_NAME --resource-group $RESOURCE_GROUP --output table

# Activate previous revision
az containerapp revision activate --name PREVIOUS_REVISION_NAME --app $APP_NAME --resource-group $RESOURCE_GROUP
```

**Frontend rollback:**
```bash
vercel rollback
```

Or use Vercel Dashboard → Deployments → Promote previous deployment.

### Monitoring

**Backend monitoring:**
- View logs: `az containerapp logs show --name $APP_NAME --resource-group $RESOURCE_GROUP --follow`
- Health check: `curl https://YOUR_BACKEND_URL/health`
- Metrics endpoint: `https://YOUR_BACKEND_URL/metrics`
- Azure Monitor dashboard for detailed metrics

**Frontend monitoring:**
- Vercel Analytics dashboard for Web Vitals
- Deployment logs in Vercel Dashboard
- Real-time performance metrics

### Cost Estimates

**Azure Container Apps:**
- Single instance (2 CPU, 4GB RAM): ~$88/month
- With auto-scaling (avg 3 replicas): ~$264/month
- Azure Container Registry: ~$5/month

**Vercel:**
- Hobby plan: Free (100GB bandwidth)
- Pro plan: $20/month (1TB bandwidth)

**Total estimated cost:** $93-284/month depending on traffic and scaling.

### Comprehensive Documentation

For detailed deployment instructions, troubleshooting, and advanced configuration:

- **[Deployment Guide](docs/DEPLOYMENT.md)** - Complete step-by-step deployment instructions
- **[Monitoring Setup](docs/MONITORING.md)** - Monitoring, alerts, and observability configuration
- **[Production Spec](.kiro/specs/scanscribe-production-ready/)** - Requirements, design, and implementation tasks

## Troubleshooting

### Common Development Issues

#### "Python not found"
- Install Python 3.10+ from [python.org](https://www.python.org/downloads/)
- Ensure Python is added to your PATH
- Restart terminal after installation

#### "npm not found"
- Install Node.js 18+ from [nodejs.org](https://nodejs.org/)
- Ensure Node.js is added to your PATH
- Restart terminal after installation

#### Backend won't start
```bash
# Check if port 8000 is in use
netstat -ano | findstr :8000

# Kill process if needed
taskkill /PID <pid> /F

# Verify virtual environment is activated
cd backend
call venv\Scripts\activate

# Reinstall dependencies
pip install -r requirements.txt
```

#### Frontend won't start
```bash
# Check if port 5173 is in use
netstat -ano | findstr :5173

# Kill process if needed
taskkill /PID <pid> /F

# Clear cache and reinstall
cd frontend
rmdir /s /q node_modules
del package-lock.json
npm install
```

#### CORS errors in browser
- Ensure both backend (port 8000) and frontend (port 5173) are running
- Clear browser cache and reload
- Check browser console for specific error messages
- Verify backend CORS configuration allows `http://localhost:5173`

#### "LaMa model not found" warning
- This is expected if you haven't downloaded the AI model
- All features work except AI-powered inpainting
- To add the model, place `lama_model.onnx` in `backend/models/`

### Common Production Issues

#### Container app fails to start
```bash
# Check logs for errors
az containerapp logs show --name $APP_NAME --resource-group $RESOURCE_GROUP --tail 100

# Verify image exists
az acr repository show --name $ACR_NAME --repository scanscribe-backend

# Check environment variables
az containerapp show --name $APP_NAME --resource-group $RESOURCE_GROUP --query properties.template.containers[0].env
```

#### High memory usage / OOM errors
```bash
# Increase memory allocation
az containerapp update --name $APP_NAME --resource-group $RESOURCE_GROUP --memory 6Gi

# Check memory metrics
az monitor metrics list --resource $APP_NAME --metric "MemoryUsage"
```

#### CORS errors in production
```bash
# Update CORS origins to include your frontend domain
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --set-env-vars CORS_ORIGINS="https://*.vercel.app,https://your-domain.com"
```

#### Slow response times
```bash
# Scale up replicas
az containerapp update --name $APP_NAME --resource-group $RESOURCE_GROUP --min-replicas 2 --max-replicas 15

# Increase CPU allocation
az containerapp update --name $APP_NAME --resource-group $RESOURCE_GROUP --cpu 4.0
```

#### Health check failures
```bash
# Test health endpoint directly
curl https://YOUR_BACKEND_URL/health
curl https://YOUR_BACKEND_URL/ready

# View health probe configuration
az containerapp show --name $APP_NAME --resource-group $RESOURCE_GROUP --query properties.template.containers[0].probes
```

#### Deployment stuck or failed
```bash
# Check revision status
az containerapp revision list --name $APP_NAME --resource-group $RESOURCE_GROUP --output table

# Restart stuck revision
az containerapp revision restart --name REVISION_NAME --app $APP_NAME --resource-group $RESOURCE_GROUP

# Deactivate and redeploy if needed
az containerapp revision deactivate --name STUCK_REVISION --app $APP_NAME --resource-group $RESOURCE_GROUP
az containerapp update --name $APP_NAME --resource-group $RESOURCE_GROUP --image $ACR_LOGIN_SERVER/scanscribe-backend:latest
```

### Getting Help

**For development issues:**
- Check the [GitHub Issues](https://github.com/your-repo/issues)
- Review the [Kiro specs](.kiro/specs/) for feature documentation

**For deployment issues:**
- Azure Support: https://azure.microsoft.com/support
- Vercel Support: https://vercel.com/support
- Azure CLI Docs: https://docs.microsoft.com/cli/azure
- Container Apps Docs: https://docs.microsoft.com/azure/container-apps

**Community resources:**
- Stack Overflow (tags: `azure-container-apps`, `vercel`, `fastapi`, `react`)
- Azure Community: https://techcommunity.microsoft.com/azure
- Vercel Discord: https://vercel.com/discord

## Contributing

This project uses Kiro specs for feature development. See `.kiro/specs/` for active specifications.

## License

Proprietary
