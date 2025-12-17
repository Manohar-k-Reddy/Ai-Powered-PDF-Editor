/**
 * Cumulative Inpainting Tests
 * Tests for cumulative inpainting preservation
 * Validates Requirements 2.1, 2.2 - Property 3: Cumulative Inpainting Preservation
 * 
 * Property 3: For any sequence of N inpainting operations on the same page,
 * the Nth operation SHALL use a composite image containing all N-1 previous patches as its source.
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

// Mock canvas context to track draw operations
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

// Setup mocks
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

describe('Cumulative Inpainting Preservation', () => {
  /**
   * Test Case 1: First inpainting operation (N=1)
   * Should use base image only (no previous patches)
   */
  test('First inpainting operation should use base image only', async () => {
    const baseImage = new MockImage(800, 600) as any;
    const patches: InpaintedPatch[] = []; // No previous patches
    const patchImages = new Map<string, HTMLImageElement>();

    await compositeImageService.createComposite(baseImage, patches, patchImages);

    // Should only draw base image (no patches)
    expect(mockCanvas.context.drawImageCalls.length).toBe(1);
    expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
  });

  /**
   * Test Case 2: Second inpainting operation (N=2)
   * Should use composite of base + 1 previous patch
   */
  test('Second inpainting operation should include first patch in composite', async () => {
    const baseImage = new MockImage(800, 600) as any;
    const patch1Image = new MockImage(100, 100) as any;
    
    // Simulate state after first inpainting operation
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
    ];
    
    const patchImages = new Map<string, HTMLImageElement>([
      ['patch-1', patch1Image],
    ]);

    await compositeImageService.createComposite(baseImage, patches, patchImages);

    // Should draw base image + 1 patch
    expect(mockCanvas.context.drawImageCalls.length).toBe(2);
    expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
    expect(mockCanvas.context.drawImageCalls[1].img).toBe(patch1Image);
  });

  /**
   * Test Case 3: Third inpainting operation (N=3)
   * Should use composite of base + 2 previous patches
   */
  test('Third inpainting operation should include both previous patches in composite', async () => {
    const baseImage = new MockImage(800, 600) as any;
    const patch1Image = new MockImage(100, 100) as any;
    const patch2Image = new MockImage(100, 100) as any;
    
    // Simulate state after two inpainting operations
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
    
    const patchImages = new Map<string, HTMLImageElement>([
      ['patch-1', patch1Image],
      ['patch-2', patch2Image],
    ]);

    await compositeImageService.createComposite(baseImage, patches, patchImages);

    // Should draw base image + 2 patches
    expect(mockCanvas.context.drawImageCalls.length).toBe(3);
    expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
    expect(mockCanvas.context.drawImageCalls[1].img).toBe(patch1Image);
    expect(mockCanvas.context.drawImageCalls[2].img).toBe(patch2Image);
  });

  /**
   * Test Case 4: Nth inpainting operation with N-1 patches
   * Should include all N-1 previous patches in correct order
   */
  test('Nth inpainting operation should include all N-1 previous patches', async () => {
    const baseImage = new MockImage(800, 600) as any;
    const N = 5; // Simulate 5th inpainting operation
    
    // Create N-1 = 4 previous patches
    const patches: InpaintedPatch[] = [];
    const patchImages = new Map<string, HTMLImageElement>();
    
    for (let i = 1; i < N; i++) {
      const patchImage = new MockImage(100, 100) as any;
      const patch: InpaintedPatch = {
        id: `patch-${i}`,
        url: `http://example.com/patch${i}.png`,
        x: i * 50,
        y: i * 50,
        width: 100,
        height: 100,
        timestamp: i * 1000,
      };
      patches.push(patch);
      patchImages.set(patch.id, patchImage);
    }

    await compositeImageService.createComposite(baseImage, patches, patchImages);

    // Should draw base image + (N-1) patches = 1 + 4 = 5 draw calls
    expect(mockCanvas.context.drawImageCalls.length).toBe(N);
    
    // First call should be base image
    expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
    
    // Remaining calls should be patches in chronological order
    for (let i = 1; i < N; i++) {
      const patchImage = patchImages.get(`patch-${i}`);
      expect(mockCanvas.context.drawImageCalls[i].img).toBe(patchImage);
    }
  });

  /**
   * Test Case 5: Patches must be in chronological order (Requirement 2.3)
   * Even if patches array is unordered, composite should render in timestamp order
   */
  test('Composite should render patches in chronological order regardless of array order', async () => {
    const baseImage = new MockImage(800, 600) as any;
    const patch1Image = new MockImage(100, 100) as any;
    const patch2Image = new MockImage(100, 100) as any;
    const patch3Image = new MockImage(100, 100) as any;
    
    // Create patches in non-chronological order
    const patches: InpaintedPatch[] = [
      {
        id: 'patch-3',
        url: 'http://example.com/patch3.png',
        x: 150,
        y: 150,
        width: 100,
        height: 100,
        timestamp: 3000, // Newest
      },
      {
        id: 'patch-1',
        url: 'http://example.com/patch1.png',
        x: 50,
        y: 50,
        width: 100,
        height: 100,
        timestamp: 1000, // Oldest
      },
      {
        id: 'patch-2',
        url: 'http://example.com/patch2.png',
        x: 100,
        y: 100,
        width: 100,
        height: 100,
        timestamp: 2000, // Middle
      },
    ];
    
    const patchImages = new Map<string, HTMLImageElement>([
      ['patch-1', patch1Image],
      ['patch-2', patch2Image],
      ['patch-3', patch3Image],
    ]);

    await compositeImageService.createComposite(baseImage, patches, patchImages);

    // Should draw in chronological order: base, patch-1, patch-2, patch-3
    expect(mockCanvas.context.drawImageCalls.length).toBe(4);
    expect(mockCanvas.context.drawImageCalls[0].img).toBe(baseImage);
    expect(mockCanvas.context.drawImageCalls[1].img).toBe(patch1Image); // timestamp 1000
    expect(mockCanvas.context.drawImageCalls[2].img).toBe(patch2Image); // timestamp 2000
    expect(mockCanvas.context.drawImageCalls[3].img).toBe(patch3Image); // timestamp 3000
  });

  /**
   * Test Case 6: Overlapping patches
   * Newer patches should be drawn on top of older patches
   */
  test('Overlapping patches should render with newer patches on top', async () => {
    const baseImage = new MockImage(800, 600) as any;
    const patch1Image = new MockImage(100, 100) as any;
    const patch2Image = new MockImage(100, 100) as any;
    
    // Create two patches at the same position (overlapping)
    const patches: InpaintedPatch[] = [
      {
        id: 'patch-1',
        url: 'http://example.com/patch1.png',
        x: 100,
        y: 100,
        width: 100,
        height: 100,
        timestamp: 1000, // Older
      },
      {
        id: 'patch-2',
        url: 'http://example.com/patch2.png',
        x: 100, // Same position
        y: 100, // Same position
        width: 100,
        height: 100,
        timestamp: 2000, // Newer
      },
    ];
    
    const patchImages = new Map<string, HTMLImageElement>([
      ['patch-1', patch1Image],
      ['patch-2', patch2Image],
    ]);

    await compositeImageService.createComposite(baseImage, patches, patchImages);

    // Older patch should be drawn first, newer patch on top
    expect(mockCanvas.context.drawImageCalls[1].img).toBe(patch1Image); // Drawn first
    expect(mockCanvas.context.drawImageCalls[2].img).toBe(patch2Image); // Drawn on top
  });
});
