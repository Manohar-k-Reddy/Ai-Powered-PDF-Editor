# Design Document

## Overview

ScanScribe V1.5 introduces three major enhancement categories: **Realistic Text Rendering** (digital filters that make user-added text visually indistinguishable from scanned documents), **Professional Text Controls** (formatting and alignment features), and **Aggressive Cost Optimization** (scale-to-zero architecture, storage lifecycle management, and container registry migration). Additionally, this version implements comprehensive security hardening across both frontend and backend to protect against common web vulnerabilities.

The design maintains backward compatibility with the existing V1 architecture while adding new capabilities through modular enhancements. The realistic text rendering features are conditionally applied only to scanned documents, preserving normal PDF editing workflows.

## Architecture

### High-Level Component Diagram

```mermaid
graph TB
    subgraph "Frontend - React/Konva"
        UI[User Interface]
        CE[Canvas Editor]
        TF[Text Filters Module]
        WP[Wake-up Ping Service]
        KA[Keep-Alive Service]
        SEC_FE[Security Validator]
    end
    
    subgraph "Backend - FastAPI"
        API[API Gateway]
        RL[Rate Limiter]
        VAL[Input Validator]
        SESS[Session Manager]
        BLOB[Azure Blob Storage]
        LM[Lifecycle Manager]
    end
    
    subgraph "Infrastructure"
        ACA[Azure Container Apps<br/>minReplicas: 0]
        GHCR[GitHub Container Registry]
        MON[Azure Monitor<br/>10% Sampling]
    end
    
    UI --> CE
    CE --> TF
    UI --> WP
    UI --> KA
    UI --> SEC_FE
    
    WP --> API
    KA --> API
    SEC_FE --> API
    
    API --> RL
    RL --> VAL
    VAL --> SESS
    SESS --> BLOB
    BLOB --> LM
    
    ACA --> GHCR
    API --> MON
```

### Document Type Detection

The system must differentiate between scanned documents and normal PDFs to apply realistic text rendering only where appropriate:


**Detection Strategy:**
- Analyze PDF metadata during upload to identify if document originated from a scanner
- Check for scanner-specific metadata fields (e.g., `Producer`, `Creator` containing scanner software names)
- Analyze image characteristics: high noise levels, paper texture, non-uniform backgrounds
- Store `isScanned` boolean flag in document metadata
- Pass flag to frontend via PageInfo response

**Fallback:** If detection is uncertain, default to `isScanned: false` to avoid applying filters to normal PDFs.

## Components and Interfaces

### 1. Realistic Text Rendering System

#### 1.1 Text Filter Module (Frontend)

**Location:** `frontend/src/utils/textFilters.ts` (new file)

**Purpose:** Centralized module for applying digital filters to text nodes on scanned documents.

**Interface:**
```typescript
interface TextFilterConfig {
  isScanned: boolean;
  defaultColor: string;
  blurRadius: number;
  blendMode: string;
}

interface FilteredTextProps {
  fill: string;
  filters?: any[];
  globalCompositeOperation?: string;
}

class TextFilterService {
  // Get default text color based on document type
  getDefaultTextColor(isScanned: boolean): string;
  
  // Apply filters to Konva.Text node
  applyFiltersToTextNode(
    textNode: Konva.Text, 
    isScanned: boolean
  ): void;
  
  // Get filter properties for new text elements
  getFilteredTextProps(isScanned: boolean): FilteredTextProps;
  
  // Remove filters from text node
  removeFilters(textNode: Konva.Text): void;
}
```

**Implementation Details:**
- Default color for scanned documents: `#333333` (dark gray)
- Default color for normal PDFs: `#000000` (pure black)
- Blur filter radius: `0.3` to `0.4` pixels
- Blend mode: `multiply` (allows paper texture to show through)
- Must call `node.cache()` after applying filters for proper rendering

#### 1.2 Canvas Editor Integration

**Modified Component:** `frontend/src/components/CanvasEditor.tsx`

**Changes:**
1. Add `isScanned` prop to component interface
2. Import and instantiate `TextFilterService`
3. Update `textFormatting` default state to use `getDefaultTextColor()`
4. Modify text node creation to apply filters conditionally
5. Update text rendering in `<Text>` components to include filter props

**Key Modifications:**
```typescript
// In CanvasEditor component
const textFilterService = new TextFilterService();

// Update default formatting
const [textFormatting, setTextFormatting] = useState<TextFormatting>({
  fontFamily: "'Caveat', cursive",
  fontSize: 72 * 3,
  color: textFilterService.getDefaultTextColor(page.isScanned), // Dynamic
  // ... other props
});

// In Text component rendering
<Text
  // ... existing props
  fill={textElement.color}
  filters={page.isScanned ? [Konva.Filters.Blur] : undefined}
  blurRadius={page.isScanned ? 0.35 : 0}
  globalCompositeOperation={page.isScanned ? 'multiply' : 'source-over'}
  // ... other props
/>
```



### 2. Professional Text Formatting Controls

#### 2.1 Toolbar Enhancements

**Modified Component:** `frontend/src/components/Toolbar.tsx`

**New UI Elements:**
1. **Formatting Toggle Buttons** (Bold, Italic, Underline)
   - Visual style: Toggle buttons with active state highlighting
   - Position: Below font selector, above color picker
   - Icons: Bold "B", Italic "I", Underlined "U"

2. **Text Alignment Buttons** (Left, Center, Right)
   - Visual style: Icon buttons in horizontal group
   - Position: Below formatting toggles
   - Icons: Standard text alignment icons

**State Management:**
```typescript
interface TextFormatting {
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight: 'normal' | 'bold';        // NEW
  fontStyle: 'normal' | 'italic';       // NEW
  textDecoration: 'none' | 'underline'; // NEW
  align: 'left' | 'center' | 'right';   // NEW
}
```

**Implementation Notes:**
- Bold: Toggle between `fontWeight: 'normal'` and `fontWeight: 'bold'`
- Italic: Toggle between `fontStyle: 'normal'` and `fontStyle: 'italic'`
- Underline: Toggle between `textDecoration: 'none'` and `textDecoration: 'underline'`
- Alignment requires adjusting both `align` property and text node positioning



### 3. User Feedback System

#### 3.1 Feedback Button Component

**New Component:** `frontend/src/components/FeedbackButton.tsx`

**Design:**
- Fixed position: `bottom-right` corner with 20px margin
- Z-index: High enough to float above canvas but below modals
- Visual style: Small circular button with speech bubble icon or "Feedback" text
- Hover effect: Slight scale animation and tooltip
- Mobile: Slightly larger touch target (48x48px minimum)

**Implementation:**
```typescript
interface FeedbackButtonProps {
  feedbackEmail?: string;
  feedbackFormUrl?: string;
}

const FeedbackButton: React.FC<FeedbackButtonProps> = ({
  feedbackEmail = 'feedback@scanscribe.app',
  feedbackFormUrl
}) => {
  const handleClick = () => {
    if (feedbackFormUrl) {
      window.open(feedbackFormUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = `mailto:${feedbackEmail}?subject=ScanScribe Feedback`;
    }
  };
  
  return (
    <button 
      className="feedback-button"
      onClick={handleClick}
      aria-label="Send feedback"
    >
      {/* Icon or text */}
    </button>
  );
};
```

**CSS:**
```css
.feedback-button {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 900;
  /* Styling */
}
```

**Integration:** Add to `App.tsx` as a persistent component that renders on all pages.



### 4. Scale-to-Zero Cost Optimization

#### 4.1 Azure Container Apps Configuration

**Infrastructure Changes:**

**File:** `azure-container-app.yaml` or deployment script

```yaml
properties:
  configuration:
    activeRevisionsMode: Single
    ingress:
      external: true
      targetPort: 8000
  template:
    scale:
      minReplicas: 0              # NEW: Enable scale-to-zero
      maxReplicas: 10
      rules:
        - name: http-scaling
          http:
            metadata:
              concurrentRequests: "10"
    containers:
      - name: scanscribe-backend
        image: ghcr.io/{username}/scanscribe-backend:latest
        resources:
          cpu: 2.0
          memory: 4Gi
        env:
          - name: SCALE_DOWN_TIMEOUT
            value: "600"          # 10 minutes
```

**Behavior:**
- When no requests for 10 minutes → scale to 0 replicas
- First request after scale-down → cold start (15-60 seconds)
- Subsequent requests → normal response time

#### 4.2 Wake-up Ping Service (Frontend)

**New Service:** `frontend/src/services/wakeupService.ts`

**Purpose:** Preemptively start backend cold start while user is uploading/selecting PDF.

**Implementation:**
```typescript
class WakeupService {
  private wakeupCalled: boolean = false;
  
  // Call immediately on app load
  async sendWakeupPing(): Promise<void> {
    if (this.wakeupCalled) return;
    
    this.wakeupCalled = true;
    
    try {
      // Fire-and-forget request
      fetch(`${API_URL}/health`, {
        method: 'GET',
        mode: 'no-cors', // Don't wait for response
      }).catch(() => {
        // Silently ignore errors
      });
      
      console.log('[WakeupService] Wake-up ping sent');
    } catch (error) {
      // Silently ignore
    }
  }
}

export const wakeupService = new WakeupService();
```

**Integration in App.tsx:**
```typescript
useEffect(() => {
  // Send wake-up ping on app load
  wakeupService.sendWakeupPing();
}, []); // Run once on mount
```

**User Experience:**
- User opens app → wake-up ping sent immediately
- User selects/uploads PDF (takes 5-30 seconds) → backend warms up in parallel
- User clicks "Upload" → backend is already warm, no perceived delay

#### 4.3 Keep-Alive Ping Service (Frontend)

**New Service:** `frontend/src/services/keepAliveService.ts`

**Purpose:** Prevent backend from scaling down while user is actively editing.

**Implementation:**
```typescript
class KeepAliveService {
  private intervalId: number | null = null;
  private readonly PING_INTERVAL = 7 * 60 * 1000; // 7 minutes
  
  start(): void {
    if (this.intervalId) return;
    
    // Send initial ping
    this.sendPing();
    
    // Set up interval
    this.intervalId = window.setInterval(() => {
      // Only ping if tab is visible
      if (document.visibilityState === 'visible') {
        this.sendPing();
      }
    }, this.PING_INTERVAL);
    
    // Listen for visibility changes
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }
  
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
  
  private async sendPing(): Promise<void> {
    try {
      await fetch(`${API_URL}/health`, {
        method: 'GET',
      });
      console.log('[KeepAliveService] Keep-alive ping sent');
    } catch (error) {
      // Silently ignore errors
    }
  }
  
  private handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      console.log('[KeepAliveService] Tab visible, resuming pings');
    } else {
      console.log('[KeepAliveService] Tab hidden, pings paused');
    }
  };
}

export const keepAliveService = new KeepAliveService();
```

**Integration in App.tsx:**
```typescript
useEffect(() => {
  if (document) {
    // Start keep-alive when document is loaded
    keepAliveService.start();
  }
  
  return () => {
    // Stop keep-alive on unmount
    keepAliveService.stop();
  };
}, [document]);
```

**Behavior:**
- Pings every 7 minutes (3 minutes before 10-minute timeout)
- Pauses when tab is hidden (saves unnecessary requests)
- Resumes when tab becomes visible
- Automatically stops when user closes app



### 5. Storage Cost Optimization

#### 5.1 Azure Blob Storage Migration

**Current State:** Using Azure Files (more expensive, not optimized for temporary storage)

**Target State:** Azure Blob Storage with lifecycle management

**Changes Required:**

**Backend Configuration:**
```python
# backend/app/services/storage_service.py (new file)

from azure.storage.blob import BlobServiceClient, BlobClient
from azure.core.exceptions import ResourceNotFoundError
import os

class BlobStorageService:
    def __init__(self):
        connection_string = os.getenv('AZURE_STORAGE_CONNECTION_STRING')
        self.blob_service_client = BlobServiceClient.from_connection_string(
            connection_string
        )
        self.container_name = 'sessions'
        self._ensure_container_exists()
    
    def _ensure_container_exists(self):
        try:
            self.blob_service_client.create_container(self.container_name)
        except Exception:
            pass  # Container already exists
    
    def upload_file(self, session_id: str, file_path: str, data: bytes):
        blob_path = f"sessions/{session_id}/{file_path}"
        blob_client = self.blob_service_client.get_blob_client(
            container=self.container_name,
            blob=blob_path
        )
        blob_client.upload_blob(data, overwrite=True)
    
    def download_file(self, session_id: str, file_path: str) -> bytes:
        blob_path = f"sessions/{session_id}/{file_path}"
        blob_client = self.blob_service_client.get_blob_client(
            container=self.container_name,
            blob=blob_path
        )
        return blob_client.download_blob().readall()
    
    def delete_session(self, session_id: str):
        # Delete all blobs with session prefix
        blobs = self.blob_service_client.get_container_client(
            self.container_name
        ).list_blobs(name_starts_with=f"sessions/{session_id}/")
        
        for blob in blobs:
            self.blob_service_client.get_blob_client(
                container=self.container_name,
                blob=blob.name
            ).delete_blob()
```

**Session Manager Updates:**
```python
# backend/app/services/session_manager.py

class SessionManager:
    def __init__(self):
        self.storage = BlobStorageService()  # Use blob storage
        # ... rest of initialization
```

#### 5.2 Lifecycle Management Policy

**Azure Portal Configuration:**
1. Navigate to Storage Account → Lifecycle Management
2. Add rule: "Delete old session files"
3. Configuration:
   - Rule name: `delete-old-sessions`
   - Blob type: Block blobs
   - Blob subtype: Base blobs
   - Filter: Prefix = `sessions/`
   - Condition: Last modified > 48 hours ago
   - Action: Delete blob

**Terraform/ARM Template:**
```json
{
  "properties": {
    "policy": {
      "rules": [
        {
          "enabled": true,
          "name": "delete-old-sessions",
          "type": "Lifecycle",
          "definition": {
            "filters": {
              "blobTypes": ["blockBlob"],
              "prefixMatch": ["sessions/"]
            },
            "actions": {
              "baseBlob": {
                "delete": {
                  "daysAfterModificationGreaterThan": 2
                }
              }
            }
          }
        }
      ]
    }
  }
}
```

**Benefits:**
- Automatic cleanup (no manual intervention)
- Stays within 5GB free tier
- Reduces storage costs to $0 for typical usage



### 6. Monitoring Cost Optimization

#### 6.1 Log Sampling Implementation

**Modified File:** `backend/app/utils/logging_config.py`

**Current Implementation:**
```python
def setup_logging(
    log_level: str = "INFO",
    enable_sampling: bool = False,
    sample_rate: float = 0.1,
    use_json: bool = True
):
    # ... existing code
```

**Enhanced Implementation:**
```python
import random
from opencensus.trace import config_integration
from opencensus.ext.azure.log_exporter import AzureLogHandler

class SamplingFilter(logging.Filter):
    """Filter that samples log records based on configured rate."""
    
    def __init__(self, sample_rate: float = 0.1):
        super().__init__()
        self.sample_rate = sample_rate
    
    def filter(self, record: logging.LogRecord) -> bool:
        # Always log ERROR and CRITICAL
        if record.levelno >= logging.ERROR:
            return True
        
        # Sample other levels
        return random.random() < self.sample_rate

def setup_logging(
    log_level: str = "INFO",
    enable_sampling: bool = False,
    sample_rate: float = 0.1,
    use_json: bool = True
):
    # ... existing setup code
    
    # Add sampling filter if enabled
    if enable_sampling:
        sampling_filter = SamplingFilter(sample_rate)
        for handler in logger.handlers:
            handler.addFilter(sampling_filter)
        
        logger.info(f"Log sampling enabled: {sample_rate * 100}% sample rate")
```

**Configuration in main.py:**
```python
environment = os.getenv("ENVIRONMENT", "development")
enable_sampling = environment == "production"
sample_rate = 0.1  # 10% sampling in production

setup_logging(
    log_level=os.getenv("LOG_LEVEL", "INFO"),
    enable_sampling=enable_sampling,
    sample_rate=sample_rate,
    use_json=True
)
```

**Expected Impact:**
- Development: 100% of logs (full debugging capability)
- Production: 10% of INFO/DEBUG logs, 100% of ERROR/CRITICAL logs
- Estimated monthly ingestion: ~500MB (well within 5GB free tier)

### 7. Container Registry Migration

#### 7.1 GitHub Container Registry Setup

**GitHub Actions Workflow:** `.github/workflows/docker-publish.yml`

**Current (ACR):**
```yaml
- name: Log in to Azure Container Registry
  uses: docker/login-action@v2
  with:
    registry: ${{ secrets.ACR_LOGIN_SERVER }}
    username: ${{ secrets.ACR_USERNAME }}
    password: ${{ secrets.ACR_PASSWORD }}

- name: Build and push
  uses: docker/build-push-action@v4
  with:
    context: ./backend
    push: true
    tags: ${{ secrets.ACR_LOGIN_SERVER }}/scanscribe-backend:latest
```

**New (GHCR):**
```yaml
- name: Log in to GitHub Container Registry
  uses: docker/login-action@v2
  with:
    registry: ghcr.io
    username: ${{ github.actor }}
    password: ${{ secrets.GITHUB_TOKEN }}

- name: Build and push
  uses: docker/build-push-action@v4
  with:
    context: ./backend
    push: true
    tags: ghcr.io/${{ github.repository_owner }}/scanscribe-backend:latest
```

**Benefits:**
- No additional cost (included with GitHub)
- Automatic authentication via `GITHUB_TOKEN`
- Same performance and reliability

#### 7.2 Azure Container Apps Configuration Update

**Deployment Script Changes:**

**Current:**
```bash
az containerapp create \
  --image $ACR_LOGIN_SERVER/scanscribe-backend:latest \
  --registry-server $ACR_LOGIN_SERVER \
  --registry-username $ACR_USERNAME \
  --registry-password $ACR_PASSWORD
```

**New:**
```bash
# Create GitHub PAT with read:packages scope
# Store as Azure secret: GH_PAT

az containerapp create \
  --image ghcr.io/$GITHUB_USERNAME/scanscribe-backend:latest \
  --registry-server ghcr.io \
  --registry-username $GITHUB_USERNAME \
  --registry-password $GH_PAT
```

**GitHub PAT Setup:**
1. GitHub Settings → Developer settings → Personal access tokens
2. Generate new token (classic)
3. Scopes: `read:packages`
4. Copy token and store in Azure Key Vault or as environment variable



### 8. API Security Hardening

#### 8.1 Rate Limiting Middleware

**New File:** `backend/app/middleware/rate_limiter.py`

**Implementation:**
```python
from fastapi import Request, HTTPException, status
from datetime import datetime, timedelta
from collections import defaultdict
import asyncio

class RateLimiter:
    """
    In-memory rate limiter with sliding window algorithm.
    For production, consider Redis-backed implementation.
    """
    
    def __init__(self, requests_per_window: int = 100, window_seconds: int = 3600):
        self.requests_per_window = requests_per_window
        self.window_seconds = window_seconds
        self.requests = defaultdict(list)
        self.lock = asyncio.Lock()
    
    async def check_rate_limit(self, client_ip: str) -> bool:
        async with self.lock:
            now = datetime.now()
            window_start = now - timedelta(seconds=self.window_seconds)
            
            # Remove old requests outside window
            self.requests[client_ip] = [
                req_time for req_time in self.requests[client_ip]
                if req_time > window_start
            ]
            
            # Check if limit exceeded
            if len(self.requests[client_ip]) >= self.requests_per_window:
                return False
            
            # Add current request
            self.requests[client_ip].append(now)
            return True

rate_limiter = RateLimiter(requests_per_window=100, window_seconds=3600)

async def rate_limit_middleware(request: Request, call_next):
    # Get client IP (handle proxies)
    client_ip = request.headers.get('X-Forwarded-For', request.client.host)
    if ',' in client_ip:
        client_ip = client_ip.split(',')[0].strip()
    
    # Check rate limit
    if not await rate_limiter.check_rate_limit(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please try again later."
        )
    
    response = await call_next(request)
    return response
```

**Integration in main.py:**
```python
from app.middleware.rate_limiter import rate_limit_middleware

app.middleware("http")(rate_limit_middleware)
```

#### 8.2 Enhanced Input Validation

**Modified File:** `backend/app/utils/file_validator.py`

**Enhanced MIME Type Validation:**
```python
import magic  # python-magic library

def validate_file_type_strict(
    file_content: bytes,
    filename: str
) -> tuple[bool, str, str]:
    """
    Strict file type validation using magic numbers and MIME type detection.
    """
    # Check magic number
    mime = magic.from_buffer(file_content, mime=True)
    
    # Allowed MIME types
    allowed_mimes = {
        'application/pdf': 'pdf',
        'image/jpeg': 'jpg',
        'image/png': 'png'
    }
    
    if mime not in allowed_mimes:
        return False, '', f"Unsupported file type: {mime}"
    
    # Verify extension matches MIME type
    file_ext = filename.lower().split('.')[-1]
    expected_ext = allowed_mimes[mime]
    
    if file_ext not in [expected_ext, 'jpeg' if expected_ext == 'jpg' else expected_ext]:
        return False, '', f"File extension mismatch: {file_ext} does not match content type {mime}"
    
    return True, expected_ext, ''
```

**Path Traversal Prevention:**
```python
import re

def validate_session_id(session_id: str) -> bool:
    """
    Validate session ID to prevent path traversal attacks.
    """
    # Must be alphanumeric with hyphens/underscores, 43+ chars (UUID-like)
    pattern = r'^[a-zA-Z0-9_-]{43,}$'
    return bool(re.match(pattern, session_id))

def sanitize_filename(filename: str) -> str:
    """
    Remove potentially dangerous characters from filenames.
    """
    # Remove path separators and special chars
    safe_name = re.sub(r'[^\w\s.-]', '', filename)
    # Remove leading dots (hidden files)
    safe_name = safe_name.lstrip('.')
    return safe_name
```

#### 8.3 Secure CORS Configuration

**Modified File:** `backend/app/main.py`

**Environment-Based CORS:**
```python
import os

# Get environment
environment = os.getenv('ENVIRONMENT', 'development')

# Configure CORS based on environment
if environment == 'production':
    # Production: Only allow production frontend domains
    allowed_origins_str = os.getenv('CORS_ORIGINS', '')
    if not allowed_origins_str:
        raise ValueError("CORS_ORIGINS must be set in production")
    
    allowed_origins = [origin.strip() for origin in allowed_origins_str.split(',')]
    
    # Validate no wildcards or localhost in production
    for origin in allowed_origins:
        if '*' in origin:
            raise ValueError("Wildcard CORS origin not allowed in production")
        if 'localhost' in origin or '127.0.0.1' in origin:
            raise ValueError("Localhost origins not allowed in production")
else:
    # Development: Only allow localhost
    allowed_origins = ['http://localhost:5173', 'http://localhost:3000']

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],  # Explicit methods
    allow_headers=["Content-Type", "Authorization"],  # Explicit headers
    max_age=3600,  # Cache preflight for 1 hour
)

logger.info(f"CORS configured for {environment}: {allowed_origins}")
```

**Environment Configuration:**
```bash
# Development (automatic)
# No CORS_ORIGINS needed - defaults to localhost only

# Production (required)
ENVIRONMENT=production
CORS_ORIGINS=https://scanscribe.vercel.app,https://www.scanscribe.app
```



### 9. Frontend Security Hardening

#### 9.1 Content Security Policy

**New File:** `frontend/src/utils/security.ts`

**CSP Configuration:**
```typescript
export const setupContentSecurityPolicy = (): void => {
  const csp = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'"], // Vite requires unsafe-inline in dev
    'style-src': ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    'font-src': ["'self'", "https://fonts.gstatic.com"],
    'img-src': ["'self'", "data:", "blob:", process.env.VITE_API_URL],
    'connect-src': ["'self'", process.env.VITE_API_URL],
    'frame-ancestors': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"]
  };
  
  const cspString = Object.entries(csp)
    .map(([key, values]) => `${key} ${values.join(' ')}`)
    .join('; ');
  
  const meta = document.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = cspString;
  document.head.appendChild(meta);
};
```

**Integration in main.tsx:**
```typescript
import { setupContentSecurityPolicy } from './utils/security';

// Set up CSP before rendering
if (import.meta.env.PROD) {
  setupContentSecurityPolicy();
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

#### 9.2 Client-Side File Validation

**New File:** `frontend/src/utils/fileValidation.ts`

**Implementation:**
```typescript
export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export const validateFileUpload = (file: File): FileValidationResult => {
  // Check file extension
  const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
  const fileName = file.name.toLowerCase();
  const hasValidExtension = allowedExtensions.some(ext => fileName.endsWith(ext));
  
  if (!hasValidExtension) {
    return {
      valid: false,
      error: 'Invalid file type. Please upload a PDF, JPG, or PNG file.'
    };
  }
  
  // Check file size (50MB limit)
  const maxSize = 50 * 1024 * 1024; // 50MB in bytes
  if (file.size > maxSize) {
    return {
      valid: false,
      error: 'File size exceeds 50MB limit. Please upload a smaller file.'
    };
  }
  
  // Check for empty file
  if (file.size === 0) {
    return {
      valid: false,
      error: 'File is empty. Please upload a valid file.'
    };
  }
  
  return { valid: true };
};

export const sanitizeErrorMessage = (error: any): string => {
  // Never expose raw error messages that might contain system details
  if (error.response?.status === 413) {
    return 'File is too large. Please upload a smaller file.';
  }
  if (error.response?.status === 415) {
    return 'Unsupported file format. Please upload a PDF, JPG, or PNG.';
  }
  if (error.response?.status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (error.response?.status >= 500) {
    return 'Server error. Please try again later.';
  }
  if (!error.response) {
    return 'Network error. Please check your connection.';
  }
  
  // Generic fallback
  return 'An error occurred. Please try again.';
};
```

**Integration in DocumentUpload.tsx:**
```typescript
import { validateFileUpload, sanitizeErrorMessage } from '../utils/fileValidation';

const handleFileSelect = (file: File) => {
  // Validate before upload
  const validation = validateFileUpload(file);
  if (!validation.valid) {
    onError(validation.error!);
    return;
  }
  
  // Proceed with upload
  uploadFile(file);
};
```

#### 9.3 XSS Prevention in Text Rendering

**Konva.Text is inherently safe** from XSS because it renders text as canvas pixels, not HTML. However, we must ensure:

1. **No HTML rendering of user text:**
```typescript
// SAFE: Konva renders as pixels
<Text text={userInput} />

// UNSAFE: Would allow HTML injection
<div dangerouslySetInnerHTML={{ __html: userInput }} />
```

2. **Sanitize text in export metadata:**
```typescript
// When exporting PDF metadata
const sanitizeMetadata = (text: string): string => {
  // Remove control characters and potential script tags
  return text
    .replace(/[<>]/g, '') // Remove angle brackets
    .replace(/[\x00-\x1F\x7F]/g, '') // Remove control characters
    .substring(0, 1000); // Limit length
};
```

### 10. Session Security

#### 10.1 Cryptographically Secure Session IDs

**Modified File:** `backend/app/services/session_manager.py`

**Enhanced Session ID Generation:**
```python
import secrets
import hashlib
from datetime import datetime, timedelta

class SessionManager:
    def create_session(self) -> str:
        # Generate cryptographically secure random bytes
        random_bytes = secrets.token_bytes(32)
        
        # Add timestamp for uniqueness
        timestamp = str(datetime.now().timestamp()).encode()
        
        # Hash to create session ID
        session_id = hashlib.sha256(random_bytes + timestamp).hexdigest()
        
        # Store session metadata
        self.sessions[session_id] = {
            'created_at': datetime.now(),
            'expires_at': datetime.now() + timedelta(hours=2),
            'last_accessed': datetime.now()
        }
        
        return session_id
    
    def validate_session(self, session_id: str) -> bool:
        # Validate format
        if not re.match(r'^[a-f0-9]{64}$', session_id):
            return False
        
        # Check if exists
        if session_id not in self.sessions:
            return False
        
        # Check expiration
        session = self.sessions[session_id]
        if datetime.now() > session['expires_at']:
            self.delete_session(session_id)
            return False
        
        # Update last accessed
        session['last_accessed'] = datetime.now()
        return True
```



## Data Models

### Frontend Type Definitions

**Modified:** `frontend/src/types/editor.ts`

```typescript
export interface TextFormatting {
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight: 'normal' | 'bold';        // NEW
  fontStyle: 'normal' | 'italic';       // NEW
  textDecoration: 'none' | 'underline'; // NEW
  align?: 'left' | 'center' | 'right';  // NEW
}

export interface TextElement {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  color: string;
  rotation: number;
  fontWeight?: 'normal' | 'bold';        // NEW
  fontStyle?: 'normal' | 'italic';       // NEW
  textDecoration?: 'none' | 'underline'; // NEW
  align?: 'left' | 'center' | 'right';   // NEW
}

export interface PageInfo {
  pageNumber: number;
  imageUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  isScanned?: boolean;  // NEW: Indicates if page is from scanned document
}
```

### Backend Data Models

**New:** `backend/app/models/document_metadata.py`

```python
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class DocumentMetadata(BaseModel):
    """Metadata for uploaded documents."""
    original_filename: str
    file_type: str
    uploaded_at: datetime
    is_scanned: bool = False  # NEW: Scanned document flag
    scanner_info: Optional[str] = None  # NEW: Scanner software if detected
    page_count: int
    total_size_bytes: int

class SessionInfo(BaseModel):
    """Session information with security metadata."""
    session_id: str
    created_at: datetime
    expires_at: datetime
    last_accessed: datetime
    document_count: int
    total_storage_bytes: int
```

## Error Handling

### Frontend Error Handling Strategy

**Centralized Error Handler:**
```typescript
// frontend/src/utils/errorHandler.ts

export class AppError extends Error {
  constructor(
    message: string,
    public code: string,
    public userMessage: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const handleApiError = (error: any): AppError => {
  // Log full error for debugging (only in dev)
  if (import.meta.env.DEV) {
    console.error('[API Error]', error);
  }
  
  // Return sanitized error for user
  const userMessage = sanitizeErrorMessage(error);
  const code = error.response?.status?.toString() || 'UNKNOWN';
  
  return new AppError(
    error.message || 'Unknown error',
    code,
    userMessage
  );
};
```

### Backend Error Response Format

**Consistent Error Structure:**
```python
# backend/app/models/error_response.py

from pydantic import BaseModel
from datetime import datetime
from typing import Optional

class ErrorResponse(BaseModel):
    """Standardized error response format."""
    error: str  # Error type (e.g., "Bad Request", "Rate Limit Exceeded")
    message: str  # User-friendly error message
    timestamp: datetime
    request_id: Optional[str] = None  # For tracking in logs
    details: Optional[dict] = None  # Additional context (dev only)
```

## Testing Strategy

### Unit Tests

**Frontend:**
- `textFilters.test.ts`: Test filter application logic
- `fileValidation.test.ts`: Test client-side validation
- `wakeupService.test.ts`: Test wake-up ping behavior
- `keepAliveService.test.ts`: Test keep-alive with visibility API

**Backend:**
- `test_rate_limiter.py`: Test rate limiting logic
- `test_file_validator.py`: Test MIME type validation
- `test_session_manager.py`: Test session security
- `test_storage_service.py`: Test blob storage operations

### Integration Tests

**Critical Paths:**
1. **Realistic Text Rendering:**
   - Upload scanned PDF → verify `isScanned: true`
   - Add text → verify filters applied
   - Export → verify text rendered with filters

2. **Scale-to-Zero:**
   - Wait 10 minutes → verify backend scales to 0
   - Send request → verify cold start completes
   - Verify wake-up ping reduces perceived latency

3. **Rate Limiting:**
   - Send 101 requests in 1 hour → verify 429 response
   - Wait 1 hour → verify rate limit resets

4. **File Validation:**
   - Upload malicious file with fake extension → verify rejection
   - Upload oversized file → verify 413 response

### Performance Tests

**Metrics to Monitor:**
- Text filter application: < 50ms per text node
- Wake-up ping: Fire-and-forget (no blocking)
- Keep-alive ping: < 100ms response time
- Rate limiter overhead: < 5ms per request



## Deployment Strategy

### Phase 1: Infrastructure Setup (Week 1)

1. **Azure Configuration:**
   - Update Container Apps to `minReplicas: 0`
   - Configure blob storage with lifecycle rules
   - Set up GHCR authentication

2. **Monitoring Setup:**
   - Enable 10% log sampling in production
   - Configure Azure Monitor alerts for errors
   - Set up cost monitoring dashboard

### Phase 2: Backend Security (Week 1-2)

1. **Rate Limiting:**
   - Deploy rate limiter middleware
   - Test with load testing tools
   - Monitor for false positives

2. **Input Validation:**
   - Deploy enhanced file validation
   - Add session ID validation
   - Test with malicious inputs

3. **CORS Configuration:**
   - Update allowed origins for production
   - Test cross-origin requests
   - Verify credentials handling

### Phase 3: Frontend Features (Week 2-3)

1. **Realistic Text Rendering:**
   - Implement text filter service
   - Add scanned document detection
   - Test with various scanned PDFs

2. **Text Formatting:**
   - Add toolbar controls
   - Implement alignment logic
   - Test formatting persistence

3. **Feedback Button:**
   - Create component
   - Configure email/form URL
   - Test on mobile and desktop

### Phase 4: Cost Optimization (Week 3-4)

1. **Scale-to-Zero:**
   - Deploy wake-up service
   - Deploy keep-alive service
   - Monitor cold start times

2. **Storage Migration:**
   - Migrate to blob storage
   - Test lifecycle management
   - Verify automatic cleanup

3. **Registry Migration:**
   - Update CI/CD to GHCR
   - Update deployment scripts
   - Verify image pulls

### Phase 5: Testing & Validation (Week 4)

1. **Security Testing:**
   - Penetration testing
   - OWASP Top 10 validation
   - Rate limit stress testing

2. **Performance Testing:**
   - Load testing with scale-to-zero
   - Text rendering performance
   - Export performance with filters

3. **User Acceptance Testing:**
   - Test realistic text rendering
   - Verify formatting controls
   - Test feedback mechanism

## Rollback Plan

### Critical Issues

**If realistic text rendering causes performance issues:**
1. Add feature flag: `ENABLE_TEXT_FILTERS`
2. Disable filters via environment variable
3. Roll back to V1 text rendering

**If scale-to-zero causes unacceptable cold starts:**
1. Set `minReplicas: 1` in Azure
2. Disable wake-up/keep-alive services
3. Accept higher hosting costs temporarily

**If rate limiting blocks legitimate users:**
1. Increase limit to 200 requests/hour
2. Add IP whitelist for known good actors
3. Implement CAPTCHA for borderline cases

**If GHCR has reliability issues:**
1. Revert to ACR temporarily
2. Update deployment scripts
3. Accept $5/month cost until resolved

## Monitoring & Alerts

### Key Metrics

**Performance:**
- Cold start duration (target: < 30s)
- Text filter application time (target: < 50ms)
- API response time (target: < 500ms)

**Cost:**
- Azure Container Apps compute hours
- Blob storage usage (target: < 5GB)
- Azure Monitor log ingestion (target: < 5GB/month)

**Security:**
- Rate limit violations per hour
- Failed authentication attempts
- Malicious file upload attempts

### Alert Thresholds

**Critical:**
- Error rate > 5%
- Cold start > 60s
- Storage > 4.5GB
- Log ingestion > 4.5GB/month

**Warning:**
- Error rate > 2%
- Cold start > 45s
- Storage > 3GB
- Rate limit violations > 100/hour

## Success Criteria

### Functional Requirements

✅ Realistic text rendering applied only to scanned documents
✅ Text formatting controls (bold, italic, underline, alignment) working
✅ Feedback button accessible on all pages
✅ Backend scales to zero after 10 minutes of inactivity
✅ Wake-up ping masks cold start latency
✅ Keep-alive prevents scale-down during active use
✅ Storage automatically cleaned after 48 hours
✅ Logs sampled at 10% in production
✅ Container images hosted on GHCR

### Non-Functional Requirements

✅ Text filters add < 50ms per text node
✅ Cold start perceived latency < 5s (with wake-up ping)
✅ Rate limiter overhead < 5ms per request
✅ Monthly hosting cost < $10 (target: $0)
✅ Storage usage < 5GB
✅ Log ingestion < 5GB/month
✅ No security vulnerabilities in OWASP Top 10

### User Experience

✅ Added text looks natural on scanned documents
✅ Formatting controls are intuitive and responsive
✅ Feedback mechanism is easy to find and use
✅ No perceived latency from scale-to-zero (with wake-up ping)
✅ Error messages are user-friendly and actionable



## Additional Security Recommendations

### Understanding External Ingress

**Your app DOES have external ingress** - this is necessary for it to function as a public web application. External ingress means:
- ✅ Anyone can discover your URL (e.g., `https://scanscribe-backend.azurecontainerapps.io`)
- ✅ Anyone can send HTTP requests to your API
- ⚠️ **This is NOT a vulnerability** - it's required for public web apps
- ⚠️ **The risk is LACK OF PROTECTION** - which we're addressing

### Current Protection Status

**Already Implemented in V1.5 Spec:**
- ✅ Rate limiting (100 requests/hour per IP)
- ✅ Input validation (file type, size, session IDs)
- ✅ Secure CORS (no wildcards in production)
- ✅ Session security (cryptographic IDs, expiration)
- ✅ Content Security Policy (frontend)

**Additional Protections Recommended:**

### 11. Security Headers Middleware

**New File:** `backend/app/middleware/security_headers.py`

**Purpose:** Add comprehensive security headers to all responses.

**Implementation:**
```python
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Add security headers to all responses.
    Protects against clickjacking, MIME sniffing, XSS, and enforces HTTPS.
    """
    
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        
        # Prevent clickjacking attacks
        response.headers['X-Frame-Options'] = 'DENY'
        
        # Prevent MIME type sniffing
        response.headers['X-Content-Type-Options'] = 'nosniff'
        
        # Enable XSS protection (legacy browsers)
        response.headers['X-XSS-Protection'] = '1; mode=block'
        
        # Enforce HTTPS for 1 year (only in production)
        if request.url.scheme == 'https':
            response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
        
        # Referrer policy (don't leak URLs)
        response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        
        # Permissions policy (disable unnecessary features)
        response.headers['Permissions-Policy'] = 'geolocation=(), microphone=(), camera=()'
        
        return response
```

**Integration:**
```python
# backend/app/main.py
from app.middleware.security_headers import SecurityHeadersMiddleware

app.add_middleware(SecurityHeadersMiddleware)
```

### 12. Request Size Limits

**Modified File:** `backend/app/main.py`

**Purpose:** Prevent resource exhaustion from oversized requests.

**Implementation:**
```python
from fastapi import Request, HTTPException, status
from starlette.middleware.base import BaseHTTPMiddleware

class RequestSizeLimitMiddleware(BaseHTTPMiddleware):
    """
    Enforce request size limits to prevent memory exhaustion.
    """
    
    def __init__(self, app, max_upload_size: int = 50 * 1024 * 1024, max_json_size: int = 1024 * 1024):
        super().__init__(app)
        self.max_upload_size = max_upload_size  # 50MB
        self.max_json_size = max_json_size      # 1MB
    
    async def dispatch(self, request: Request, call_next):
        # Check Content-Length header
        content_length = request.headers.get('content-length')
        
        if content_length:
            content_length = int(content_length)
            
            # Different limits for different content types
            content_type = request.headers.get('content-type', '')
            
            if 'multipart/form-data' in content_type:
                # File upload
                if content_length > self.max_upload_size:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"Request body too large. Maximum size: {self.max_upload_size / (1024*1024)}MB"
                    )
            else:
                # JSON or other
                if content_length > self.max_json_size:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"Request body too large. Maximum size: {self.max_json_size / 1024}KB"
                    )
        
        return await call_next(request)

# Add to app
app.add_middleware(RequestSizeLimitMiddleware)
```

### 13. Concurrent Request Limiting

**Enhanced Rate Limiter:**
```python
# backend/app/middleware/rate_limiter.py

class RateLimiter:
    def __init__(
        self,
        requests_per_window: int = 100,
        window_seconds: int = 3600,
        max_concurrent: int = 10  # NEW
    ):
        self.requests_per_window = requests_per_window
        self.window_seconds = window_seconds
        self.max_concurrent = max_concurrent
        self.requests = defaultdict(list)
        self.concurrent = defaultdict(int)  # Track concurrent requests
        self.lock = asyncio.Lock()
    
    async def check_concurrent_limit(self, client_ip: str) -> bool:
        """Check if client has too many concurrent requests."""
        async with self.lock:
            if self.concurrent[client_ip] >= self.max_concurrent:
                return False
            self.concurrent[client_ip] += 1
            return True
    
    async def release_concurrent(self, client_ip: str):
        """Release a concurrent request slot."""
        async with self.lock:
            self.concurrent[client_ip] = max(0, self.concurrent[client_ip] - 1)

async def rate_limit_middleware(request: Request, call_next):
    client_ip = request.headers.get('X-Forwarded-For', request.client.host)
    if ',' in client_ip:
        client_ip = client_ip.split(',')[0].strip()
    
    # Check rate limit
    if not await rate_limiter.check_rate_limit(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please try again later."
        )
    
    # Check concurrent limit
    if not await rate_limiter.check_concurrent_limit(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many concurrent requests. Please wait for previous requests to complete."
        )
    
    try:
        response = await call_next(request)
        return response
    finally:
        # Always release concurrent slot
        await rate_limiter.release_concurrent(client_ip)
```

### 14. Suspicious Activity Detection

**New File:** `backend/app/services/security_monitor.py`

**Purpose:** Detect and log suspicious patterns.

**Implementation:**
```python
from collections import defaultdict
from datetime import datetime, timedelta
import logging

logger = logging.getLogger(__name__)

class SecurityMonitor:
    """
    Monitor for suspicious activity patterns.
    """
    
    def __init__(self):
        self.failed_requests = defaultdict(list)
        self.session_creations = defaultdict(list)
        self.suspicious_ips = set()
    
    def record_failed_request(self, client_ip: str, endpoint: str, reason: str):
        """Record a failed request for pattern detection."""
        now = datetime.now()
        self.failed_requests[client_ip].append({
            'timestamp': now,
            'endpoint': endpoint,
            'reason': reason
        })
        
        # Clean old entries (keep last hour)
        cutoff = now - timedelta(hours=1)
        self.failed_requests[client_ip] = [
            req for req in self.failed_requests[client_ip]
            if req['timestamp'] > cutoff
        ]
        
        # Check for suspicious patterns
        if len(self.failed_requests[client_ip]) > 20:  # 20 failures in 1 hour
            if client_ip not in self.suspicious_ips:
                self.suspicious_ips.add(client_ip)
                logger.warning(
                    f"Suspicious activity detected from IP {client_ip}: "
                    f"{len(self.failed_requests[client_ip])} failed requests in 1 hour"
                )
    
    def record_session_creation(self, client_ip: str):
        """Record session creation for abuse detection."""
        now = datetime.now()
        self.session_creations[client_ip].append(now)
        
        # Clean old entries (keep last 10 minutes)
        cutoff = now - timedelta(minutes=10)
        self.session_creations[client_ip] = [
            ts for ts in self.session_creations[client_ip]
            if ts > cutoff
        ]
        
        # Check for rapid session creation (potential abuse)
        if len(self.session_creations[client_ip]) > 10:  # 10 sessions in 10 minutes
            logger.warning(
                f"Rapid session creation from IP {client_ip}: "
                f"{len(self.session_creations[client_ip])} sessions in 10 minutes"
            )
    
    def is_suspicious(self, client_ip: str) -> bool:
        """Check if IP is flagged as suspicious."""
        return client_ip in self.suspicious_ips

security_monitor = SecurityMonitor()
```

### 15. Optional: IP Allowlist/Blocklist

**For Advanced Protection (if needed):**

**Environment Variables:**
```bash
# Optional: Restrict to specific IPs (comma-separated)
IP_ALLOWLIST=1.2.3.4,5.6.7.8

# Optional: Block specific IPs
IP_BLOCKLIST=10.0.0.1,10.0.0.2

# Optional: Block countries (ISO codes)
GEO_BLOCKLIST=CN,RU,KP
```

**Implementation:**
```python
# backend/app/middleware/ip_filter.py

import os
from fastapi import Request, HTTPException, status

class IPFilterMiddleware:
    """
    Optional IP filtering for advanced security.
    """
    
    def __init__(self):
        allowlist_str = os.getenv('IP_ALLOWLIST', '')
        blocklist_str = os.getenv('IP_BLOCKLIST', '')
        
        self.allowlist = set(allowlist_str.split(',')) if allowlist_str else None
        self.blocklist = set(blocklist_str.split(',')) if blocklist_str else set()
    
    async def __call__(self, request: Request, call_next):
        client_ip = request.headers.get('X-Forwarded-For', request.client.host)
        if ',' in client_ip:
            client_ip = client_ip.split(',')[0].strip()
        
        # Check allowlist (if configured)
        if self.allowlist and client_ip not in self.allowlist:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied"
            )
        
        # Check blocklist
        if client_ip in self.blocklist:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied"
            )
        
        return await call_next(request)
```

### Cost-Effective DDoS Protection

**Azure Container Apps Built-in Protection:**
- ✅ Automatic scaling absorbs traffic spikes
- ✅ Connection limits prevent exhaustion
- ✅ Health probes detect unhealthy instances

**Additional Free/Low-Cost Options:**
1. **Cloudflare Free Tier** (Recommended):
   - Put Cloudflare in front of your Azure backend
   - Free DDoS protection, WAF, rate limiting
   - Caching reduces backend load
   - Setup: Point your domain to Cloudflare, configure proxy

2. **Azure Front Door (Basic):**
   - ~$35/month but includes WAF
   - DDoS protection, geo-filtering, caching
   - Only if budget allows

3. **Rate Limiting + Monitoring (Current Approach):**
   - ✅ Already implemented in spec
   - ✅ Free with Azure Monitor
   - ✅ Sufficient for most use cases

### Recommended Security Checklist

**Before Production Deployment:**
- [ ] Enable HTTPS only (disable HTTP)
- [ ] Configure production CORS origins (no wildcards)
- [ ] Set strong session expiration (2 hours)
- [ ] Enable log sampling (10% in production)
- [ ] Configure Azure Monitor alerts for:
  - Error rate > 5%
  - Rate limit violations > 100/hour
  - Suspicious activity patterns
- [ ] Test rate limiting with load testing tools
- [ ] Verify security headers in production
- [ ] Run OWASP ZAP or similar security scanner
- [ ] Consider Cloudflare for additional DDoS protection

**Ongoing Monitoring:**
- Monitor Azure Container Apps metrics for unusual traffic
- Review logs weekly for suspicious patterns
- Update dependencies monthly for security patches
- Test disaster recovery procedures quarterly



## Port Configuration and Environment Isolation

### Current Issue
Your current CORS configuration allows both development and production origins simultaneously:
```python
# CURRENT (INSECURE)
allow_origins=["http://localhost:5173", "http://localhost:3000"]
```

This means:
- ❌ Production backend accepts requests from localhost (dev machines)
- ❌ No environment isolation
- ❌ Potential for dev/test traffic to hit production

### Recommended Configuration

**Environment-Based CORS:**
```python
# backend/app/main.py

import os

# Get environment
environment = os.getenv("ENVIRONMENT", "development")

# Configure CORS based on environment
if environment == "production":
    # Production: Only allow production frontend
    allowed_origins_str = os.getenv(
        'CORS_ORIGINS',
        'https://scanscribe.vercel.app'  # Your production frontend URL
    )
    allowed_origins = [origin.strip() for origin in allowed_origins_str.split(',')]
    
    # Validate no localhost in production
    if any('localhost' in origin or '127.0.0.1' in origin for origin in allowed_origins):
        raise ValueError("Localhost origins not allowed in production")
    
    logger.info(f"Production CORS origins: {allowed_origins}")
else:
    # Development: Only allow localhost
    allowed_origins = ["http://localhost:5173", "http://localhost:3000"]
    logger.info(f"Development CORS origins: {allowed_origins}")

# Validate no wildcard
if '*' in allowed_origins:
    raise ValueError("Wildcard CORS origin not allowed")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],  # Explicit methods
    allow_headers=["Content-Type", "Authorization"],  # Explicit headers
    max_age=3600,
)
```

### Port Configuration

**Backend (FastAPI):**
- **Internal Port:** 8000 (container listens on this)
- **External Access:** Through Azure Container Apps ingress only
- **Configuration:**
  ```python
  # backend/start.py or uvicorn command
  uvicorn.run(
      "app.main:app",
      host="0.0.0.0",  # Listen on all interfaces (inside container)
      port=8000,       # Internal port
      # ... other config
  )
  ```

**Azure Container Apps Ingress:**
```yaml
properties:
  configuration:
    ingress:
      external: true          # Publicly accessible
      targetPort: 8000        # Routes to container port 8000
      transport: http         # Use HTTP (Azure handles HTTPS termination)
      allowInsecure: false    # Force HTTPS externally
```

**How it works:**
1. User requests: `https://scanscribe-backend.azurecontainerapps.io/api/upload`
2. Azure Container Apps ingress receives on port 443 (HTTPS)
3. Azure terminates TLS/SSL
4. Azure forwards to container on port 8000 (HTTP internally)
5. FastAPI receives request on port 8000
6. Response flows back through Azure (re-encrypted to HTTPS)

**Security Benefits:**
- ✅ Port 8000 is NOT exposed to internet (only accessible within Azure network)
- ✅ Azure handles TLS/SSL termination (automatic certificate management)
- ✅ Azure provides DDoS protection at ingress layer
- ✅ Container doesn't need to manage certificates

### File Size Limit Update

**Current:** 10MB per PDF
**New:** 100MB per PDF

**Changes Required:**

**1. Backend Validation:**
```python
# backend/app/utils/file_validator.py

# Maximum file size for entire PDF (100MB)
MAX_PDF_SIZE = 100 * 1024 * 1024  # 100MB in bytes

# Maximum file size per image (10MB)
MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10MB in bytes

def validate_file_size(file_size: int, file_type: str) -> Tuple[bool, str]:
    """
    Validate file size against limits.
    
    Args:
        file_size: Size of the file in bytes
        file_type: Type of file (pdf, jpg, png)
        
    Returns:
        Tuple[bool, str]: (is_valid, error_message)
    """
    # For images, check against single image limit
    if file_type in ['jpg', 'png']:
        if file_size > MAX_IMAGE_SIZE:
            size_mb = file_size / (1024 * 1024)
            logger.warning(f"Image file size {size_mb:.2f}MB exceeds limit")
            return False, f'Image size ({size_mb:.2f}MB) exceeds 10MB limit'
        return True, ''
    
    # For PDFs, check against PDF limit
    if file_type == 'pdf':
        if file_size > MAX_PDF_SIZE:
            size_mb = file_size / (1024 * 1024)
            logger.warning(f"PDF file size {size_mb:.2f}MB exceeds limit")
            return False, f'PDF size ({size_mb:.2f}MB) exceeds 100MB limit'
        return True, ''
    
    return True, ''
```

**2. Frontend Validation:**
```typescript
// frontend/src/utils/fileValidation.ts

export const validateFileUpload = (file: File): FileValidationResult => {
  // Check file extension
  const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
  const fileName = file.name.toLowerCase();
  const hasValidExtension = allowedExtensions.some(ext => fileName.endsWith(ext));
  
  if (!hasValidExtension) {
    return {
      valid: false,
      error: 'Invalid file type. Please upload a PDF, JPG, or PNG file.'
    };
  }
  
  // Check file size based on type
  const isPDF = fileName.endsWith('.pdf');
  const maxSize = isPDF 
    ? 100 * 1024 * 1024  // 100MB for PDFs
    : 10 * 1024 * 1024;  // 10MB for images
  
  if (file.size > maxSize) {
    const maxSizeMB = maxSize / (1024 * 1024);
    return {
      valid: false,
      error: `File size exceeds ${maxSizeMB}MB limit. Please upload a smaller file.`
    };
  }
  
  // Check for empty file
  if (file.size === 0) {
    return {
      valid: false,
      error: 'File is empty. Please upload a valid file.'
    };
  }
  
  return { valid: true };
};
```

**3. Request Size Middleware:**
```python
# backend/app/middleware/request_size_limit.py

class RequestSizeLimitMiddleware(BaseHTTPMiddleware):
    def __init__(
        self, 
        app, 
        max_upload_size: int = 100 * 1024 * 1024,  # 100MB for uploads
        max_json_size: int = 1024 * 1024            # 1MB for JSON
    ):
        super().__init__(app)
        self.max_upload_size = max_upload_size
        self.max_json_size = max_json_size
```

**4. Azure Container Apps Configuration:**
```yaml
# Ensure Azure allows 100MB requests
properties:
  template:
    containers:
      - name: scanscribe-backend
        resources:
          cpu: 2.0
          memory: 4Gi  # Ensure enough memory for 100MB uploads
```

### Environment Variables Configuration

**Development (.env.development):**
```bash
ENVIRONMENT=development
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
LOG_LEVEL=DEBUG
ENABLE_SAMPLING=false
```

**Production (Azure Container Apps Environment Variables):**
```bash
ENVIRONMENT=production
CORS_ORIGINS=https://scanscribe.vercel.app,https://www.scanscribe.app
LOG_LEVEL=INFO
ENABLE_SAMPLING=true
SAMPLE_RATE=0.1
```

### Deployment Checklist

**Before deploying to production:**
- [ ] Set `ENVIRONMENT=production` in Azure Container Apps
- [ ] Configure `CORS_ORIGINS` with production frontend URL only
- [ ] Verify no localhost origins in production CORS config
- [ ] Set `allowInsecure: false` in Azure Container Apps ingress
- [ ] Test file upload with 100MB PDF
- [ ] Verify CORS blocks requests from localhost
- [ ] Verify HTTPS is enforced (HTTP redirects to HTTPS)
- [ ] Test that port 8000 is not directly accessible from internet



## Bug Fix: Realistic Text Rendering Not Working

### Root Cause Analysis

**Problem:** The `globalCompositeOperation='multiply'` property doesn't work correctly on Konva.Text nodes because:
1. Konva.Text renders text to an internal canvas first
2. The blend mode is applied to that internal canvas, not the final composite
3. Result: Text appears normal instead of blended with background

**Evidence from research:**
- `globalCompositeOperation` works on Shape and Image nodes
- Text nodes need special handling with Groups and caching
- Filters (blur) work, but blend modes don't apply correctly

### Correct Solution: Group + Cache Approach

Instead of applying `globalCompositeOperation` directly to Text nodes, we need to:
1. Wrap each Text node in a Konva.Group
2. Apply filters and blend mode to the Group
3. Cache the Group to force proper rendering

**Implementation:**

```typescript
// WRONG (Current - doesn't work)
<Text
  text="Hello"
  fill="#333333"
  filters={[Konva.Filters.Blur]}
  blurRadius={0.35}
  globalCompositeOperation="multiply"  // ❌ Doesn't work on Text
/>

// CORRECT (New - works properly)
<Group
  globalCompositeOperation="multiply"  // ✅ Works on Group
>
  <Text
    text="Hello"
    fill="#333333"
    filters={[Konva.Filters.Blur]}
    blurRadius={0.35}
    // Cache the text to apply filters
    ref={(node) => {
      if (node) {
        node.cache();
      }
    }}
  />
</Group>
```

### Auto-Match Feature Design

#### 16.1 Document Analysis Service

**New File:** `frontend/src/services/documentAnalyzer.ts`

**Purpose:** Analyze scanned document to detect optimal text rendering settings.

**Implementation:**
```typescript
interface DocumentAnalysis {
  averageTextColor: string;      // Detected text color (e.g., "#2a2a2a")
  paperBrightness: number;        // 0-255 (average background brightness)
  textureIntensity: number;       // 0-1 (how much texture/grain)
  recommendedBlur: number;        // 0-2 (optimal blur radius)
  recommendedOpacity: number;     // 0-1 (optimal text opacity)
}

class DocumentAnalyzer {
  /**
   * Analyze a scanned document image to detect optimal text settings.
   */
  analyzeDocument(imageElement: HTMLImageElement): DocumentAnalysis {
    // Create temporary canvas
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(imageElement.width, 500);  // Sample size
    canvas.height = Math.min(imageElement.height, 500);
    const ctx = canvas.getContext('2d')!;
    
    // Draw scaled image
    ctx.drawImage(imageElement, 0, 0, canvas.width, canvas.height);
    
    // Get image data
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = imageData.data;
    
    // Analyze pixels
    let totalR = 0, totalG = 0, totalB = 0;
    let darkPixels = 0;
    let totalBrightness = 0;
    const pixelCount = pixels.length / 4;
    
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const brightness = (r + g + b) / 3;
      
      totalBrightness += brightness;
      
      // Detect dark pixels (likely text)
      if (brightness < 100) {
        darkPixels++;
        totalR += r;
        totalG += g;
        totalB += b;
      }
    }
    
    // Calculate average text color
    const avgR = darkPixels > 0 ? Math.round(totalR / darkPixels) : 51;
    const avgG = darkPixels > 0 ? Math.round(totalG / darkPixels) : 51;
    const avgB = darkPixels > 0 ? Math.round(totalB / darkPixels) : 51;
    const averageTextColor = `#${avgR.toString(16).padStart(2, '0')}${avgG.toString(16).padStart(2, '0')}${avgB.toString(16).padStart(2, '0')}`;
    
    // Calculate paper brightness
    const paperBrightness = totalBrightness / pixelCount;
    
    // Estimate texture intensity (variance in brightness)
    let variance = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const brightness = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      variance += Math.pow(brightness - paperBrightness, 2);
    }
    variance = variance / pixelCount;
    const textureIntensity = Math.min(variance / 1000, 1);  // Normalize to 0-1
    
    // Recommend blur based on texture
    const recommendedBlur = 0.2 + (textureIntensity * 0.6);  // 0.2-0.8
    
    // Recommend opacity based on paper brightness
    const recommendedOpacity = paperBrightness > 200 ? 0.85 : 0.95;
    
    return {
      averageTextColor,
      paperBrightness,
      textureIntensity,
      recommendedBlur,
      recommendedOpacity
    };
  }
  
  /**
   * Apply analysis results to text formatting.
   */
  applyAnalysis(analysis: DocumentAnalysis): TextFormatting {
    return {
      fontFamily: "'Caveat', cursive",
      fontSize: 72 * 3,
      color: analysis.averageTextColor,
      fontWeight: 'normal',
      fontStyle: 'normal',
      textDecoration: 'none',
      opacity: analysis.recommendedOpacity,
      blurRadius: analysis.recommendedBlur
    };
  }
}

export const documentAnalyzer = new DocumentAnalyzer();
```

#### 16.2 Auto-Match UI Component

**Modified Component:** `frontend/src/components/Toolbar.tsx`

**New UI Elements:**
```typescript
{currentTool === 'text' && page.isScanned && (
  <div className="toolbar-section">
    <h3 className="toolbar-section-title">Text Appearance</h3>
    
    {/* Mode Toggle */}
    <div className="appearance-mode-toggle">
      <button
        className={`mode-button ${appearanceMode === 'auto' ? 'active' : ''}`}
        onClick={() => setAppearanceMode('auto')}
      >
        Auto-Match
      </button>
      <button
        className={`mode-button ${appearanceMode === 'manual' ? 'active' : ''}`}
        onClick={() => setAppearanceMode('manual')}
      >
        Manual
      </button>
    </div>
    
    {/* Auto Mode: Analysis Button */}
    {appearanceMode === 'auto' && (
      <button
        className="analyze-button"
        onClick={handleAutoMatch}
        disabled={isAnalyzing}
      >
        {isAnalyzing ? (
          <>
            <div className="spinner-small"></div>
            <span>Analyzing...</span>
          </>
        ) : (
          <>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2L2 7l10 5 10-5-10-5z"/>
              <path d="M2 17l10 5 10-5"/>
              <path d="M2 12l10 5 10-5"/>
            </svg>
            <span>Auto-Match Document</span>
          </>
        )}
      </button>
    )}
    
    {/* Manual Mode: Sliders */}
    {appearanceMode === 'manual' && (
      <div className="manual-controls">
        <div className="control-row">
          <label>Opacity: {Math.round(textOpacity * 100)}%</label>
          <input
            type="range"
            min="0"
            max="100"
            value={textOpacity * 100}
            onChange={(e) => setTextOpacity(Number(e.target.value) / 100)}
          />
        </div>
        <div className="control-row">
          <label>Blur: {blurRadius.toFixed(1)}px</label>
          <input
            type="range"
            min="0"
            max="20"
            step="1"
            value={blurRadius * 10}
            onChange={(e) => setBlurRadius(Number(e.target.value) / 10)}
          />
        </div>
        <div className="control-row">
          <label>Color Adjustment</label>
          <input
            type="color"
            value={textColor}
            onChange={(e) => setTextColor(e.target.value)}
          />
        </div>
      </div>
    )}
    
    {/* Analysis Results Display */}
    {analysisResults && (
      <div className="analysis-results">
        <p className="results-label">Detected Settings:</p>
        <ul>
          <li>Text Color: <span style={{color: analysisResults.averageTextColor}}>●</span> {analysisResults.averageTextColor}</li>
          <li>Paper Brightness: {Math.round(analysisResults.paperBrightness)}</li>
          <li>Texture: {(analysisResults.textureIntensity * 100).toFixed(0)}%</li>
        </ul>
      </div>
    )}
  </div>
)}
```

#### 16.3 CanvasEditor Integration

**Modified Component:** `frontend/src/components/CanvasEditor.tsx`

**Key Changes:**
1. Wrap Text nodes in Groups for proper blend mode
2. Apply filters and cache
3. Support auto/manual mode settings

```typescript
{/* Layer 4: Text Layer */}
<Layer name="text">
  {textElements.map((textElement) => {
    // Determine if realistic rendering should be applied
    const applyRealisticRendering = page.isScanned && textElement.realisticMode !== false;
    
    // Get rendering settings (from auto-match or manual)
    const opacity = textElement.opacity ?? (applyRealisticRendering ? 0.9 : 1.0);
    const blurRadius = textElement.blurRadius ?? (applyRealisticRendering ? 0.35 : 0);
    
    if (applyRealisticRendering) {
      // Use Group + cache approach for proper blend mode
      return (
        <Group
          key={textElement.id}
          globalCompositeOperation="multiply"
          opacity={opacity}
        >
          <Text
            ref={(node) => {
              if (node) {
                textRefs.current.set(textElement.id, node);
                // Apply filters and cache
                node.filters([Konva.Filters.Blur]);
                node.blurRadius(blurRadius);
                node.cache();
              } else {
                textRefs.current.delete(textElement.id);
              }
            }}
            id={textElement.id}
            text={textElement.text || (editingTextId === textElement.id ? '|' : 'Type here...')}
            x={textElement.x}
            y={textElement.y}
            fontSize={textElement.fontSize}
            fontFamily={textElement.fontFamily}
            fill={textElement.color}
            rotation={textElement.rotation}
            fontStyle={`${textElement.fontStyle || 'normal'} ${textElement.fontWeight || 'normal'}`}
            textDecoration={textElement.textDecoration || 'none'}
            align={textElement.align || 'left'}
            stroke={selectedTextId === textElement.id && editingTextId !== textElement.id ? '#4299e1' : 'transparent'}
            strokeWidth={2}
            draggable={currentTool === 'text' && selectedTextId === textElement.id && editingTextId !== textElement.id}
            onClick={() => handleTextClick(textElement.id)}
            onDblClick={() => handleTextDoubleClick(textElement.id)}
            // ... other handlers
          />
        </Group>
      );
    } else {
      // Normal rendering (no realistic effects)
      return (
        <Text
          key={textElement.id}
          // ... normal text props
        />
      );
    }
  })}
</Layer>
```

### Testing the Fix

**Test Cases:**
1. **Visual Test:** Add text to scanned document, verify multiply blend mode shows paper texture through text
2. **Auto-Match Test:** Click "Auto-Match", verify detected color matches document text
3. **Manual Mode Test:** Adjust sliders, verify changes apply in real-time
4. **Mode Persistence:** Switch modes, reload page, verify mode is remembered
5. **Export Test:** Export PDF with realistic text, verify effects are preserved

