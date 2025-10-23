# ScanScribe Scripts Reference

Quick reference guide for all development and build scripts.

## Root Level Scripts

### setup.bat
**Purpose:** Initial project setup - installs all dependencies  
**Usage:**
```bash
setup.bat
```
**What it does:**
- Creates Python virtual environment in `backend/venv/`
- Installs Python dependencies from `backend/requirements.txt`
- Installs Node.js dependencies in `frontend/`

**When to use:** First time setup or after cloning the repository

---

### dev.bat
**Purpose:** Start both backend and frontend in development mode  
**Usage:**
```bash
dev.bat
```
**What it does:**
- Opens two command windows
- Starts backend on http://localhost:8000 (with hot reload)
- Starts frontend on http://localhost:5173 (with hot reload)

**When to use:** Daily development work

---

### build.bat
**Purpose:** Build both backend and frontend for production  
**Usage:**
```bash
build.bat
```
**What it does:**
- Runs `backend/build.bat`
- Runs `frontend/build.bat`
- Creates distribution files in `backend/dist/` and `frontend/dist/`

**When to use:** Preparing for production deployment

---

## Backend Scripts

### backend/dev.bat
**Purpose:** Start backend only in development mode  
**Usage:**
```bash
cd backend
dev.bat
```
**What it does:**
- Activates Python virtual environment
- Starts Uvicorn with hot reload on port 8000

**When to use:** Working on backend only

---

### backend/start.py
**Purpose:** Cross-platform backend startup script  
**Usage:**
```bash
cd backend
python start.py --dev   # Development mode
python start.py --prod  # Production mode
```
**What it does:**
- `--dev`: Starts with hot reload, single worker, debug logging
- `--prod`: Starts with 4 workers, production logging

**When to use:** 
- Development: Alternative to `dev.bat`
- Production: Recommended startup method

---

### backend/build.bat
**Purpose:** Build backend for production deployment  
**Usage:**
```bash
cd backend
build.bat
```
**What it does:**
- Activates virtual environment
- Installs/updates dependencies
- Runs tests (if available)
- Creates `dist/` directory with:
  - `app/` (application code)
  - `requirements.txt`
  - `start.py`
  - `.env.example`

**When to use:** Preparing backend for production deployment

---

## Frontend Scripts

### frontend/dev.bat
**Purpose:** Start frontend only in development mode  
**Usage:**
```bash
cd frontend
dev.bat
```
**What it does:**
- Starts Vite dev server on port 5173
- Enables hot module replacement (HMR)

**When to use:** Working on frontend only

---

### frontend/build.bat
**Purpose:** Build frontend for production deployment  
**Usage:**
```bash
cd frontend
build.bat
```
**What it does:**
- Installs/updates dependencies
- Runs ESLint
- Compiles TypeScript
- Builds optimized production bundle
- Creates `dist/` directory with:
  - Minified JavaScript
  - Optimized CSS
  - Compressed assets
  - `index.html`

**When to use:** Preparing frontend for production deployment

---

## NPM Scripts (Frontend)

These are defined in `frontend/package.json` and can be run with `npm run <script>`:

### npm run dev
Start Vite development server
```bash
cd frontend
npm run dev
```

### npm run build
Build production bundle
```bash
cd frontend
npm run build
```

### npm run preview
Preview production build locally
```bash
cd frontend
npm run preview
```

### npm run lint
Run ESLint to check code quality
```bash
cd frontend
npm run lint
```

---

## Environment Configuration

### Backend Environment Variables

**File:** `backend/.env`  
**Example:** `backend/.env.example`

Key variables:
- `HOST` - Server host (default: 0.0.0.0)
- `PORT` - Server port (default: 8000)
- `CORS_ORIGINS` - Allowed frontend origins
- `TEMP_DIR` - Temporary file storage location
- `MAX_FILE_SIZE_MB` - Maximum upload file size

**Setup:**
```bash
cd backend
copy .env.example .env
# Edit .env with your settings
```

### Frontend Environment Variables

**File:** `frontend/.env`  
**Example:** `frontend/.env.example`

Key variables:
- `VITE_API_BASE_URL` - Backend API URL
- `VITE_MAX_FILE_SIZE_MB` - Maximum upload file size
- `VITE_MAX_ZOOM` - Maximum canvas zoom level

**Setup:**
```bash
cd frontend
copy .env.example .env
# Edit .env with your settings
```

---

## Common Workflows

### First Time Setup
```bash
# 1. Clone repository
git clone <repository-url>
cd scanscribe

# 2. Run setup
setup.bat

# 3. Configure environment (optional)
cd backend
copy .env.example .env
cd ../frontend
copy .env.example .env
cd ..

# 4. Start development
dev.bat
```

### Daily Development
```bash
# Start both servers
dev.bat

# Or start individually
cd backend && dev.bat
cd frontend && dev.bat
```

### Backend Only Development
```bash
cd backend
dev.bat
# Backend runs on http://localhost:8000
# API docs at http://localhost:8000/docs
```

### Frontend Only Development
```bash
cd frontend
dev.bat
# Frontend runs on http://localhost:5173
```

### Production Build
```bash
# Build both
build.bat

# Or build individually
cd backend && build.bat
cd frontend && build.bat
```

### Production Deployment
```bash
# 1. Build on development machine
build.bat

# 2. Transfer files to server
# backend/dist/ -> /opt/scanscribe/backend/
# frontend/dist/ -> /var/www/scanscribe/

# 3. On server - configure environment
cd /opt/scanscribe/backend
cp .env.example .env
nano .env

# 4. On server - install dependencies
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 5. On server - start backend
python start.py --prod
```

---

## Troubleshooting

### "Command not found" errors
- Ensure Python and Node.js are installed and in PATH
- Restart terminal after installation

### Backend won't start
- Check if port 8000 is already in use
- Verify virtual environment is activated
- Check `backend/.env` configuration

### Frontend won't start
- Check if port 5173 is already in use
- Run `npm install` in frontend directory
- Check `frontend/.env` configuration

### Build fails
- Ensure all dependencies are installed
- Check for TypeScript/ESLint errors
- Verify Python tests pass

### CORS errors
- Update `CORS_ORIGINS` in `backend/.env`
- Restart backend after changing configuration
- Ensure frontend URL matches allowed origins

---

## Script Locations

```
scanscribe/
├── setup.bat              # Initial setup
├── dev.bat                # Start both servers
├── build.bat              # Build both for production
├── backend/
│   ├── dev.bat            # Start backend dev server
│   ├── build.bat          # Build backend
│   ├── start.py           # Backend startup script
│   └── .env.example       # Backend config template
└── frontend/
    ├── dev.bat            # Start frontend dev server
    ├── build.bat          # Build frontend
    └── .env.example       # Frontend config template
```

---

## Additional Resources

- [DEVELOPMENT.md](DEVELOPMENT.md) - Detailed development guide
- [DEPLOYMENT.md](DEPLOYMENT.md) - Production deployment guide
- [README.md](README.md) - Project overview
