import config from '../config';

/**
 * Service for sending wake-up pings to the backend.
 * 
 * This service preemptively starts backend cold start initialization
 * while the user is uploading or selecting a PDF. By sending a wake-up
 * ping immediately when the app loads, the backend can warm up in parallel
 * with user actions, eliminating perceived cold start delays.
 * 
 * The service uses a fire-and-forget approach with no-cors mode to avoid
 * blocking user interaction or showing loading indicators.
 * 
 * Key features:
 * - Sends ping only once per app session
 * - Non-blocking fire-and-forget request
 * - Silently handles errors
 * - Targets /health endpoint
 */
export class WakeupService {
  private wakeupCalled: boolean = false;
  
  /**
   * Send a wake-up ping to the backend health endpoint.
   * 
   * This method should be called immediately when the app loads to
   * preemptively start backend initialization. It will only send the
   * ping once per app session, even if called multiple times.
   * 
   * The request uses 'no-cors' mode for fire-and-forget behavior,
   * meaning we don't wait for or process the response. This ensures
   * the ping doesn't block user interaction.
   * 
   * @returns Promise that resolves immediately (fire-and-forget)
   */
  async sendWakeupPing(): Promise<void> {
    // Prevent duplicate pings
    if (this.wakeupCalled) {
      if (config.enableDebug) {
        console.log('[WakeupService] Wake-up ping already sent, skipping');
      }
      return;
    }
    
    this.wakeupCalled = true;
    
    try {
      // Use /api/health to go through the proxy in development
      const healthUrl = config.apiBaseUrl ? `${config.apiBaseUrl}/health` : '/api/health';
      
      if (config.enableDebug) {
        console.log('[WakeupService] Sending wake-up ping to:', healthUrl);
      }
      
      // Fire-and-forget request with no-cors mode for external URLs
      // Use regular fetch for proxy URLs
      const fetchOptions: RequestInit = {
        method: 'GET',
      };
      
      // Only use no-cors for external URLs (when apiBaseUrl is set)
      if (config.apiBaseUrl) {
        fetchOptions.mode = 'no-cors';
      }
      
      fetch(healthUrl, fetchOptions).catch(() => {
        // Silently ignore errors - this is a best-effort optimization
        // The backend will still work even if the wake-up ping fails
      });
      
      if (config.enableDebug) {
        console.log('[WakeupService] Wake-up ping sent successfully');
      }
    } catch (error) {
      // Silently ignore errors - wake-up ping is optional optimization
      if (config.enableDebug) {
        console.warn('[WakeupService] Failed to send wake-up ping:', error);
      }
    }
  }
  
  /**
   * Reset the wake-up flag (useful for testing)
   * 
   * @internal
   */
  reset(): void {
    this.wakeupCalled = false;
  }
  
  /**
   * Check if wake-up ping has been sent
   * 
   * @returns true if wake-up ping has been sent, false otherwise
   */
  isWakeupSent(): boolean {
    return this.wakeupCalled;
  }
}

// Export singleton instance for use across components
export const wakeupService = new WakeupService();
