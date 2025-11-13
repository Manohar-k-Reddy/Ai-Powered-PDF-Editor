/**
 * Advanced Realistic Handwriting Renderer
 * Implements micro-variations and natural imperfections for indistinguishable handwriting
 */

export interface RealisticRenderingConfig {
  // Character-level variations
  rotationVariance: number; // degrees, e.g., 0.5-2
  positionVarianceX: number; // pixels, e.g., 0.2-0.8
  positionVarianceY: number; // pixels, e.g., 0.3-1.0
  scaleVariance: number; // percentage, e.g., 0.02-0.05 (2-5%)
  
  // Ink effects
  inkBleedRadius: number; // pixels, e.g., 0.3-0.8
  inkOpacityVariance: number; // percentage, e.g., 0.05-0.15
  inkFeathering: number; // 0-1, strength of edge feathering
  
  // Stroke variations
  strokeWidthVariance: number; // percentage, e.g., 0.1-0.2
  
  // Paper interaction
  paperTextureInfluence: number; // 0-1, how much paper affects ink
  
  // Natural imperfections
  microJitter: number; // 0-1, tiny random movements
  pressureSimulation: boolean; // simulate pen pressure variations
}

export const PRESET_CONFIGS = {
  // Subtle - barely noticeable but adds realism
  subtle: {
    rotationVariance: 0.5,
    positionVarianceX: 0.3,
    positionVarianceY: 0.4,
    scaleVariance: 0.02,
    inkBleedRadius: 0.3,
    inkOpacityVariance: 0.05,
    inkFeathering: 0.3,
    strokeWidthVariance: 0.1,
    paperTextureInfluence: 0.2,
    microJitter: 0.3,
    pressureSimulation: true,
  } as RealisticRenderingConfig,
  
  // Moderate - noticeable handwriting characteristics
  moderate: {
    rotationVariance: 1.2,
    positionVarianceX: 0.5,
    positionVarianceY: 0.7,
    scaleVariance: 0.04,
    inkBleedRadius: 0.5,
    inkOpacityVariance: 0.1,
    inkFeathering: 0.5,
    strokeWidthVariance: 0.15,
    paperTextureInfluence: 0.4,
    microJitter: 0.5,
    pressureSimulation: true,
  } as RealisticRenderingConfig,
  
  // Strong - very natural, human-like variations
  strong: {
    rotationVariance: 2.0,
    positionVarianceX: 0.8,
    positionVarianceY: 1.0,
    scaleVariance: 0.05,
    inkBleedRadius: 0.8,
    inkOpacityVariance: 0.15,
    inkFeathering: 0.7,
    strokeWidthVariance: 0.2,
    paperTextureInfluence: 0.6,
    microJitter: 0.7,
    pressureSimulation: true,
  } as RealisticRenderingConfig,
};

/**
 * Seeded random number generator for consistent variations per character
 */
class SeededRandom {
  private seed: number;
  
  constructor(seed: number) {
    this.seed = seed;
  }
  
  next(): number {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }
  
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
}

/**
 * Calculate character-specific variations based on position and character
 */
export function calculateCharacterVariations(
  char: string,
  charIndex: number,
  config: RealisticRenderingConfig
): {
  rotation: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  opacity: number;
} {
  // Use character code + index as seed for consistent but varied results
  const seed = char.charCodeAt(0) * 1000 + charIndex;
  const rng = new SeededRandom(seed);
  
  // Calculate variations
  const rotation = rng.range(-config.rotationVariance, config.rotationVariance);
  const offsetX = rng.range(-config.positionVarianceX, config.positionVarianceX);
  const offsetY = rng.range(-config.positionVarianceY, config.positionVarianceY);
  const scale = 1 + rng.range(-config.scaleVariance, config.scaleVariance);
  const opacity = 1 - rng.range(0, config.inkOpacityVariance);
  
  return { rotation, offsetX, offsetY, scale, opacity };
}

/**
 * Calculate ink bleeding effect parameters
 */
export function calculateInkBleedEffect(
  config: RealisticRenderingConfig,
  fontSize: number
): {
  blurRadius: number;
  shadowLayers: Array<{ blur: number; opacity: number; offset: number }>;
} {
  const baseBlur = config.inkBleedRadius * (fontSize / 72); // Scale with font size
  
  // Multiple shadow layers for realistic ink bleeding
  const shadowLayers = [
    // Core shadow - darkest, smallest
    { blur: baseBlur * 0.5, opacity: 0.4, offset: 0 },
    // Mid shadow - medium spread
    { blur: baseBlur * 1.0, opacity: 0.25, offset: 0 },
    // Outer shadow - lightest, largest (feathering)
    { blur: baseBlur * 1.8, opacity: 0.15 * config.inkFeathering, offset: 0 },
  ];
  
  return {
    blurRadius: baseBlur,
    shadowLayers,
  };
}

/**
 * Generate paper texture noise pattern
 */
export function generatePaperTextureNoise(
  width: number,
  height: number,
  intensity: number
): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  
  if (!ctx) {
    throw new Error('Failed to create canvas context');
  }
  
  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;
  
  // Generate perlin-like noise for paper texture
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * intensity * 255;
    data[i] = 255 + noise;     // R
    data[i + 1] = 255 + noise; // G
    data[i + 2] = 255 + noise; // B
    data[i + 3] = 255;         // A
  }
  
  return imageData;
}

/**
 * Apply pressure simulation to stroke width
 */
export function calculatePressureVariation(
  charIndex: number,
  totalChars: number,
  config: RealisticRenderingConfig
): number {
  if (!config.pressureSimulation) return 1.0;
  
  // Simulate natural pressure variations
  // Start: medium pressure
  // Middle: varies
  // End: lighter pressure
  const position = charIndex / totalChars;
  
  // Base pressure curve (starts medium, ends lighter)
  const basePressure = 1.0 - (position * 0.2);
  
  // Add random variations
  const seed = charIndex * 7919; // Prime number for good distribution
  const rng = new SeededRandom(seed);
  const variation = rng.range(-config.strokeWidthVariance, config.strokeWidthVariance);
  
  return Math.max(0.7, Math.min(1.3, basePressure + variation));
}

/**
 * Calculate letter spacing variations for natural flow
 */
export function calculateLetterSpacing(
  char: string,
  nextChar: string | null,
  baseSpacing: number,
  config: RealisticRenderingConfig
): number {
  // Base spacing
  let spacing = baseSpacing;
  
  // Add micro-jitter
  const seed = char.charCodeAt(0) + (nextChar ? nextChar.charCodeAt(0) * 100 : 0);
  const rng = new SeededRandom(seed);
  const jitter = rng.range(-config.microJitter, config.microJitter);
  
  spacing += jitter;
  
  // Adjust for specific character pairs (kerning-like)
  if (nextChar) {
    const pair = char + nextChar;
    
    // Common pairs that should be closer
    const closerPairs = ['av', 'aw', 'ay', 'wa', 'we', 'wo', 'ya', 'yo', 'To', 'Ta'];
    if (closerPairs.includes(pair)) {
      spacing *= 0.9;
    }
    
    // Pairs that should be farther
    const fartherPairs = ['ff', 'll', 'tt'];
    if (fartherPairs.includes(pair)) {
      spacing *= 1.1;
    }
  }
  
  return spacing;
}

/**
 * Get realistic rendering configuration based on document analysis
 */
export function getRealisticConfigFromAnalysis(
  paperBrightness: number,
  textureIntensity: number
): RealisticRenderingConfig {
  // Higher texture = more variations needed
  const textureLevel = textureIntensity / 100;
  
  // Darker paper = more ink absorption = more bleeding
  const paperDarkness = 1 - (paperBrightness / 100);
  
  // Start with moderate preset
  const config = { ...PRESET_CONFIGS.moderate };
  
  // Adjust based on paper characteristics
  config.inkBleedRadius *= (0.8 + paperDarkness * 0.4);
  config.paperTextureInfluence = textureLevel;
  config.inkFeathering *= (0.7 + textureLevel * 0.6);
  
  return config;
}
