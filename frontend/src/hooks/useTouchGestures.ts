import { useEffect, useRef, useCallback } from 'react';

interface TouchGestureOptions {
  // Pinch-to-zoom
  onPinchZoom?: (scale: number, centerX: number, centerY: number) => void;
  minScale?: number;
  maxScale?: number;
  
  // Two-finger pan
  onTwoFingerPan?: (deltaX: number, deltaY: number) => void;
  
  // Long-press
  onLongPress?: (x: number, y: number, target: EventTarget | null) => void;
  longPressDuration?: number;
  
  // General options
  enabled?: boolean;
}

interface TouchState {
  initialDistance: number;
  initialScale: number;
  lastScale: number;
  lastCenter: { x: number; y: number };
  isPinching: boolean;
  isPanning: boolean;
  touchStartTime: number;
  longPressTimer: number | null;
  longPressTriggered: boolean;
}

/**
 * Custom hook for handling advanced touch gestures on canvas
 * Implements pinch-to-zoom, two-finger pan, and long-press
 * Requirements: 6.1, 6.2, 6.5
 */
export const useTouchGestures = (
  elementRef: React.RefObject<HTMLElement>,
  options: TouchGestureOptions
) => {
  const {
    onPinchZoom,
    onTwoFingerPan,
    onLongPress,
    minScale = 0.1,
    maxScale = 5,
    longPressDuration = 500,
    enabled = true,
  } = options;

  const touchStateRef = useRef<TouchState>({
    initialDistance: 0,
    initialScale: 1,
    lastScale: 1,
    lastCenter: { x: 0, y: 0 },
    isPinching: false,
    isPanning: false,
    touchStartTime: 0,
    longPressTimer: null,
    longPressTriggered: false,
  });

  // Calculate distance between two touch points
  const getTouchDistance = useCallback((touch1: Touch, touch2: Touch): number => {
    const dx = touch2.clientX - touch1.clientX;
    const dy = touch2.clientY - touch1.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }, []);

  // Calculate center point between two touches
  const getTouchCenter = useCallback((touch1: Touch, touch2: Touch): { x: number; y: number } => {
    return {
      x: (touch1.clientX + touch2.clientX) / 2,
      y: (touch1.clientY + touch2.clientY) / 2,
    };
  }, []);

  // Clear long-press timer
  const clearLongPressTimer = useCallback(() => {
    if (touchStateRef.current.longPressTimer !== null) {
      window.clearTimeout(touchStateRef.current.longPressTimer);
      touchStateRef.current.longPressTimer = null;
    }
  }, []);

  // Handle touch start
  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (!enabled) return;

    const touches = e.touches;
    const state = touchStateRef.current;

    // Single touch - start long-press timer
    if (touches.length === 1 && onLongPress) {
      state.touchStartTime = Date.now();
      state.longPressTriggered = false;
      
      const touch = touches[0];
      state.longPressTimer = window.setTimeout(() => {
        if (!state.isPinching && !state.isPanning && !state.longPressTriggered) {
          state.longPressTriggered = true;
          onLongPress(touch.clientX, touch.clientY, e.target);
        }
      }, longPressDuration);
    }

    // Two fingers - start pinch/pan gesture
    if (touches.length === 2) {
      // Clear long-press timer if active
      clearLongPressTimer();
      
      const touch1 = touches[0];
      const touch2 = touches[1];

      state.initialDistance = getTouchDistance(touch1, touch2);
      state.lastCenter = getTouchCenter(touch1, touch2);
      state.isPinching = true;
      state.isPanning = true;
      state.lastScale = 1;
    }
  }, [enabled, onLongPress, longPressDuration, getTouchDistance, getTouchCenter, clearLongPressTimer]);

  // Handle touch move with throttling for 60 FPS
  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (!enabled) return;

    const touches = e.touches;
    const state = touchStateRef.current;

    // Cancel long-press if finger moves
    if (touches.length === 1 && state.longPressTimer !== null) {
      clearLongPressTimer();
    }

    // Two-finger gestures
    if (touches.length === 2 && (state.isPinching || state.isPanning)) {
      // Prevent default to avoid page scrolling
      e.preventDefault();

      const touch1 = touches[0];
      const touch2 = touches[1];

      const currentDistance = getTouchDistance(touch1, touch2);
      const currentCenter = getTouchCenter(touch1, touch2);

      // Pinch-to-zoom (Requirement 6.1)
      if (onPinchZoom && state.initialDistance > 0) {
        const scale = currentDistance / state.initialDistance;
        
        // Clamp scale to min/max bounds
        const clampedScale = Math.max(minScale, Math.min(maxScale, scale));
        
        // Only trigger if scale changed significantly (avoid jitter)
        if (Math.abs(clampedScale - state.lastScale) > 0.01) {
          onPinchZoom(clampedScale, currentCenter.x, currentCenter.y);
          state.lastScale = clampedScale;
        }
      }

      // Two-finger pan (Requirement 6.2)
      if (onTwoFingerPan) {
        const deltaX = currentCenter.x - state.lastCenter.x;
        const deltaY = currentCenter.y - state.lastCenter.y;

        // Only trigger if movement is significant (avoid jitter)
        if (Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1) {
          onTwoFingerPan(deltaX, deltaY);
          state.lastCenter = currentCenter;
        }
      }
    }
  }, [enabled, onPinchZoom, onTwoFingerPan, minScale, maxScale, getTouchDistance, getTouchCenter, clearLongPressTimer]);

  // Handle touch end
  const handleTouchEnd = useCallback((e: TouchEvent) => {
    if (!enabled) return;

    const state = touchStateRef.current;

    // Clear long-press timer
    clearLongPressTimer();

    // Reset gesture state when all fingers are lifted
    if (e.touches.length === 0) {
      state.isPinching = false;
      state.isPanning = false;
      state.initialDistance = 0;
      state.lastScale = 1;
      state.longPressTriggered = false;
    }
    // Update state for remaining touches
    else if (e.touches.length === 2) {
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      state.initialDistance = getTouchDistance(touch1, touch2);
      state.lastCenter = getTouchCenter(touch1, touch2);
    }
  }, [enabled, getTouchDistance, getTouchCenter, clearLongPressTimer]);

  // Handle touch cancel
  const handleTouchCancel = useCallback(() => {
    if (!enabled) return;

    const state = touchStateRef.current;
    
    // Clear long-press timer
    clearLongPressTimer();

    // Reset all gesture state
    state.isPinching = false;
    state.isPanning = false;
    state.initialDistance = 0;
    state.lastScale = 1;
    state.longPressTriggered = false;
  }, [enabled, clearLongPressTimer]);

  // Set up event listeners
  useEffect(() => {
    const element = elementRef.current;
    if (!element || !enabled) return;

    // Use passive: false for touchmove to allow preventDefault
    element.addEventListener('touchstart', handleTouchStart, { passive: true });
    element.addEventListener('touchmove', handleTouchMove, { passive: false });
    element.addEventListener('touchend', handleTouchEnd, { passive: true });
    element.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      element.removeEventListener('touchstart', handleTouchStart);
      element.removeEventListener('touchmove', handleTouchMove);
      element.removeEventListener('touchend', handleTouchEnd);
      element.removeEventListener('touchcancel', handleTouchCancel);
      
      // Clean up any pending timers
      if (touchStateRef.current.longPressTimer !== null) {
        window.clearTimeout(touchStateRef.current.longPressTimer);
      }
    };
  }, [elementRef, enabled, handleTouchStart, handleTouchMove, handleTouchEnd, handleTouchCancel]);

  return {
    isGesturing: touchStateRef.current.isPinching || touchStateRef.current.isPanning,
  };
};
