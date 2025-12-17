/**
 * Ink Color Extractor using K-means clustering
 * Detects dominant ink and paper colors from document images
 */

export interface InkColorResult {
  inkColor: string; // hex color
  paperColor: string; // hex color
  confidence: number; // 0-1
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

export class InkColorExtractor {
  private readonly DEFAULT_INK_COLOR = '#2a2e34';
  private readonly K = 5; // Increased clusters to better capture colored ink
  private readonly MAX_ITERATIONS = 20;
  private readonly CONFIDENCE_THRESHOLD = 0.25; // Lower threshold

  /**
   * Extract ink color from document image using k-means clustering
   */
  extractInkColor(imageData: ImageData): InkColorResult {
    // Sample pixels from the image (every 4th pixel for performance)
    const pixels = this.samplePixels(imageData);

    if (pixels.length === 0) {
      return {
        inkColor: this.DEFAULT_INK_COLOR,
        paperColor: '#f5f0e8',
        confidence: 0,
      };
    }

    // Run k-means clustering to find 3 dominant colors
    const clusters = this.kMeansClustering(pixels, this.K, this.MAX_ITERATIONS);

    // Identify which cluster is ink vs paper
    const result = this.identifyInkAndPaper(clusters, pixels);

    return result;
  }

  /**
   * Sample pixels from image data for clustering
   */
  private samplePixels(imageData: ImageData): RGB[] {
    const pixels: RGB[] = [];
    const data = imageData.data;

    // Sample every 4th pixel for performance
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];

      // Skip transparent pixels
      if (a < 128) continue;

      pixels.push({ r, g, b });
    }

    return pixels;
  }

  /**
   * K-means clustering implementation
   */
  private kMeansClustering(pixels: RGB[], k: number, maxIterations: number): RGB[] {
    if (pixels.length < k) {
      return pixels.slice(0, k);
    }

    // Initialize centroids using k-means++ for better initial placement
    let centroids = this.initializeCentroidsKMeansPlusPlus(pixels, k);

    for (let iteration = 0; iteration < maxIterations; iteration++) {
      // Assign each pixel to nearest centroid
      const assignments = pixels.map((pixel) => this.findNearestCentroid(pixel, centroids));

      // Calculate new centroids
      const newCentroids: RGB[] = [];
      for (let i = 0; i < k; i++) {
        const clusterPixels = pixels.filter((_, idx) => assignments[idx] === i);

        if (clusterPixels.length === 0) {
          // Keep old centroid if cluster is empty
          newCentroids.push(centroids[i]);
        } else {
          // Calculate mean of cluster
          const sumR = clusterPixels.reduce((sum, p) => sum + p.r, 0);
          const sumG = clusterPixels.reduce((sum, p) => sum + p.g, 0);
          const sumB = clusterPixels.reduce((sum, p) => sum + p.b, 0);

          newCentroids.push({
            r: Math.round(sumR / clusterPixels.length),
            g: Math.round(sumG / clusterPixels.length),
            b: Math.round(sumB / clusterPixels.length),
          });
        }
      }

      // Check for convergence
      if (this.centroidsConverged(centroids, newCentroids)) {
        break;
      }

      centroids = newCentroids;
    }

    return centroids;
  }

  /**
   * Initialize centroids using k-means++ algorithm for better initial placement
   */
  private initializeCentroidsKMeansPlusPlus(pixels: RGB[], k: number): RGB[] {
    const centroids: RGB[] = [];

    // Choose first centroid randomly
    centroids.push(pixels[Math.floor(Math.random() * pixels.length)]);

    // Choose remaining centroids with probability proportional to distance squared
    for (let i = 1; i < k; i++) {
      const distances = pixels.map((pixel) => {
        const minDist = Math.min(
          ...centroids.map((centroid) => this.colorDistance(pixel, centroid))
        );
        return minDist * minDist;
      });

      const totalDistance = distances.reduce((sum, d) => sum + d, 0);
      let random = Math.random() * totalDistance;

      for (let j = 0; j < pixels.length; j++) {
        random -= distances[j];
        if (random <= 0) {
          centroids.push(pixels[j]);
          break;
        }
      }
    }

    return centroids;
  }

  /**
   * Find nearest centroid for a pixel
   */
  private findNearestCentroid(pixel: RGB, centroids: RGB[]): number {
    let minDistance = Infinity;
    let nearestIndex = 0;

    centroids.forEach((centroid, index) => {
      const distance = this.colorDistance(pixel, centroid);
      if (distance < minDistance) {
        minDistance = distance;
        nearestIndex = index;
      }
    });

    return nearestIndex;
  }

  /**
   * Check if centroids have converged
   */
  private centroidsConverged(old: RGB[], newCentroids: RGB[]): boolean {
    const threshold = 1; // 1 unit change in RGB space

    for (let i = 0; i < old.length; i++) {
      const distance = this.colorDistance(old[i], newCentroids[i]);
      if (distance > threshold) {
        return false;
      }
    }

    return true;
  }

  /**
   * Calculate Euclidean distance between two colors
   */
  private colorDistance(c1: RGB, c2: RGB): number {
    return Math.sqrt(
      Math.pow(c1.r - c2.r, 2) + Math.pow(c1.g - c2.g, 2) + Math.pow(c1.b - c2.b, 2)
    );
  }

  /**
   * Identify which cluster represents ink vs paper
   * V3: Much more aggressive blue/purple ink detection
   */
  private identifyInkAndPaper(clusters: RGB[], _pixels: RGB[]): InkColorResult {
    // Analyze each cluster for ink-like properties
    const analyzedClusters = clusters.map((cluster, index) => {
      const brightness = this.getBrightness(cluster);
      const saturation = this.getSaturation(cluster);
      const hue = this.getHue(cluster);
      
      // Multiple ways to detect blue/purple:
      // 1. Blue channel is highest
      const blueIsMax = cluster.b >= cluster.r && cluster.b >= cluster.g;
      // 2. Blue channel dominates (even slightly)
      const blueDominant = cluster.b > cluster.r * 0.95 && cluster.b > cluster.g * 0.85;
      // 3. Hue is in blue/purple range (180-320 degrees)
      const isBlueHue = hue >= 180 && hue <= 320;
      // 4. Has more blue than red (cool color)
      const isCoolColor = cluster.b > cluster.r;
      
      let inkScore = 0;
      
      // PRIORITY 1: Blue channel is the maximum AND not too bright (definitely blue ink)
      if (blueIsMax && brightness < 200 && saturation > 0.03) {
        inkScore = 200 + saturation * 100 + (200 - brightness) / 2;
        console.log('[InkExtractor] BLUE-MAX cluster:', this.rgbToHex(cluster), 'score:', Math.round(inkScore));
      }
      // PRIORITY 2: Blue dominant with any saturation
      else if (blueDominant && brightness < 210 && saturation > 0.02) {
        inkScore = 160 + saturation * 80 + (210 - brightness) / 3;
        console.log('[InkExtractor] Blue-dominant cluster:', this.rgbToHex(cluster), 'score:', Math.round(inkScore));
      }
      // PRIORITY 3: Blue hue with saturation
      else if (isBlueHue && saturation > 0.04) {
        inkScore = 130 + saturation * 70;
      }
      // PRIORITY 4: Cool color (more blue than red) with saturation
      else if (isCoolColor && saturation > 0.06 && brightness < 200) {
        inkScore = 100 + saturation * 60;
      }
      // PRIORITY 5: Any saturated color (colored ink)
      else if (saturation > 0.12) {
        inkScore = 70 + saturation * 40;
      }
      // PRIORITY 6: Dark pixels (black ink) - LOWER priority than colored ink
      else if (brightness < 80) {
        inkScore = 35 + (80 - brightness) / 3;
      }
      // Medium dark with some saturation
      else if (brightness < 140 && saturation > 0.03) {
        inkScore = 20 + saturation * 25;
      }
      
      // Paper score: high brightness, low saturation, warm colors
      let paperScore = 0;
      if (brightness > 170 && saturation < 0.20) {
        paperScore = brightness;
        // Boost if it's a warm/neutral color (paper-like)
        if (cluster.r >= cluster.b) {
          paperScore += 30;
        }
      }
      
      return {
        cluster,
        brightness,
        saturation,
        hue,
        blueIsMax,
        blueDominant,
        isCoolColor,
        inkScore,
        paperScore,
        index,
      };
    });

    // Sort by ink score (highest first) to find ink
    const sortedByInk = [...analyzedClusters].sort((a, b) => b.inkScore - a.inkScore);
    // Sort by paper score (highest first) to find paper
    const sortedByPaper = [...analyzedClusters].sort((a, b) => b.paperScore - a.paperScore);

    const inkCluster = sortedByInk[0].cluster;
    const paperCluster = sortedByPaper[0].cluster;

    console.log('[InkExtractor] ═══════════════════════════════════════');
    console.log('[InkExtractor] Cluster Analysis (K=' + clusters.length + '):');
    analyzedClusters.forEach(c => {
      const flags = [
        c.blueIsMax ? 'BlueMax' : '',
        c.blueDominant ? 'BlueDom' : '',
        c.isCoolColor ? 'Cool' : '',
      ].filter(Boolean).join(',') || '-';
      console.log(`  ${this.rgbToHex(c.cluster)} RGB(${c.cluster.r},${c.cluster.g},${c.cluster.b}) B:${Math.round(c.brightness)} S:${Math.round(c.saturation * 100)}% H:${Math.round(c.hue)}° [${flags}] Ink:${Math.round(c.inkScore)} Paper:${Math.round(c.paperScore)}`);
    });
    console.log('[InkExtractor] ➜ Selected INK:', this.rgbToHex(inkCluster));
    console.log('[InkExtractor] ➜ Selected PAPER:', this.rgbToHex(paperCluster));
    console.log('[InkExtractor] ═══════════════════════════════════════');

    // Calculate confidence
    const separation = this.colorDistance(inkCluster, paperCluster);
    const maxSeparation = Math.sqrt(3 * 255 * 255);
    const confidence = Math.min(1, separation / (maxSeparation * 0.35));

    // If confidence is too low, use default
    if (confidence < this.CONFIDENCE_THRESHOLD) {
      console.log('[InkExtractor] Low confidence (' + confidence.toFixed(2) + '), using default');
      return {
        inkColor: this.DEFAULT_INK_COLOR,
        paperColor: this.rgbToHex(paperCluster),
        confidence,
      };
    }

    return {
      inkColor: this.rgbToHex(inkCluster),
      paperColor: this.rgbToHex(paperCluster),
      confidence,
    };
  }

  /**
   * Get saturation of a color (0-1)
   */
  private getSaturation(color: RGB): number {
    const r = color.r / 255;
    const g = color.g / 255;
    const b = color.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    
    if (max === min) return 0;
    
    const l = (max + min) / 2;
    return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
  }

  /**
   * Get hue of a color (0-360 degrees)
   */
  private getHue(color: RGB): number {
    const r = color.r / 255;
    const g = color.g / 255;
    const b = color.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    
    if (max === min) return 0;
    
    const d = max - min;
    let h = 0;
    
    if (max === r) {
      h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    } else if (max === g) {
      h = ((b - r) / d + 2) / 6;
    } else {
      h = ((r - g) / d + 4) / 6;
    }
    
    return h * 360;
  }

  /**
   * Calculate brightness of a color (0-255)
   */
  private getBrightness(color: RGB): number {
    return (color.r + color.g + color.b) / 3;
  }

  /**
   * Convert RGB to hex color string
   */
  private rgbToHex(color: RGB): string {
    const toHex = (n: number) => {
      const hex = Math.max(0, Math.min(255, Math.round(n))).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
  }
}

export const inkColorExtractor = new InkColorExtractor();
