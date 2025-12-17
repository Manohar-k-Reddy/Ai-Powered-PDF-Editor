/**
 * CompositeImageService Tests
 * Tests for cumulative inpainting composite image creation
 * Validates Requirements 2.1, 2.3, 2.5
 */

import { compositeImageService } from '../compositeImageService';
import { InpaintedPatch } from '../../types/editor';

// Mock HTMLImageElement
class MockImage {
  width: number;
  height: number;
  src: string = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(width: number = 100, height: number = 100) {
    this.width = width;
    this.height = height;
  }
}

// Mock HTMLCanvasElement and CanvasRenderingContext2D
class MockCanvasContext {
  drawImageCalls: Array<{ img: any; x: number; y: number; width?: number; height?: number }> = [];

  drawImage(img: any, x: number, y: number, width?: number, height?: number) {
    this.drawImageCalls.push({ img, x, y, width, height });
  }
}

class MockCanvas {
  width: number = 0;
  height: number = 0;
  context: MockCanvasContext = new MockCanvasContext();

  getContext(type: string): MockCanvasContext | null {
    return type === '2d' ? this.context : null;
  }

  toDataURL(type: string): string {
    return `data:${type};base64,mockBase64Data`;
  }
}

// Mock document.createElement
const originalCreateElement = document.createElement;
let mockCanvas: MockCanvas;

beforeEach(() => {
  mockCanvas = new MockCanvas();
  document.createElement = jest.fn((tagName: string) => {
    if (tagName === 'canvas') {
      return mockCanvas as any;
    }
    return originalCreateElement.call(document, tagName);
  });
});

afterEach(() => {
  document.createElement = originalCreateElement;
});

describe('CompositeImageService', () => {
  describe('createComposite', () => {
    test('should create composite with base image only when no patches exist', async () => {
      const baseImage = new MockImage(800, 600) as any;
      const patches: InpaintedPatch[] = [];
      const patchImages = new Map<string, HTMLImageElement>();

      const result = await compositeImageService.createComposite(baseImage, patches, patchImages);

      // Should draw base image
      expect(mockCanvas.context.drawImageCalls.length).toBe(1);
      expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
      expect(mockCanvas.context.drawImageCalls[0].x).toBe(0);
      expect(mockCanvas.context.drawImageCalls[0].y).toBe(0);

      // Should return valid result
      expect(result.canvas).toBe(mockCanvas);
      expect(result.dataUrl).toBe('data:image/png;base64,mockBase64Data');
      expect(result.base64).toBe('mockBase64Data');
    });

    test('should composite base image with single patch', async () => {
      const baseImage = new MockImage(800, 600) as any;
      const patchImage = new MockImage(100, 100) as any;
      
      const patches: InpaintedPatch[] = [
        {
          id: 'patch-1',
          url: 'http://example.com/patch1.png',
          x: 50,
          y: 50,
          width: 100,
          height: 100,
          timestamp: Date.now(),
        },
      ];
      
      const patchImages = new Map<string, HTMLImageElement>([
        ['patch-1', patchImage],
      ]);

      const result = await compositeImageService.createComposite(baseImage, patches, patchImages);

      // Should draw base image first, then patch
      expect(mockCanvas.context.drawImageCalls.length).toBe(2);
      
      // First call: base image
      expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
      
      // Second call: patch
      expect(mockCanvas.context.drawImageCalls[1].img).toBe(patchImage);
      expect(mockCanvas.context.drawImageCalls[1].x).toBe(50);
      expect(mockCanvas.context.drawImageCalls[1].y).toBe(50);
      expect(mockCanvas.context.drawImageCalls[1].width).toBe(100);
      expect(mockCanvas.context.drawImageCalls[1].height).toBe(100);
    });

    test('should render patches in chronological order (Requirement 2.3)', async () => {
      const baseImage = new MockImage(800, 600) as any;
      const patch1Image = new MockImage(100, 100) as any;
      const patch2Image = new MockImage(100, 100) as any;
      const patch3Image = new MockImage(100, 100) as any;
      
      // Create patches with different timestamps (not in order)
      const patches: InpaintedPatch[] = [
        {
          id: 'patch-2',
          url: 'http://example.com/patch2.png',
          x: 100,
          y: 100,
          width: 100,
          height: 100,
          timestamp: 2000, // Middle timestamp
        },
        {
          id: 'patch-1',
          url: 'http://example.com/patch1.png',
          x: 50,
          y: 50,
          width: 100,
          height: 100,
          timestamp: 1000, // Oldest timestamp
        },
        {
          id: 'patch-3',
          url: 'http://example.com/patch3.png',
          x: 150,
          y: 150,
          width: 100,
          height: 100,
          timestamp: 3000, // Newest timestamp
        },
      ];
      
      const patchImages = new Map<string, HTMLImageElement>([
        ['patch-1', patch1Image],
        ['patch-2', patch2Image],
        ['patch-3', patch3Image],
      ]);

      await compositeImageService.createComposite(baseImage, patches, patchImages);

      // Should draw base image + 3 patches = 4 calls
      expect(mockCanvas.context.drawImageCalls.length).toBe(4);
      
      // Verify order: base, then patches sorted by timestamp (oldest first)
      expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
      expect(mockCanvas.context.drawImageCalls[1].img).toBe(patch1Image); // timestamp 1000
      expect(mockCanvas.context.drawImageCalls[2].img).toBe(patch2Image); // timestamp 2000
      expect(mockCanvas.context.drawImageCalls[3].img).toBe(patch3Image); // timestamp 3000
    });

    test('should handle missing patch images gracefully', async () => {
      const baseImage = new MockImage(800, 600) as any;
      const patch1Image = new MockImage(100, 100) as any;
      
      const patches: InpaintedPatch[] = [
        {
          id: 'patch-1',
          url: 'http://example.com/patch1.png',
          x: 50,
          y: 50,
          width: 100,
          height: 100,
          timestamp: 1000,
        },
        {
          id: 'patch-2',
          url: 'http://example.com/patch2.png',
          x: 100,
          y: 100,
          width: 100,
          height: 100,
          timestamp: 2000,
        },
      ];
      
      // Only provide image for patch-1, not patch-2
      const patchImages = new Map<string, HTMLImageElement>([
        ['patch-1', patch1Image],
      ]);

      const result = await compositeImageService.createComposite(baseImage, patches, patchImages);

      // Should draw base image + only the available patch
      expect(mockCanvas.context.drawImageCalls.length).toBe(2);
      expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
      expect(mockCanvas.context.drawImageCalls[1].img).toBe(patch1Image);
      
      // Should still return valid result
      expect(result.canvas).toBe(mockCanvas);
    });
  });

  describe('createCompositeImage', () => {
    test('should return HTMLImageElement with composite data', async () => {
      const baseImage = new MockImage(800, 600) as any;
      const patches: InpaintedPatch[] = [];
      const patchImages = new Map<string, HTMLImageElement>();

      // Mock Image constructor
      const mockImageInstance = new MockImage() as any;
      const originalImage = global.Image;
      global.Image = jest.fn(() => mockImageInstance) as any;

      // Trigger onload immediately
      setTimeout(() => {
        if (mockImageInstance.onload) {
          mockImageInstance.onload();
        }
      }, 0);

      const result = await compositeImageService.createCompositeImage(baseImage, patches, patchImages);

      expect(result).toBe(mockImageInstance);
      expect(mockImageInstance.src).toBe('data:image/png;base64,mockBase64Data');

      // Restore
      global.Image = originalImage;
    });
  });
});
