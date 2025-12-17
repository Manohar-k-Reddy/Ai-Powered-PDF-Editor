/**
 * Local Ink Sampler V4
 * Fixed: Better detection of COLORED ink (blue, purple, red)
 * The key insight: colored ink has HIGH SATURATION, not just low brightness
 */

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSL {
  h: number;
  s: number;
  l: number;
}

export interface LocalInkSample {
  inkColor: string;
  paperColor: string;
  confidence: number;
  grainIntensity: number;
}

export class LocalInkSampler {
  private readonly SAMPLE_RADIUS = 120; // Larger radius to find more ink
  private cachedCanvas: HTMLCanvasElement | null = null;
  private cachedImageSrc: string | null = null;

  sampleInkAtPosition(
    image: HTMLImageElement,
    clickX: number,
    clickY: number
  ): LocalInkSample {
    console.log('[InkSampler] Sampling at:', clickX, clickY);

    try {
      const canvas = this.getOrCreateCanvas(image);
      if (!canvas) {
        return this.getDefaultSample();
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        return this.getDefaultSample();
      }

      const startX = Math.max(0, Math.floor(clickX - this.SAMPLE_RADIUS));
      const startY = Math.max(0, Math.floor(clickY - this.SAMPLE_RADIUS));
      const endX = Math.min(canvas.width, Math.ceil(clickX + this.SAMPLE_RADIUS));
      const endY = Math.min(canvas.height, Math.ceil(clickY + this.SAMPLE_RADIUS));
      const width = endX - startX;
      const height = endY - startY;

      if (width <= 0 || height <= 0) {
        return this.getDefaultSample();
      }


      let imageData: ImageData;
      try {
        imageData = ctx.getImageData(startX, startY, width, height);
      } catch (e) {
        console.error('[InkSampler] CORS error:', e);
        return this.getDefaultSample();
      }

      return this.analyzePixels(imageData.data);

    } catch (error) {
      console.error('[InkSampler] Error:', error);
      return this.getDefaultSample();
    }
  }

  private getOrCreateCanvas(image: HTMLImageElement): HTMLCanvasElement | null {
    if (this.cachedCanvas && this.cachedImageSrc === image.src) {
      return this.cachedCanvas;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;

      ctx.drawImage(image, 0, 0);
      this.cachedCanvas = canvas;
      this.cachedImageSrc = image.src;
      return canvas;
    } catch (e) {
      return null;
    }
  }

  private analyzePixels(data: Uint8ClampedArray): LocalInkSample {
    const pixels: RGB[] = [];

    for (let i = 0; i < data.length; i += 4) {
      pixels.push({ r: data[i], g: data[i + 1], b: data[i + 2] });
    }

    if (pixels.length === 0) {
      return this.getDefaultSample();
    }

    console.log('[InkSampler] Analyzing', pixels.length, 'pixels');

    // Step 1: Find paper color (brightest pixels with low saturation)
    const paperColor = this.findPaperColor(pixels);
    console.log('[InkSampler] Paper:', this.rgbToHex(paperColor));

    // Step 2: Find ink using multiple strategies
    const inkColor = this.findInkColor(pixels, paperColor);
    const inkHex = this.rgbToHex(inkColor);
    const inkHsl = this.rgbToHsl(inkColor);
    console.log('[InkSampler] Ink:', inkHex, 'HSL:', Math.round(inkHsl.h * 360) + '°', Math.round(inkHsl.s * 100) + '%', Math.round(inkHsl.l * 100) + '%');

    const separation = this.colorDistance(inkColor, paperColor);
    const confidence = Math.min(1, separation / 50); // Lower divisor for better confidence
    const grainIntensity = this.calculateGrain(pixels);

    return {
      inkColor: inkHex,
      paperColor: this.rgbToHex(paperColor),
      confidence,
      grainIntensity,
    };
  }


  /**
   * Find paper color - brightest pixels with LOW saturation
   */
  private findPaperColor(pixels: RGB[]): RGB {
    // Filter for bright, low-saturation pixels (paper)
    const paperCandidates = pixels.filter(p => {
      const brightness = (p.r + p.g + p.b) / 3;
      const hsl = this.rgbToHsl(p);
      return brightness > 180 && hsl.s < 0.2; // Bright and not colorful
    });

    if (paperCandidates.length > 10) {
      return this.averageColor(paperCandidates);
    }

    // Fallback: just use brightest pixels
    const sorted = [...pixels].sort((a, b) => {
      const brightA = (a.r + a.g + a.b) / 3;
      const brightB = (b.r + b.g + b.b) / 3;
      return brightB - brightA;
    });
    return this.averageColor(sorted.slice(0, Math.floor(sorted.length * 0.2)));
  }

  /**
   * Find ink color using multiple strategies:
   * 1. Look for BLUE/PURPLE ink specifically (most common handwriting)
   * 2. Look for any SATURATED colors (colored ink)
   * 3. Look for DARK colors (black ink)
   * 4. Fallback to most different from paper
   */
  private findInkColor(pixels: RGB[], paperColor: RGB): RGB {
    // Strategy 1: Blue/Purple ink (hue 180-300 degrees = 0.5-0.83)
    const blueInkPixels: Array<{ pixel: RGB; score: number }> = [];
    
    // Strategy 2: Any saturated colored ink
    const saturatedPixels: Array<{ pixel: RGB; score: number }> = [];
    
    // Strategy 3: Dark pixels (black ink)
    const darkPixels: Array<{ pixel: RGB; score: number }> = [];

    for (const p of pixels) {
      const hsl = this.rgbToHsl(p);
      const brightness = (p.r + p.g + p.b) / 3;
      const distFromPaper = this.colorDistance(p, paperColor);

      // Blue/Purple ink detection (hue 180-300°, very low thresholds)
      const isBlueHue = hsl.h >= 0.5 && hsl.h <= 0.85;
      if (isBlueHue && hsl.s > 0.08 && brightness < 220 && distFromPaper > 15) {
        const score = hsl.s * (255 - brightness) * (distFromPaper / 50) * 2; // 2x boost for blue
        blueInkPixels.push({ pixel: p, score });
      }

      // Any saturated colored ink (lower threshold: 0.10)
      if (hsl.s > 0.10 && brightness < 210 && distFromPaper > 20) {
        const score = hsl.s * (255 - brightness) * (distFromPaper / 50);
        saturatedPixels.push({ pixel: p, score });
      }

      // Dark ink (black or very dark)
      if (brightness < 160 && distFromPaper > 35) {
        const score = (255 - brightness) * (distFromPaper / 50);
        darkPixels.push({ pixel: p, score });
      }
    }

    console.log('[InkSampler] Blue:', blueInkPixels.length, 'Saturated:', saturatedPixels.length, 'Dark:', darkPixels.length);

    // Priority 1: Blue/Purple ink (even just a few pixels)
    if (blueInkPixels.length > 5) {
      blueInkPixels.sort((a, b) => b.score - a.score);
      const top = blueInkPixels.slice(0, Math.max(5, Math.floor(blueInkPixels.length * 0.2)));
      console.log('[InkSampler] ✓ Using BLUE/PURPLE strategy');
      return this.averageColor(top.map(s => s.pixel));
    }

    // Priority 2: Any saturated colored ink
    if (saturatedPixels.length > 10) {
      saturatedPixels.sort((a, b) => b.score - a.score);
      const top = saturatedPixels.slice(0, Math.max(5, Math.floor(saturatedPixels.length * 0.2)));
      console.log('[InkSampler] ✓ Using SATURATED strategy');
      return this.averageColor(top.map(s => s.pixel));
    }

    // Priority 3: Dark pixels (black ink)
    if (darkPixels.length > 10) {
      darkPixels.sort((a, b) => b.score - a.score);
      const top = darkPixels.slice(0, Math.max(5, Math.floor(darkPixels.length * 0.2)));
      console.log('[InkSampler] ✓ Using DARK strategy');
      return this.averageColor(top.map(s => s.pixel));
    }

    // Priority 4: Fallback - most different from paper
    console.log('[InkSampler] ⚠ Using FALLBACK strategy');
    const byDistance = pixels
      .map(p => ({ pixel: p, dist: this.colorDistance(p, paperColor) }))
      .sort((a, b) => b.dist - a.dist);
    
    return this.averageColor(byDistance.slice(0, 20).map(d => d.pixel));
  }


  /**
   * Convert RGB to HSL
   */
  private rgbToHsl(rgb: RGB): HSL {
    const r = rgb.r / 255;
    const g = rgb.g / 255;
    const b = rgb.b / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;

    if (max === min) {
      return { h: 0, s: 0, l };
    }

    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    let h = 0;
    if (max === r) {
      h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    } else if (max === g) {
      h = ((b - r) / d + 2) / 6;
    } else {
      h = ((r - g) / d + 4) / 6;
    }

    return { h, s, l };
  }

  private calculateGrain(pixels: RGB[]): number {
    if (pixels.length < 10) return 0.3;
    const brightnesses = pixels.map(p => (p.r + p.g + p.b) / 3);
    const mean = brightnesses.reduce((a, b) => a + b, 0) / brightnesses.length;
    const variance = brightnesses.reduce((sum, b) => sum + Math.pow(b - mean, 2), 0) / brightnesses.length;
    return Math.min(1, Math.max(0.15, Math.sqrt(variance) / 30));
  }

  private averageColor(pixels: RGB[]): RGB {
    if (pixels.length === 0) return { r: 30, g: 30, b: 80 }; // Dark blue default
    const sum = pixels.reduce(
      (acc, p) => ({ r: acc.r + p.r, g: acc.g + p.g, b: acc.b + p.b }),
      { r: 0, g: 0, b: 0 }
    );
    return {
      r: Math.round(sum.r / pixels.length),
      g: Math.round(sum.g / pixels.length),
      b: Math.round(sum.b / pixels.length),
    };
  }

  private colorDistance(c1: RGB, c2: RGB): number {
    return Math.sqrt(
      Math.pow(c1.r - c2.r, 2) +
      Math.pow(c1.g - c2.g, 2) +
      Math.pow(c1.b - c2.b, 2)
    );
  }

  private rgbToHex(color: RGB): string {
    const toHex = (n: number) => {
      const hex = Math.max(0, Math.min(255, Math.round(n))).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
  }

  private getDefaultSample(): LocalInkSample {
    return {
      inkColor: '#1e1e52', // Dark blue - common for handwriting
      paperColor: '#f5f0e8',
      confidence: 0.3,
      grainIntensity: 0.35,
    };
  }

  clearCache(): void {
    this.cachedCanvas = null;
    this.cachedImageSrc = null;
  }
}

export const localInkSampler = new LocalInkSampler();
