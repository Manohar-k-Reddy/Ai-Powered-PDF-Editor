/**
 * Enhanced Document Analyzer with K-means Color Extraction
 */

import { inkColorExtractor, InkColorResult } from './inkColorExtractor';

export interface DocumentAnalysisResult {
  averageTextColor: string;
  paperBrightness: number;
  textureIntensity: number;
  recommendedBlurRadius: number;
  recommendedOpacity: number;
  recommendedRotation: number;
  noiseIntensity: number;
}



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

    // Use k-means clustering for ink color extraction
    const inkColorResult: InkColorResult = inkColorExtractor.extractInkColor(imageData);
    
    // Fallback to default color if confidence is too low
    const averageTextColor = inkColorResult.confidence >= 0.3 
      ? inkColorResult.inkColor 
      : '#2a2e34';

    const paperBrightness = this.analyzePaperBrightness(data);
    const textureIntensity = this.analyzeTexture(data);

    return {
      averageTextColor,
      paperBrightness,
      textureIntensity,
      recommendedBlurRadius: 0.3 + (textureIntensity / 100) * 0.3, // 0.3-0.6 range
      recommendedOpacity: 0.95, // High opacity, no multiply needed
      recommendedRotation: (Math.random() - 0.5) * 1.5,
      noiseIntensity: Math.round(2 + (textureIntensity / 100) * 6),
    };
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
