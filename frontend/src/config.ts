/**
 * Configuration management for ScanScribe Frontend
 * Loads settings from environment variables with sensible defaults
 */

interface AppConfig {
  // API Configuration
  apiBaseUrl: string;
  apiTimeout: number;

  // Feature Flags
  enableDebug: boolean;
  enablePerformanceMonitoring: boolean;

  // Canvas Configuration
  maxZoom: number;
  minZoom: number;
  zoomStep: number;

  // Upload Configuration
  maxFileSizeMB: number;
  allowedFileTypes: string[];
}

const config: AppConfig = {
  // API Configuration
  // In development, use empty string to use relative URLs (proxy)
  // In production, this will be set to the Azure backend URL
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '',
  apiTimeout: parseInt(import.meta.env.VITE_API_TIMEOUT || '30000', 10),

  // Feature Flags
  enableDebug: import.meta.env.VITE_ENABLE_DEBUG === 'true',
  enablePerformanceMonitoring: import.meta.env.VITE_ENABLE_PERFORMANCE_MONITORING === 'true',

  // Canvas Configuration
  maxZoom: parseInt(import.meta.env.VITE_MAX_ZOOM || '400', 10),
  minZoom: parseInt(import.meta.env.VITE_MIN_ZOOM || '25', 10),
  zoomStep: parseInt(import.meta.env.VITE_ZOOM_STEP || '10', 10),

  // Upload Configuration
  maxFileSizeMB: parseInt(import.meta.env.VITE_MAX_FILE_SIZE_MB || '10', 10),
  allowedFileTypes: (import.meta.env.VITE_ALLOWED_FILE_TYPES || '.pdf,.jpg,.jpeg,.png').split(','),
};

// Validation
if (config.maxZoom <= config.minZoom) {
  console.warn('Invalid zoom configuration: maxZoom must be greater than minZoom');
}

if (config.maxFileSizeMB <= 0) {
  console.warn('Invalid file size configuration: maxFileSizeMB must be positive');
}

// Log configuration in debug mode
if (config.enableDebug) {
  console.log('ScanScribe Configuration:', config);
}

export default config;
