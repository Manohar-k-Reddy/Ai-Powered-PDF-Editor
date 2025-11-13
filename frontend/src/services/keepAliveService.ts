import config from '../config';

/**
 * Service for sending keep-alive pings to the backend.
 * 
 * This service prevents the backend from scaling to zero during active
 * editing sessions by sending periodic health check requests. The service
 * intelligently pauses pings when the browser tab is hidden to avoid
 * unnecessary requests.
 * 
 * Key features:
 * - Sends pings every 7 minutes (before 10-minute scale-down timeout)
 * - Pauses when tab is hidden (saves unnecessary requests)
 * - Resumes when tab becomes visible
 * - Only pings when tab is visible
 * - Automatically cleans up on stop
 * 
 * Requirements: 4.4, 4.5, 4.6
 */
export class KeepAliveService {
  private intervalId: number | null = null;
  private readonly PING_INTERVAL = 7 * 60 * 1000; // 7 minutes in milliseconds (420,000ms)
  
  /**
   * Start the keep-alive ping service.
   * 
   * This method sets up a periodic interval that sends health check pings
   * to the backend every 7 minutes. The interval is smart about tab visibility:
   * it only sends pings when the tab is visible, automatically pausing when
   * the user switches to another tab.
   * 
   * The service sends an initial ping immediately when started, then continues
   * at the configured interval.
   * 
   * Safe to call multiple times - will not create duplicate intervals.
   */
  start(): void {
    // Prevent duplicate intervals
    if (this.intervalId !== null) {
      if (config.enableDebug) {
        console.log('[KeepAliveService] Service already running, skipping start');
      }
      return;
    }
    
    if (config.enableDebug) {
      console.log('[KeepAliveService] Starting keep-alive service');
    }
    
    // Send initial ping immediately
    this.sendPing();
    
    // Set up periodic interval
    this.intervalId = window.setInterval(() => {
      // Only ping if tab is visible
      if (document.visibilityState === 'visible') {
        this.sendPing();
      } else {
        if (config.enableDebug) {
          console.log('[KeepAliveService] Tab hidden, skipping ping');
        }
      }
    }, this.PING_INTERVAL);
    
    // Listen for visibility changes to log state transitions
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    
    if (config.enableDebug) {
      console.log(`[KeepAliveService] Service started with ${this.PING_INTERVAL / 1000}s interval`);
    }
  }
  
  /**
   * Stop the keep-alive ping service.
   * 
   * This method clears the ping interval and removes event listeners.
   * Should be called when the user closes the app or navigates away
   * to clean up resources.
   * 
   * Safe to call multiple times - will not throw errors if already stopped.
   */
  stop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      
      if (config.enableDebug) {
        console.log('[KeepAliveService] Service stopped');
      }
    }
    
    // Remove visibility change listener
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
  
  /**
   * Send a keep-alive ping to the backend health endpoint.
   * 
   * This method sends a GET request to the /health endpoint to keep
   * the backend warm. Unlike the wake-up ping, this uses normal fetch
   * mode (not no-cors) so we can detect if the backend is actually
   * responding.
   * 
   * Errors are silently ignored as keep-alive pings are best-effort.
   * 
   * @returns Promise that resolves when ping completes (or fails)
   */
  private async sendPing(): Promise<void> {
    try {
      const healthUrl = `${config.apiBaseUrl}/health`;
      
      if (config.enableDebug) {
        console.log('[KeepAliveService] Sending keep-alive ping to:', healthUrl);
      }
      
      // Send normal fetch request (not no-cors like wake-up ping)
      // We want to know if the backend is actually responding
      await fetch(healthUrl, {
        method: 'GET',
      });
      
      if (config.enableDebug) {
        console.log('[KeepAliveService] Keep-alive ping sent successfully');
      }
    } catch (error) {
      // Silently ignore errors - keep-alive is best-effort
      // The backend will scale down if it's truly unavailable
      if (config.enableDebug) {
        console.warn('[KeepAliveService] Failed to send keep-alive ping:', error);
      }
    }
  }
  
  /**
   * Handle browser tab visibility changes.
   * 
   * This handler logs when the tab becomes visible or hidden, which helps
   * with debugging. The actual ping logic checks visibility state directly
   * in the interval callback.
   * 
   * @private
   */
  private handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      if (config.enableDebug) {
        console.log('[KeepAliveService] Tab visible, pings will resume');
      }
    } else {
      if (config.enableDebug) {
        console.log('[KeepAliveService] Tab hidden, pings will pause');
      }
    }
  };
  
  /**
   * Check if the service is currently running.
   * 
   * @returns true if service is running, false otherwise
   */
  isRunning(): boolean {
    return this.intervalId !== null;
  }
}

// Export singleton instance for use across components
export const keepAliveService = new KeepAliveService();
