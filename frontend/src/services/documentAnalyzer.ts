/**
 * Enhanced Document Analyzer with Hybrid Color Matching
 */

export interface DocumentAnalysisResult {
  averageTextColor: string;
  paperBrightness: number;
  textureIntensity: number;
  recommendedBlurRadius: number;
  recommendedOpacity: number;
  recommendedRotation: number;
  noiseIntensity: number;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

const INK_COLORS = [
  { name: 'Black', hex: '#1a1a1a', rgb: { r: 26, g: 26, b: 26 }, threshold: 30 },
  { name: 'Blue-Black', hex: '#1a1a2e', rgb: { r: 26, g: 26, b: 46 }, threshold: 40 },
  { name: 'Blue', hex: '#0f3460', rgb: { r: 15, g: 52, b: 96 }, threshold: 50 },
  { name: 'Pencil', hex: '#4a4a4a', rgb: { r: 74, g: 74, b: 74 }, threshold: 35 },
  { name: 'Dark Gray', hex: '#2a2e34', rgb: { r: 42, g: 46, b: 52 }, threshold: 35 },
];

export class DocumentAnalyzer {
  analyzeDocument(image: HTMLImageElement): DocumentAnalysisResult {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Failed to create canvas context for analysis');
    }

    ctx.drawImage(image, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    const histogramColor = this.analyzeHistogram(data);
    const edgeColor = this.detectTextEdges(data, canvas.width, canvas.height);
    const blendedColor = this.blendColors(histogramColor, edgeColor, 0.7);
    const validatedColor = this.validateInkColor(blendedColor);

    const paperBrightness = this.analyzePaperBrightness(data);
    const textureIntensity = this.analyzeTexture(data);

    return {
      averageTextColor: validatedColor,
      paperBrightness,
      textureIntensity,
      recommendedBlurRadius: 0.3 + (textureIntensity / 100) * 0.3, // 0.3-0.6 range
      recommendedOpacity: 0.95, // High opacity, no multiply needed
      recommendedRotation: (Math.random() - 0.5) * 1.5,
      noiseIntensity: Math.round(2 + (textureIntensity / 100) * 6),
    };
  }

  private analyzeHistogram(data: Uint8ClampedArray): RGB {
    const colorBuckets = new Map<string, number>();

    for (let i = 0; i < data.length; i += 40) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const brightness = (r + g + b) / 3;

      // FIXED: Use 80 threshold to capture dark handwriting (black/blue-black/dark blue)
      // Most handwriting is below 80 brightness, paper is above 180
      if (brightness < 80) {
        const bucketR = Math.floor(r / 16) * 16;
        const bucketG = Math.floor(g / 16) * 16;
        const bucketB = Math.floor(b / 16) * 16;
        const key = `${bucketR},${bucketG},${bucketB}`;
        colorBuckets.set(key, (colorBuckets.get(key) || 0) + 1);
      }
    }

    let maxCount = 0;
    let mostCommonColor = '42,46,52';

    for (const [color, count] of colorBuckets.entries()) {
      if (count > maxCount) {
        maxCount = count;
        mostCommonColor = color;
      }
    }

    const [r, g, b] = mostCommonColor.split(',').map(Number);
    return { r, g, b };
  }

  private detectTextEdges(data: Uint8ClampedArray, width: number, height: number): RGB {
    const textPixels: RGB[] = [];

    for (let y = 1; y < height - 1; y += 10) {
      for (let x = 1; x < width - 1; x += 10) {
        const i = (y * width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const brightness = (r + g + b) / 3;

        const i_right = i + 4;
        const brightness_right = (data[i_right] + data[i_right + 1] + data[i_right + 2]) / 3;
        const contrast = Math.abs(brightness - brightness_right);

        // FIXED: Use 80 threshold to capture dark handwriting edges
        if (contrast > 50 && brightness < 80) {
          textPixels.push({ r, g, b });
        }
      }
    }

    if (textPixels.length === 0) {
      return { r: 42, g: 46, b: 52 };
    }

    const avgR = Math.round(textPixels.reduce((sum, p) => sum + p.r, 0) / textPixels.length);
    const avgG = Math.round(textPixels.reduce((sum, p) => sum + p.g, 0) / textPixels.length);
    const avgB = Math.round(textPixels.reduce((sum, p) => sum + p.b, 0) / textPixels.length);

    return { r: avgR, g: avgG, b: avgB };
  }

  private blendColors(color1: RGB, color2: RGB, weight1: number): RGB {
    const weight2 = 1 - weight1;
    return {
      r: Math.round(color1.r * weight1 + color2.r * weight2),
      g: Math.round(color1.g * weight1 + color2.g * weight2),
      b: Math.round(color1.b * weight1 + color2.b * weight2),
    };
  }

  private validateInkColor(color: RGB): string {
    let closestInk = INK_COLORS[0];
    let minDistance = Infinity;

    INK_COLORS.forEach((ink) => {
      const distance = this.colorDistance(color, ink.rgb);
      if (distance < minDistance && distance < ink.threshold) {
        minDistance = distance;
        closestInk = ink;
      }
    });

    if (minDistance < closestInk.threshold) {
      return closestInk.hex;
    }

    return this.rgbToHex(color.r, color.g, color.b);
  }

  private colorDistance(c1: RGB, c2: RGB): number {
    return Math.sqrt(
      Math.pow(c1.r - c2.r, 2) + Math.pow(c1.g - c2.g, 2) + Math.pow(c1.b - c2.b, 2)
    );
  }

  private analyzePaperBrightness(data: Uint8ClampedArray): number {
    let totalBrightness = 0;
    let lightPixelCount = 0;

    for (let i = 0; i < data.length; i += 40) {
      const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (brightness > 150) {
        totalBrightness += brightness;
        lightPixelCount++;
      }
    }

    if (lightPixelCount === 0) return 85;
    return Math.round((totalBrightness / lightPixelCount / 255) * 100);
  }

  private analyzeTexture(data: Uint8ClampedArray): number {
    let textureVariance = 0;
    let previousBrightness = 0;
    let pixelCount = 0;

    for (let i = 0; i < data.length; i += 40) {
      const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (pixelCount > 0) {
        textureVariance += Math.abs(brightness - previousBrightness);
      }
      previousBrightness = brightness;
      pixelCount++;
    }

    return Math.min(100, Math.round((textureVariance / pixelCount / 50) * 100));
  }

  private rgbToHex(r: number, g: number, b: number): string {
    const toHex = (n: number) => {
      const hex = Math.max(0, Math.min(255, n)).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  getDefaultSettings(): DocumentAnalysisResult {
    return {
      averageTextColor: '#2a2e34',
      paperBrightness: 85,
      textureIntensity: 50,
      recommendedBlurRadius: 0.4,
      recommendedOpacity: 0.95,
      recommendedRotation: 0,
      noiseIntensity: 5,
    };
  }
}

export const documentAnalyzer = new DocumentAnalyzer();
