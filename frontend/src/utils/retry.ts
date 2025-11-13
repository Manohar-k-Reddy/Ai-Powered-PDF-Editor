import { AxiosError } from 'axios';

/**
 * Configuration for retry logic with exponential backoff
 */
export interface RetryConfig {
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  maxRetries: number;
  retryableStatusCodes: number[];
}

/**
 * Default retry configuration
 */
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  initialDelay: 1000, // 1 second
  maxDelay: 10000, // 10 seconds
  backoffMultiplier: 2,
  maxRetries: 2,
  retryableStatusCodes: [408, 429, 500, 502, 503, 504],
};

/**
 * Calculate delay for exponential backoff
 */
export function calculateBackoffDelay(
  retryCount: number,
  config: RetryConfig = DEFAULT_RETRY_CONFIG
): number {
  const delay = config.initialDelay * Math.pow(config.backoffMultiplier, retryCount);
  return Math.min(delay, config.maxDelay);
}

/**
 * Check if an error is retryable based on status code
 */
export function isRetryableError(
  error: AxiosError,
  config: RetryConfig = DEFAULT_RETRY_CONFIG
): boolean {
  if (!error.response) {
    // Network errors are retryable
    return true;
  }

  const statusCode = error.response.status;
  return config.retryableStatusCodes.includes(statusCode);
}

/**
 * Sleep for a specified duration
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry a function with exponential backoff
 * 
 * @param fn - The async function to retry
 * @param config - Retry configuration
 * @returns Promise that resolves with the function result or rejects after max retries
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  config: RetryConfig = DEFAULT_RETRY_CONFIG
): Promise<T> {
  let lastError: Error;
  
  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      // Check if we should retry
      const isAxiosError = error && typeof error === 'object' && 'isAxiosError' in error;
      
      if (!isAxiosError || !isRetryableError(error as AxiosError, config)) {
        // Not a retryable error, throw immediately
        throw error;
      }
      
      // Check if we've exhausted retries
      if (attempt >= config.maxRetries) {
        console.error(`Max retries (${config.maxRetries}) exceeded`);
        throw error;
      }
      
      // Calculate delay and wait
      const delay = calculateBackoffDelay(attempt, config);
      console.warn(
        `Request failed (attempt ${attempt + 1}/${config.maxRetries + 1}). ` +
        `Retrying in ${delay}ms...`,
        error
      );
      
      await sleep(delay);
    }
  }
  
  // This should never be reached, but TypeScript needs it
  throw lastError!;
}
