/**
 * Browser detection utility for ScanScribe
 * Requirements: 13.1, 13.2, 13.3, 13.5
 */

export interface BrowserInfo {
  name: string;
  version: number;
  isSupported: boolean;
  userAgent: string;
}

// Minimum supported versions
const MIN_VERSIONS = {
  chrome: 120,
  firefox: 120,
  safari: 17,
};

/**
 * Detects the current browser and version
 * @returns BrowserInfo object with browser details
 */
export function detectBrowser(): BrowserInfo {
  const userAgent = navigator.userAgent;
  let name = 'unknown';
  let version = 0;

  // Chrome detection (must come before Safari as Chrome includes Safari in UA)
  const chromeMatch = userAgent.match(/Chrome\/(\d+)/);
  if (chromeMatch && !userAgent.includes('Edg')) {
    name = 'chrome';
    version = parseInt(chromeMatch[1], 10);
  }
  // Firefox detection
  else if (userAgent.includes('Firefox')) {
    const firefoxMatch = userAgent.match(/Firefox\/(\d+)/);
    if (firefoxMatch) {
      name = 'firefox';
      version = parseInt(firefoxMatch[1], 10);
    }
  }
  // Safari detection (must come after Chrome check)
  else if (userAgent.includes('Safari') && !userAgent.includes('Chrome')) {
    const safariMatch = userAgent.match(/Version\/(\d+)/);
    if (safariMatch) {
      name = 'safari';
      version = parseInt(safariMatch[1], 10);
    }
  }
  // Edge detection
  else if (userAgent.includes('Edg')) {
    const edgeMatch = userAgent.match(/Edg\/(\d+)/);
    if (edgeMatch) {
      name = 'edge';
      version = parseInt(edgeMatch[1], 10);
      // Edge is Chromium-based, so we treat it like Chrome
      name = 'chrome';
    }
  }

  const isSupported = checkBrowserSupport(name, version);

  return {
    name,
    version,
    isSupported,
    userAgent,
  };
}

/**
 * Checks if the browser version meets minimum requirements
 * @param browserName - Name of the browser
 * @param version - Version number
 * @returns true if browser is supported
 */
function checkBrowserSupport(browserName: string, version: number): boolean {
  switch (browserName) {
    case 'chrome':
      return version >= MIN_VERSIONS.chrome;
    case 'firefox':
      return version >= MIN_VERSIONS.firefox;
    case 'safari':
      return version >= MIN_VERSIONS.safari;
    default:
      return false;
  }
}

/**
 * Checks if HTML5 Canvas API is available
 * @returns true if Canvas API is supported
 */
export function isCanvasSupported(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext && canvas.getContext('2d'));
  } catch (e) {
    return false;
  }
}

/**
 * Gets a user-friendly browser name
 * @param browserName - Internal browser name
 * @returns Formatted browser name
 */
export function getBrowserDisplayName(browserName: string): string {
  switch (browserName) {
    case 'chrome':
      return 'Google Chrome';
    case 'firefox':
      return 'Mozilla Firefox';
    case 'safari':
      return 'Safari';
    case 'edge':
      return 'Microsoft Edge';
    default:
      return 'Unknown Browser';
  }
}

/**
 * Gets the minimum required version for a browser
 * @param browserName - Internal browser name
 * @returns Minimum version number or null if not supported
 */
export function getMinimumVersion(browserName: string): number | null {
  switch (browserName) {
    case 'chrome':
      return MIN_VERSIONS.chrome;
    case 'firefox':
      return MIN_VERSIONS.firefox;
    case 'safari':
      return MIN_VERSIONS.safari;
    default:
      return null;
  }
}
