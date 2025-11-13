/**
 * Realistic Text Renderer
 * 
 * Applies all realistic effects to text:
 * - Multiply blend mode
 * - Subtle blur
 * - Noise texture
 * - Natural rotation
 * - Optimal opacity
 */

import Konva from 'konva';

export interface RealisticTextSettings {
  color: string;
  opacity: number;
  blurRadius: number;
  rotation: number;
  noiseIntensity: number;
}

export class RealisticTextRenderer {
  private noiseCanvas: HTMLCanvasElement | null = null;
  private noisePattern: CanvasPattern | null = null;

  /**
   * Create noise texture once and reuse
   */
  private createNoiseTexture(intensity: number = 5): HTMLCanvasElement {
    if (this.noiseCanvas) {
      return this.noiseCanvas;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 100;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Failed to create noise texture context');
    }

    const imageData = ctx.createImageData(100, 100);
    const data = imageData.data;

    // Generate random noise
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * intensity;
      data[i] = 128 + noise; // R
      data[i + 1] = 128 + noise; // G
      data[i + 2] = 128 + noise; // B
      data[i + 3] = 10; // Very subtle alpha
    }

    ctx.putImageData(imageData, 0, 0);
    this.noiseCanvas = canvas;

    return canvas;
  }

  /**
   * Apply realistic effects to a Konva Text node
   */
  applyRealisticEffects(
    textNode: Konva.Text,
    settings: RealisticTextSettings
  ): void {
    // 1. Set color
    textNode.fill(settings.color);

    // 2. Set opacity
    textNode.opacity(settings.opacity);

    // 3. Apply blur filter
    textNode.filters([Konva.Filters.Blur]);
    textNode.blurRadius(settings.blurRadius);

    // 4. Apply multiply blend mode (will be applied to parent Group)
    // Note: This is handled by the Group wrapper in CanvasEditor

    // 5. Cache the text node for filter performance
    textNode.cache();

    // 6. Force redraw
    textNode.getLayer()?.batchDraw();
  }

  /**
   * Apply noise texture overlay to text
   * Note: This is applied via canvas composite operations
   */
  applyNoiseTexture(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    intensity: number
  ): void {
    const noiseCanvas = this.createNoiseTexture(intensity);

    ctx.save();
    ctx.globalAlpha = 0.05; // Very subtle
    ctx.globalCompositeOperation = 'overlay';

    // Create pattern if not exists
    if (!this.noisePattern) {
      this.noisePattern = ctx.createPattern(noiseCanvas, 'repeat');
    }

    if (this.noisePattern) {
      ctx.fillStyle = this.noisePattern;
      ctx.fillRect(x, y, width, height);
    }

    ctx.restore();
  }

  /**
   * Calculate natural rotation for text element
   */
  calculateNaturalRotation(): number {
    // Random rotation between -0.75 and +0.75 degrees
    return (Math.random() - 0.5) * 1.5;
  }

  /**
   * Apply subtle shadow for depth
   */
  applyShadow(textNode: Konva.Text, _color: string): void {
    textNode.shadowColor('rgba(0,0,0,0.08)');
    textNode.shadowBlur(0.8);
    textNode.shadowOffsetY(0.3);
  }

  /**
   * Apply edge softening
   */
  applyEdgeSoftening(textNode: Konva.Text, color: string): void {
    textNode.stroke(color);
    textNode.strokeWidth(0.3);
  }

  /**
   * Get optimal settings for different writing tools
   */
  getPresetSettings(preset: 'ballpoint' | 'pencil' | 'marker' | 'fountain-pen'): Partial<RealisticTextSettings> {
    const presets = {
      ballpoint: {
        color: '#1a1a2e',
        opacity: 0.92,
        blurRadius: 0.25,
        noiseIntensity: 4,
      },
      pencil: {
        color: '#4a4a4a',
        opacity: 0.75,
        blurRadius: 0.4,
        noiseIntensity: 6,
      },
      marker: {
        color: '#000000',
        opacity: 0.98,
        blurRadius: 0.15,
        noiseIntensity: 2,
      },
      'fountain-pen': {
        color: '#0f3460',
        opacity: 0.95,
        blurRadius: 0.5,
        noiseIntensity: 5,
      },
    };

    return presets[preset];
  }

  /**
   * Clear cached noise texture
   */
  clearCache(): void {
    this.noiseCanvas = null;
    this.noisePattern = null;
  }
}

// Export singleton instance
export const realisticTextRenderer = new RealisticTextRenderer();
