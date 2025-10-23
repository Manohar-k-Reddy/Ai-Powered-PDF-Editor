// Performance optimization utilities

/**
 * Debounce function to limit the rate at which a function can fire
 * @param func Function to debounce
 * @param wait Wait time in milliseconds
 * @returns Debounced function
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null;

  return function executedFunction(...args: Parameters<T>) {
    const later = () => {
      timeout = null;
      func(...args);
    };

    if (timeout) {
      clearTimeout(timeout);
    }
    timeout = setTimeout(later, wait);
  };
}

/**
 * Throttle function to ensure a function is called at most once per specified time period
 * @param func Function to throttle
 * @param limit Time limit in milliseconds
 * @returns Throttled function
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle: boolean = false;

  return function executedFunction(...args: Parameters<T>) {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => {
        inThrottle = false;
      }, limit);
    }
  };
}

/**
 * Request animation frame wrapper for smooth animations
 * @param callback Function to call on next frame
 * @returns Request ID
 */
export function requestFrame(callback: () => void): number {
  return requestAnimationFrame(callback);
}

/**
 * Cancel animation frame
 * @param id Request ID to cancel
 */
export function cancelFrame(id: number): void {
  cancelAnimationFrame(id);
}

/**
 * FPS counter for performance monitoring
 */
export class FPSCounter {
  private frames: number[] = [];
  private lastTime: number = performance.now();

  /**
   * Update FPS counter
   * @returns Current FPS
   */
  update(): number {
    const now = performance.now();
    const delta = now - this.lastTime;
    this.lastTime = now;

    this.frames.push(1000 / delta);

    // Keep only last 60 frames
    if (this.frames.length > 60) {
      this.frames.shift();
    }

    return this.getFPS();
  }

  /**
   * Get current FPS
   * @returns Average FPS
   */
  getFPS(): number {
    if (this.frames.length === 0) return 0;
    const sum = this.frames.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.frames.length);
  }

  /**
   * Reset FPS counter
   */
  reset(): void {
    this.frames = [];
    this.lastTime = performance.now();
  }
}
