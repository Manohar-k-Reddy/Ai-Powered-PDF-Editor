# Project Structure

## Root Directory

```
scanscribe/
├── backend/          # FastAPI backend service
├── frontend/         # React frontend application
├── docs/             # Documentation
├── .kiro/            # Kiro configuration and specs
├── setup.bat         # Initial setup script
├── dev.bat           # Start both services in dev mode
├── build.bat         # Build both services for production
├── vercel.json       # Vercel deployment configuration
└── azure-container-app.yaml  # Azure Container Apps configuration
```

## Backend Structure

```
backend/
├── app/
│   ├── api/          # API endpoint routes
│   ├── models/       # Data models and schemas
│   ├── services/     # Business logic and AI services
│   └── main.py       # FastAPI application entry point
├── tests/            # Backend tests
├── models/           # AI model files (LaMa ONNX)
├── tmp/              # Temporary file storage
├── sessions/         # Session data storage
├── requirements.txt  # Python dependencies
├── Dockerfile        # Multi-stage Docker build
├── gunicorn.conf.py  # Gunicorn production configuration
├── start.py          # Development/production startup script
├── dev.bat           # Start backend only
└── build.bat         # Build backend only
```

## Frontend Structure

```
frontend/
├── src/
│   ├── components/   # React components
│   ├── contexts/     # React context providers
│   ├── hooks/        # Custom React hooks
│   ├── types/        # TypeScript type definitions
│   ├── utils/        # Utility functions
│   ├── App.tsx       # Main application component
│   └── main.tsx      # Application entry point
├── public/           # Static assets
├── package.json      # Node.js dependencies and scripts
├── tsconfig.json     # TypeScript configuration
├── vite.config.ts    # Vite build configuration
├── dev.bat           # Start frontend only
└── build.bat         # Build frontend only
```

## Documentation

```
docs/
├── DEPLOYMENT.md     # Complete deployment guide
├── MONITORING.md     # Monitoring and observability setup
└── PRE_DEPLOYMENT_CHECKLIST.md  # Pre-deployment verification
```

## Kiro Configuration

```
.kiro/
├── specs/            # Feature specifications
├── steering/         # AI assistant guidance (this directory)
└── settings/         # Kiro settings and MCP configuration
```

## Key Files

- **backend/app/main.py** - FastAPI app initialization, middleware, CORS
- **backend/gunicorn.conf.py** - Production server configuration
- **backend/Dockerfile** - Multi-stage Docker build for production
- **frontend/src/App.tsx** - Main React application component
- **frontend/vite.config.ts** - Build optimization and plugins
- **vercel.json** - Frontend deployment and routing configuration
- **azure-container-app.yaml** - Backend deployment configuration

## Naming Conventions

- **Python**: snake_case for files, functions, variables
- **TypeScript/React**: PascalCase for components, camelCase for functions/variables
- **Files**: kebab-case for config files, PascalCase for React components
- **Batch scripts**: lowercase with .bat extension

## Import Patterns

**Backend:**
- Absolute imports from `app/` root
- Example: `from app.services.pdf_service import PDFService`

**Frontend:**
- Relative imports for local files
- Absolute imports configured via tsconfig paths
- Example: `import { Button } from './components/Button'`
