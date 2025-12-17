// Service for compositing base images with inpainted patches
// This ensures cumulative inpainting operations preserve previous edits

import { InpaintedPatch } from '../types/editor';

export interface CompositeResult {
  canvas: HTMLCanvasElement;
  dataUrl: string;
  base64: string;
}

class CompositeImageService {
  /**
   * Creates a composite image by merging a base image with all patches
   * Patches are rendered in chronological order (oldest first, newest on top)
   * 
   * @param baseImage - The original base image
   * @param patches - Array of inpainted patches to composite
   * @param patchImages - Map of patch IDs to loaded HTMLImageElements
   * @returns Promise resolving to CompositeResult with canvas, dataUrl, and base64
   */
  async createComposite(
    baseImage: HTMLImageElement,
    patches: InpaintedPatch[],
    patchImages: Map<string, HTMLImageElement>
  ): Promise<CompositeResult> {
    // Create canvas matching base image dimensions
    const canvas = document.createElement('canvas');
    canvas.width = baseImage.width;
    canvas.height = baseImage.height;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create canvas context for composite');
    }

    // Step 1: Draw base image
    ctx.drawImage(baseImage, 0, 0);

    // Step 2: Sort patches by timestamp (oldest first) to ensure correct rendering order
    const sortedPatches = [...patches].sort((a, b) => a.timestamp - b.timestamp);

    // Step 3: Draw all patches in chronological order
    for (const patch of sortedPatches) {
      const patchImg = patchImages.get(patch.id);
      if (patchImg) {
        ctx.drawImage(patchImg, patch.x, patch.y, patch.width, patch.height);
      } else {
        console.warn(`[CompositeImageService] Patch image not found for patch ${patch.id}`);
      }
    }

    // Convert canvas to data URL and base64
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1];

    return {
      canvas,
      dataUrl,
      base64,
    };
  }

  /**
   * Creates a composite image and returns it as an HTMLImageElement
   * Useful for caching the composite result
   * 
   * @param baseImage - The original base image
   * @param patches - Array of inpainted patches to composite
   * @param patchImages - Map of patch IDs to loaded HTMLImageElements
   * @returns Promise resolving to HTMLImageElement containing the composite
   */
  async createCompositeImage(
    baseImage: HTMLImageElement,
    patches: InpaintedPatch[],
    patchImages: Map<string, HTMLImageElement>
  ): Promise<HTMLImageElement> {
    const composite = await this.createComposite(baseImage, patches, patchImages);
    
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load composite image'));
      img.src = composite.dataUrl;
    });
  }
}

// Export singleton instance
export const compositeImageService = new CompositeImageService();
