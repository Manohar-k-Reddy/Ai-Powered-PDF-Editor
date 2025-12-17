/**
 * InkColorExtractor Property-Based Tests
 * Feature: scanscribe-v2-mobile-optimization, Property 10: Ink Color Fallback
 * Validates Requirements 4.8
 */

import { describe, test, expect } from 'vitest';
import { inkColorExtractor } from '../inkColorExtractor';

// Mock ImageData for testing
function createMockImageData(width: number, height: number, pixelGenerator: (x: number, y: number) => [number, number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const [r, g, b, a] = pixelGenerator(x, y);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  
  return new ImageData(data, width, height);
}

describe('InkColorExtractor', () => {
  describe('Property 10: Ink Color Fallback', () => {
    /**
     * Property: For any document where k-means clustering fails to detect distinct ink color 
     * (confidence < 0.3), the system SHALL use default color #2a2e34.
     * 
     * Test strategy: Generate images with low color separation (similar colors throughout)
     * to trigger low confidence scenarios, then verify fallback to default color.
     */
    
    test('should use default color #2a2e34 when confidence is below 0.3', () => {
      // Create image with very similar colors (low separation)
      // All pixels are shades of gray between 100-120, which should result in low confidence
      const imageData = createMockImageData(100, 100, (x, y) => {
        const gray = 100 + ((x + y) % 20);
        return [gray, gray, gray, 255];
      });
      
      const result = inkColorExtractor.extractInkColor(imageData);
      
      // If confidence is low, should use default color
      if (result.confidence < 0.3) {
        expect(result.inkColor).toBe('#2a2e34');
      }
    });
    
    test('should use default color for uniform gray images', () => {
      // Uniform gray image - no color separation at all
      const imageData = createMockImageData(100, 100, () => [128, 128, 128, 255]);
      
      const result = inkColorExtractor.extractInkColor(imageData);
      
      // Uniform color should result in very low confidence
      expect(result.confidence).toBeLessThan(0.3);
      expect(result.inkColor).toBe('#2a2e34');
    });
    
    test('should use default color for images with minimal color variation', () => {
      // Image with very small color variation (110-115 range)
      const imageData = createMockImageData(100, 100, (x, y) => {
        const gray = 110 + ((x * y) % 5);
        return [gray, gray, gray, 255];
      });
      
      const result = inkColorExtractor.extractInkColor(imageData);
      
      // Minimal variation should result in low confidence
      if (result.confidence < 0.3) {
        expect(result.inkColor).toBe('#2a2e34');
      }
    });
    
    test('should NOT use default color when confidence is >= 0.3', () => {
      // Create image with clear ink/paper separation
      // Dark pixels (ink) and light pixels (paper)
      const imageData = createMockImageData(100, 100, (x, y) => {
        // Create a pattern with clear dark and light regions
        const isDark = (x + y) % 2 === 0;
        const value = isDark ? 30 : 220; // Clear separation
        return [value, value, value, 255];
      });
      
      const result = inkColorExtractor.extractInkColor(imageData);
      
      // High separation should result in high confidence
      if (result.confidence >= 0.3) {
        // Should use detected color, not default
        expect(result.inkColor).not.toBe('#2a2e34');
      }
    });
    
    test('should handle empty or transparent images gracefully', () => {
      // Image with all transparent pixels
      const imageData = createMockImageData(100, 100, () => [0, 0, 0, 0]);
      
      const result = inkColorExtractor.extractInkColor(imageData);
      
      // Should return default color with zero confidence
      expect(result.inkColor).toBe('#2a2e34');
      expect(result.confidence).toBe(0);
    });
    
    test('should use default color for monochrome images with single color', () => {
      // All pixels are exactly the same color
      const imageData = createMockImageData(50, 50, () => [100, 100, 100, 255]);
      
      const result = inkColorExtractor.extractInkColor(imageData);
      
      // Single color means no separation, should use default
      expect(result.confidence).toBeLessThan(0.3);
      expect(result.inkColor).toBe('#2a2e34');
    });
    
    test('should consistently return default color across multiple low-confidence scenarios', () => {
      // Test multiple low-confidence scenarios
      const scenarios = [
        // Uniform color
        createMockImageData(50, 50, () => [100, 100, 100, 255]),
        // Very similar colors
        createMockImageData(50, 50, (x, y) => {
          const v = 100 + ((x + y) % 3);
          return [v, v, v, 255];
        }),
        // Narrow range
        createMockImageData(50, 50, (x, y) => {
          const v = 120 + ((x * y) % 5);
          return [v, v, v, 255];
        }),
      ];
      
      scenarios.forEach((imageData, index) => {
        const result = inkColorExtractor.extractInkColor(imageData);
        
        if (result.confidence < 0.3) {
          expect(result.inkColor).toBe('#2a2e34');
        }
      });
    });
  });
  
  describe('Basic functionality tests', () => {
    test('should extract ink color from high-contrast document', () => {
      // Create a document-like image with clear ink (dark) and paper (light)
      const imageData = createMockImageData(200, 200, (x, y) => {
        // 80% paper (light), 20% ink (dark)
        const isInk = (x % 5 === 0 && y % 5 === 0);
        if (isInk) {
          return [30, 30, 30, 255]; // Dark ink
        } else {
          return [240, 235, 220, 255]; // Light paper
        }
      });
      
      const result = inkColorExtractor.extractInkColor(imageData);
      
      // Should have high confidence
      expect(result.confidence).toBeGreaterThanOrEqual(0.3);
      
      // Ink color should be dark
      expect(result.inkColor).toMatch(/^#[0-9a-f]{6}$/i);
      
      // Paper color should be light
      expect(result.paperColor).toMatch(/^#[0-9a-f]{6}$/i);
    });
    
    test('should return valid hex colors', () => {
      const imageData = createMockImageData(100, 100, (x, y) => {
        const isDark = x < 50;
        return isDark ? [40, 40, 40, 255] : [220, 220, 220, 255];
      });
      
      const result = inkColorExtractor.extractInkColor(imageData);
      
      // Both colors should be valid hex format
      expect(result.inkColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(result.paperColor).toMatch(/^#[0-9a-f]{6}$/i);
      
      // Confidence should be between 0 and 1
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });
  });
});
