import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { isRetryableError, calculateBackoffDelay, sleep, DEFAULT_RETRY_CONFIG } from './retry';

// Extend Axios config to include retry count
interface RetryableAxiosRequestConfig extends InternalAxiosRequestConfig {
  __retryCount?: number;
}

// Create Axios instance with base URL configuration
// In production, use the Azure backend URL directly
// In development, use the proxy (which will forward to Azure or localhost)
const getBaseURL = () => {
  // Check if we're in production (Vercel)
  if (import.meta.env.PROD && import.meta.env.VITE_API_URL) {
    // Production: Use Azure backend directly with /api prefix
    return `${import.meta.env.VITE_API_URL}/api`;
  }
  // Development: Use relative URLs (proxy will forward to backend)
  return '/api';
};

const api = axios.create({
  baseURL: getBaseURL(),
  timeout: 30000, // 30 seconds for inpainting operations
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor for logging or adding auth tokens in the future
api.interceptors.request.use(
  (config) => {
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor with retry logic
api.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error: AxiosError) => {
    const config = error.config as RetryableAxiosRequestConfig;
    
    // Handle common errors
    if (error.response) {
      // Server responded with error status
      console.error('API Error:', error.response.status, error.response.data);
    } else if (error.request) {
      // Request made but no response received
      console.error('Network Error:', error.message);
    } else {
      // Something else happened
      console.error('Error:', error.message);
    }
    
    // Check if we should retry
    if (!config || !isRetryableError(error, DEFAULT_RETRY_CONFIG)) {
      return Promise.reject(error);
    }
    
    // Initialize retry count if not present
    config.__retryCount = config.__retryCount || 0;
    
    // Check if we've exceeded max retries
    if (config.__retryCount >= DEFAULT_RETRY_CONFIG.maxRetries) {
      console.error(`Max retries (${DEFAULT_RETRY_CONFIG.maxRetries}) exceeded for ${config.url}`);
      return Promise.reject(error);
    }
    
    // Increment retry count
    config.__retryCount += 1;
    
    // Calculate delay
    const delay = calculateBackoffDelay(config.__retryCount - 1, DEFAULT_RETRY_CONFIG);
    
    console.warn(
      `Request to ${config.url} failed (attempt ${config.__retryCount}/${DEFAULT_RETRY_CONFIG.maxRetries + 1}). ` +
      `Retrying in ${delay}ms...`
    );
    
    // Wait before retrying
    await sleep(delay);
    
    // Retry the request
    return api.request(config);
  }
);

export default api;
