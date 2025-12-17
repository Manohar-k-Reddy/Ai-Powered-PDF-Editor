/**
 * Environment Configuration
 * 
 * PRODUCTION: Frontend on Vercel, Backend on Azure (both deployed)
 * DEVELOPMENT: Frontend on localhost:5173, Backend on localhost:8000 (both local)
 * STAGING: Frontend on localhost:5173, Backend on Azure (local frontend, deployed backend)
 */

type Environment = 'production' | 'development' | 'staging';

/**
 * Get current environment mode
 */
export function getEnvironment(): Environment {
  const env = import.meta.env.VITE_ENVIRONMENT as string;
  
  if (env === 'staging') return 'staging';
  if (env === 'production' || import.meta.env.PROD) return 'production';
  return 'development';
}

/**
 * Check if running in development mode (local frontend + local backend)
 */
export function isDevelopment(): boolean {
  return getEnvironment() === 'development';
}

/**
 * Check if running in staging mode (local frontend + deployed backend)
 */
export function isStaging(): boolean {
  return getEnvironment() === 'staging';
}

/**
 * Check if running in production mode (deployed frontend + deployed backend)
 */
export function isProduction(): boolean {
  return getEnvironment() === 'production';
}

/**
 * Get the API base URL based on environment
 */
export function getApiBaseUrl(): string {
  const env = getEnvironment();
  
  switch (env) {
    case 'development':
      // Local backend
      return import.meta.env.VITE_API_URL || 'http://localhost:8000';
    
    case 'staging':
      // Deployed Azure backend
      return import.meta.env.VITE_API_URL || 'https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io';
    
    case 'production':
      // Deployed Azure backend
      return import.meta.env.VITE_API_URL || 'https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io';
    
    default:
      return 'http://localhost:8000';
  }
}

/**
 * Convert relative API URLs to absolute URLs
 * 
 * DEVELOPMENT: Uses local backend (localhost:8000) via Vite proxy
 * STAGING: Uses deployed Azure backend via Vite proxy (bypasses CORS)
 * PRODUCTION: Uses deployed Azure backend directly
 * 
 * This is necessary because the backend returns relative URLs like "/api/pages/..."
 * which would resolve incorrectly without the proper base URL.
 */
export function getAbsoluteApiUrl(relativeUrl: string): string {
  // If already absolute, return as-is
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) {
    return relativeUrl;
  }
  
  const env = getEnvironment();
  
  // In development and staging, use relative URLs (Vite proxy handles it and bypasses CORS)
  if (env === 'development' || env === 'staging') {
    return relativeUrl;
  }
  
  // For production only, prepend the API base URL (no proxy available)
  const apiUrl = getApiBaseUrl();
  return `${apiUrl}${relativeUrl}`;
}

/**
 * Log environment info (only in non-production)
 */
export function logEnvironmentInfo(): void {
  const env = getEnvironment();
  
  if (env !== 'production') {
    console.log(`[ScanScribe] Environment: ${env.toUpperCase()}`);
    console.log(`[ScanScribe] API Base URL: ${getApiBaseUrl()}`);
    console.log(`[ScanScribe] Debug Mode: ${import.meta.env.VITE_ENABLE_DEBUG}`);
  }
}
