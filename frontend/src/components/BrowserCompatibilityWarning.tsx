import { useState, useEffect } from 'react';
import { 
  detectBrowser, 
  isCanvasSupported, 
  getBrowserDisplayName, 
  getMinimumVersion,
  BrowserInfo 
} from '../utils/browserDetection';
import './BrowserCompatibilityWarning.css';

/**
 * BrowserCompatibilityWarning Component
 * Displays a warning banner for unsupported browsers
 * Requirements: 13.1, 13.2, 13.3, 13.5
 */
const BrowserCompatibilityWarning = () => {
  const [browserInfo, setBrowserInfo] = useState<BrowserInfo | null>(null);
  const [isDismissed, setIsDismissed] = useState(false);
  const [canvasSupported, setCanvasSupported] = useState(true);

  useEffect(() => {
    // Detect browser on mount
    const info = detectBrowser();
    setBrowserInfo(info);
    setCanvasSupported(isCanvasSupported());

    // Check if user has previously dismissed the warning
    const dismissed = sessionStorage.getItem('browserWarningDismissed');
    if (dismissed === 'true') {
      setIsDismissed(true);
    }
  }, []);

  const handleDismiss = () => {
    setIsDismissed(true);
    sessionStorage.setItem('browserWarningDismissed', 'true');
  };

  // Don't show warning if dismissed or browser is supported
  if (isDismissed || !browserInfo || (browserInfo.isSupported && canvasSupported)) {
    return null;
  }

  const displayName = getBrowserDisplayName(browserInfo.name);
  const minVersion = getMinimumVersion(browserInfo.name);

  return (
    <div className="browser-warning" role="alert">
      <div className="browser-warning-content">
        <div className="browser-warning-icon">⚠️</div>
        <div className="browser-warning-message">
          <h3>Browser Compatibility Warning</h3>
          {!canvasSupported ? (
            <p>
              Your browser does not support HTML5 Canvas, which is required for ScanScribe to function properly.
              Please use a modern browser to access this application.
            </p>
          ) : browserInfo.name === 'unknown' ? (
            <p>
              Your browser is not recognized. ScanScribe works best on:
              <br />
              <strong>Google Chrome 120+</strong>, <strong>Mozilla Firefox 120+</strong>, or <strong>Safari 17+</strong>
            </p>
          ) : minVersion ? (
            <p>
              You are using <strong>{displayName} {browserInfo.version}</strong>, but ScanScribe requires{' '}
              <strong>{displayName} {minVersion} or later</strong> for optimal performance.
              <br />
              Some features may not work correctly. Please update your browser.
            </p>
          ) : (
            <p>
              <strong>{displayName}</strong> is not officially supported. ScanScribe works best on:
              <br />
              <strong>Google Chrome 120+</strong>, <strong>Mozilla Firefox 120+</strong>, or <strong>Safari 17+</strong>
            </p>
          )}
          <div className="browser-warning-links">
            <a 
              href="https://www.google.com/chrome/" 
              target="_blank" 
              rel="noopener noreferrer"
              className="browser-link"
            >
              Download Chrome
            </a>
            <a 
              href="https://www.mozilla.org/firefox/" 
              target="_blank" 
              rel="noopener noreferrer"
              className="browser-link"
            >
              Download Firefox
            </a>
          </div>
        </div>
        <button 
          className="browser-warning-dismiss" 
          onClick={handleDismiss}
          aria-label="Dismiss warning"
        >
          ✕
        </button>
      </div>
    </div>
  );
};

export default BrowserCompatibilityWarning;
