import { useEffect, useState } from 'react';
import './SwipeHint.css';

interface SwipeHintProps {
  currentPage: number;
  totalPages: number;
}

const SwipeHint = ({ currentPage, totalPages }: SwipeHintProps) => {
  const [showHint, setShowHint] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    // Check if user has seen the hint before
    const hintShown = localStorage.getItem('swipeHintShown');
    
    if (!hintShown && totalPages > 1) {
      // Show hint after 2 seconds
      const timer = setTimeout(() => {
        setShowHint(true);
      }, 2000);

      // Auto-hide after 5 seconds
      const hideTimer = setTimeout(() => {
        setShowHint(false);
        localStorage.setItem('swipeHintShown', 'true');
      }, 7000);

      return () => {
        clearTimeout(timer);
        clearTimeout(hideTimer);
      };
    }
  }, [totalPages]);

  useEffect(() => {
    // Hide hint when user interacts
    const handleTouch = () => {
      if (!hasInteracted) {
        setHasInteracted(true);
        setShowHint(false);
        localStorage.setItem('swipeHintShown', 'true');
      }
    };

    window.addEventListener('touchstart', handleTouch, { once: true });
    return () => window.removeEventListener('touchstart', handleTouch);
  }, [hasInteracted]);

  if (!showHint || totalPages <= 1) return null;

  return (
    <div className="swipe-hint" role="status" aria-live="polite">
      <div className="swipe-hint-content">
        <div className="swipe-hint-arrows">
          {currentPage > 1 && (
            <svg className="swipe-arrow swipe-arrow-left" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          )}
          <span className="swipe-hint-text">Swipe to navigate pages</span>
          {currentPage < totalPages && (
            <svg className="swipe-arrow swipe-arrow-right" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
};

export default SwipeHint;
