import { useState, useEffect } from 'react';
import './LoadingOverlay.css';

const LOADING_MESSAGES = [
  'Securing connection...',
  'Waking up the AI engine...',
  'Analyzing document layout...',
  'Calibrating texture settings...',
  'Almost there...',
];

interface LoadingOverlayProps {
  isVisible: boolean;
}

const LoadingOverlay = ({ isVisible }: LoadingOverlayProps) => {
  const [messageIndex, setMessageIndex] = useState(0);
  const [isFading, setIsFading] = useState(false);

  useEffect(() => {
    if (!isVisible) {
      setMessageIndex(0);
      return;
    }

    const interval = setInterval(() => {
      setIsFading(true);
      setTimeout(() => {
        setMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
        setIsFading(false);
      }, 300);
    }, 2500);

    return () => clearInterval(interval);
  }, [isVisible]);

  if (!isVisible) return null;

  return (
    <div className="loading-overlay">
      <div className="loading-overlay-content">
        <div className="loading-spinner-container">
          <div className="loading-spinner-ring"></div>
          <div className="loading-spinner-ring delay-1"></div>
          <div className="loading-spinner-ring delay-2"></div>
          <div className="loading-spinner-icon">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </div>
        </div>
        <p className={`loading-message ${isFading ? 'fading' : ''}`}>
          {LOADING_MESSAGES[messageIndex]}
        </p>
        <div className="loading-progress-dots">
          {LOADING_MESSAGES.map((_, index) => (
            <span
              key={index}
              className={`progress-dot ${index === messageIndex ? 'active' : ''} ${index < messageIndex ? 'completed' : ''}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default LoadingOverlay;
