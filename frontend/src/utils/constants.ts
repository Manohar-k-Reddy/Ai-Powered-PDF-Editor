// Application constants

// Error messages
export const ERROR_MESSAGES = {
  FILE_TOO_LARGE: 'File size exceeds limit (100MB for PDF, 10MB for images)',
  UNSUPPORTED_FORMAT: 'Supported formats: PDF, JPG, PNG',
  NETWORK_ERROR: 'Connection error. Please check your internet.',
  INPAINTING_FAILED: 'AI processing failed. Please try again.',
  EXPORT_FAILED: 'PDF export failed. Please try again.',
  SESSION_EXPIRED: 'Your session has expired. Please upload your document again.',
  INVALID_FILE: 'Invalid file. Please select a valid PDF, JPG, or PNG file.',
} as const;

// File upload constraints
export const FILE_CONSTRAINTS = {
  MAX_PDF_SIZE: 100 * 1024 * 1024, // 100MB in bytes
  MAX_IMAGE_SIZE: 10 * 1024 * 1024, // 10MB in bytes
  SUPPORTED_FORMATS: ['application/pdf', 'image/jpeg', 'image/png'],
  SUPPORTED_EXTENSIONS: ['.pdf', '.jpg', '.jpeg', '.png'],
} as const;

// Canvas constraints
export const CANVAS_CONSTRAINTS = {
  MIN_ZOOM: 0.25, // 25%
  MAX_ZOOM: 4.0, // 400%
  ZOOM_STEP: 0.1, // 10%
  MIN_BRUSH_SIZE: 5,
  MAX_BRUSH_SIZE: 100,
  TARGET_FPS: 30,
  MAX_BRUSH_LATENCY: 50, // milliseconds
} as const;

// Text formatting constraints
export const TEXT_CONSTRAINTS = {
  MIN_FONT_SIZE: 8,
  MAX_FONT_SIZE: 72,
  DEFAULT_FONT_SIZE: 16,
  DEFAULT_COLOR: '#000000',
  HANDWRITTEN_FONTS: [
    'Caveat',
    'Indie Flower',
    'Permanent Marker',
    'Shadows Into Light',
    'Kalam',
  ],
} as const;

// Font categories
export const NORMAL_FONTS = [
  { value: 'Arial', label: 'Arial' },
  { value: 'Times New Roman', label: 'Times New Roman' },
  { value: 'Georgia', label: 'Georgia' },
  { value: 'Helvetica', label: 'Helvetica' },
  { value: 'Verdana', label: 'Verdana' },
] as const;

export const HANDWRITTEN_FONTS = [
  { value: "'Caveat', cursive", label: 'Caveat' },
  { value: "'Indie Flower', cursive", label: 'Indie Flower' },
  { value: "'Permanent Marker', cursive", label: 'Permanent Marker' },
  { value: "'Shadows Into Light', cursive", label: 'Shadows Into Light' },
  { value: "'Kalam', cursive", label: 'Kalam' },
  { value: "'Patrick Hand', cursive", label: 'Patrick Hand' },
] as const;

// Performance constraints
export const PERFORMANCE_CONSTRAINTS = {
  MAX_INPAINTING_TIME: 4000, // 4 seconds in milliseconds
  MAX_EXPORT_TIME: 3000, // 3 seconds in milliseconds
  PAGE_LOAD_TIME: 1000, // 1 second in milliseconds
  THUMBNAIL_LOAD_TIME: 500, // 500 milliseconds
  CONFIRMATION_DISPLAY_TIME: 2000, // 2 seconds
  FORMAT_CHANGE_TIME: 200, // 200 milliseconds
  UNDO_REDO_TIME: 200, // 200 milliseconds
  LOADING_INDICATOR_THRESHOLD: 1000, // Show loading after 1 second
} as const;

// History constraints
export const HISTORY_CONSTRAINTS = {
  MAX_HISTORY_SIZE: 20,
} as const;

// Thumbnail constraints
export const THUMBNAIL_CONSTRAINTS = {
  MAX_WIDTH: 150, // pixels
} as const;

// Session constraints
export const SESSION_CONSTRAINTS = {
  MAX_AGE_HOURS: 24,
  CLEANUP_INTERVAL_MINUTES: 5,
} as const;
