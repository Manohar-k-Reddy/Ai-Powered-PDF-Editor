import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTouchGestures } from '../useTouchGestures';
import { useRef } from 'react';

/**
 * Note: These tests verify the hook's setup and configuration.
 * Full touch gesture testing requires a real browser environment with Touch API support.
 * The Touch API is not available in jsdom/vitest test environment.
 */

describe('useTouchGestures', () => {

  it('should initialize with correct default options', () => {
    const mockElement = document.createElement('div');
    
    const { result } = renderHook(() => {
      const ref = useRef<HTMLDivElement>(mockElement);
      useTouchGestures(ref, {
        enabled: true,
      });
      return ref;
    });

    // Hook should initialize without errors
    expect(result.current.current).toBe(mockElement);
  });

  it('should accept custom configuration options', () => {
    const mockElement = document.createElement('div');
    const onPinchZoom = vi.fn();
    const onTwoFingerPan = vi.fn();
    const onLongPress = vi.fn();
    
    const { result } = renderHook(() => {
      const ref = useRef<HTMLDivElement>(mockElement);
      useTouchGestures(ref, {
        onPinchZoom,
        onTwoFingerPan,
        onLongPress,
        minScale: 0.5,
        maxScale: 3,
        longPressDuration: 600,
        enabled: true,
      });
      return ref;
    });

    // Hook should initialize with custom options without errors
    expect(result.current.current).toBe(mockElement);
  });

  it('should not attach event listeners when disabled', () => {
    const mockElement = document.createElement('div');
    const addEventListenerSpy = vi.spyOn(mockElement, 'addEventListener');
    
    renderHook(() => {
      const ref = useRef<HTMLDivElement>(mockElement);
      useTouchGestures(ref, {
        enabled: false,
      });
      return ref;
    });

    // No event listeners should be attached when disabled
    expect(addEventListenerSpy).not.toHaveBeenCalled();
  });

  it('should attach event listeners when enabled', () => {
    const mockElement = document.createElement('div');
    const addEventListenerSpy = vi.spyOn(mockElement, 'addEventListener');
    
    renderHook(() => {
      const ref = useRef<HTMLDivElement>(mockElement);
      useTouchGestures(ref, {
        enabled: true,
      });
      return ref;
    });

    // Event listeners should be attached for touch events
    expect(addEventListenerSpy).toHaveBeenCalledWith('touchstart', expect.any(Function), expect.any(Object));
    expect(addEventListenerSpy).toHaveBeenCalledWith('touchmove', expect.any(Function), expect.any(Object));
    expect(addEventListenerSpy).toHaveBeenCalledWith('touchend', expect.any(Function), expect.any(Object));
    expect(addEventListenerSpy).toHaveBeenCalledWith('touchcancel', expect.any(Function), expect.any(Object));
  });

  it('should clean up event listeners on unmount', () => {
    const mockElement = document.createElement('div');
    const removeEventListenerSpy = vi.spyOn(mockElement, 'removeEventListener');
    
    const { unmount } = renderHook(() => {
      const ref = useRef<HTMLDivElement>(mockElement);
      useTouchGestures(ref, {
        enabled: true,
      });
      return ref;
    });

    unmount();

    // Event listeners should be removed on unmount
    expect(removeEventListenerSpy).toHaveBeenCalledWith('touchstart', expect.any(Function));
    expect(removeEventListenerSpy).toHaveBeenCalledWith('touchmove', expect.any(Function));
    expect(removeEventListenerSpy).toHaveBeenCalledWith('touchend', expect.any(Function));
    expect(removeEventListenerSpy).toHaveBeenCalledWith('touchcancel', expect.any(Function));
  });
});
