# Vercel Deployment Setup

## Environment Variables

The following environment variable must be set in the Vercel dashboard for the frontend to work correctly:

### VITE_API_URL

**Value:** `https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io`

**Purpose:** Direct backend API URL for file uploads and API requests. This bypasses Vercel's 1MB body size limit by sending requests directly to the Azure Container Apps backend.

### How to Set Environment Variables in Vercel

1. Go to your project in the Vercel dashboard
2. Navigate to **Settings** → **Environment Variables**
3. Add a new variable:
   - **Name:** `VITE_API_URL`
   - **Value:** `https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io`
   - **Environments:** Select all (Production, Preview, Development)
4. Click **Save**
5. Redeploy your application for changes to take effect

## Configuration Changes

### Removed API Proxy

Previous versions of the application proxied API requests through Vercel using rewrites in `vercel.json`. This has been removed to support large file uploads (up to 100MB for PDFs).

**Before:**
```json
"rewrites": [
  {
    "source": "/api/:path*",
    "destination": "https://your-azure-backend.azurecontainerapps.io/api/:path*"
  }
]
```

**After:**
```json
"rewrites": [
  {
    "source": "/(.*)",
    "destination": "/index.html"
  }
]
```

### Direct Upload Benefits

- **No Size Limit:** Supports files up to 100MB (PDF) and 10MB (images)
- **Better Performance:** Eliminates proxy overhead
- **Simpler Architecture:** Direct client-to-backend communication
- **Cost Effective:** Reduces Vercel function invocations

## Deployment Checklist

- [ ] Set `VITE_API_URL` environment variable in Vercel dashboard
- [ ] Verify backend CORS allows frontend origin (`https://scanscribe.vercel.app`)
- [ ] Test file upload with large PDF (50MB+)
- [ ] Verify all API endpoints work correctly
- [ ] Check browser console for CORS errors

## Local Development

For local development, create a `.env` file in the `frontend/` directory:

```bash
VITE_API_URL=http://localhost:8000
```

This will point to your local backend instance.
