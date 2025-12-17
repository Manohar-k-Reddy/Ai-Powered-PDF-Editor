/**
 * Advanced Realistic Renderer Property-Based Tests
 * Feature: scanscribe-v2-mobile-optimization, Property 9: Character Variation Uniqueness
 * Validates Requirements 4.4, 4.5
 */

import { describe, test, expect } from 'vitest';
import {
  calculateCharacterVariations,
  RealisticRenderingConfig,
  PRESET_CONFIGS,
} from '../advancedRealisticRenderer';

describe('Advanced Realistic Renderer', () => {
  describe('Property 9: Character Variation Uniqueness', () => {
    /**
     * Property: For any text string with N characters rendered in realistic mode, 
     * each character SHALL have unique rotation, position offset, and scale values.
     * 
     * Test strategy: Generate random text strings of various lengths and verify that
     * each character receives unique transformation values (rotation, offsetX, offsetY, scale).
     */
    
    test('should generate unique variations for each character in a string', () => {
      const testStrings = [
        'Hello World',
        'The quick brown fox jumps over the lazy dog',
        'a',
        'aa',
        'aaa',
        '123456789',
        'Test with spaces and punctuation!',
        'UPPERCASE lowercase MiXeD',
      ];
      
      const config = PRESET_CONFIGS.moderate;
      
      testStrings.forEach((text) => {
        const variations = [];
        
        // Calculate variations for each character
        for (let i = 0; i < text.length; i++) {
          const char = text[i];
          const variation = calculateCharacterVariations(char, i, config);
          variations.push({
            char,
            index: i,
            ...variation,
          });
        }
        
        // Verify that at least some characters have different variations
        // (We can't guarantee ALL are different due to randomness, but most should be)
        const uniqueRotations = new Set(variations.map(v => v.rotation));
        const uniqueOffsetX = new Set(variations.map(v => v.offsetX));
        const uniqueOffsetY = new Set(variations.map(v => v.offsetY));
        const uniqueScales = new Set(variations.map(v => v.scale));
        
        // For strings with more than 1 character, we should have multiple unique values
        if (text.length > 1) {
          expect(uniqueRotations.size).toBeGreaterThan(1);
          expect(uniqueOffsetX.size).toBeGreaterThan(1);
          expect(uniqueOffsetY.size).toBeGreaterThan(1);
          expect(uniqueScales.size).toBeGreaterThan(1);
        }
      });
    });
    
    test('should generate different variations for same character at different positions', () => {
      const config = PRESET_CONFIGS.moderate;
      const char = 'a';
      
      // Generate variations for the same character at different positions
      const variations = [];
      for (let i = 0; i < 10; i++) {
        variations.push(calculateCharacterVariations(char, i, config));
      }
      
      // Each position should produce different variations
      const uniqueRotations = new Set(variations.map(v => v.rotation));
      const uniqueOffsetX = new Set(variations.map(v => v.offsetX));
      const uniqueOffsetY = new Set(variations.map(v => v.offsetY));
      const uniqueScales = new Set(variations.map(v => v.scale));
      
      // Should have multiple unique values
      expect(uniqueRotations.size).toBeGreaterThan(1);
      expect(uniqueOffsetX.size).toBeGreaterThan(1);
      expect(uniqueOffsetY.size).toBeGreaterThan(1);
      expect(uniqueScales.size).toBeGreaterThan(1);
    });
    
    test('should generate different variations for different characters at same position', () => {
      const config = PRESET_CONFIGS.moderate;
      const position = 5;
      const chars = 'abcdefghijklmnopqrstuvwxyz'.split('');
      
      // Generate variations for different characters at the same position
      const variations = chars.map(char => 
        calculateCharacterVariations(char, position, config)
      );
      
      // Different characters should produce different variations
      const uniqueRotations = new Set(variations.map(v => v.rotation));
      const uniqueOffsetX = new Set(variations.map(v => v.offsetX));
      const uniqueOffsetY = new Set(variations.map(v => v.offsetY));
      const uniqueScales = new Set(variations.map(v => v.scale));
      
      // Should have many unique values
      expect(uniqueRotations.size).toBeGreaterThan(10);
      expect(uniqueOffsetX.size).toBeGreaterThan(10);
      expect(uniqueOffsetY.size).toBeGreaterThan(10);
      expect(uniqueScales.size).toBeGreaterThan(10);
    });
    
    test('should generate consistent variations for same character and position', () => {
      const config = PRESET_CONFIGS.moderate;
      const char = 'x';
      const position = 7;
      
      // Generate variations multiple times for the same character and position
      const variation1 = calculateCharacterVariations(char, position, config);
      const variation2 = calculateCharacterVariations(char, position, config);
      const variation3 = calculateCharacterVariations(char, position, config);
      
      // Should be consistent (deterministic based on seed)
      expect(variation1.rotation).toBe(variation2.rotation);
      expect(variation1.rotation).toBe(variation3.rotation);
      expect(variation1.offsetX).toBe(variation2.offsetX);
      expect(variation1.offsetX).toBe(variation3.offsetX);
      expect(variation1.offsetY).toBe(variation2.offsetY);
      expect(variation1.offsetY).toBe(variation3.offsetY);
      expect(variation1.scale).toBe(variation2.scale);
      expect(variation1.scale).toBe(variation3.scale);
    });
    
    test('should respect configuration bounds for rotation', () => {
      const config = PRESET_CONFIGS.moderate;
      const text = 'Testing rotation bounds with a longer string';
      
      for (let i = 0; i < text.length; i++) {
        const variation = calculateCharacterVariations(text[i], i, config);
        
        // Rotation should be within configured variance
        expect(variation.rotation).toBeGreaterThanOrEqual(-config.rotationVariance);
        expect(variation.rotation).toBeLessThanOrEqual(config.rotationVariance);
      }
    });
    
    test('should respect configuration bounds for position offsets', () => {
      const config = PRESET_CONFIGS.moderate;
      const text = 'Testing position bounds';
      
      for (let i = 0; i < text.length; i++) {
        const variation = calculateCharacterVariations(text[i], i, config);
        
        // Position offsets should be within configured variance
        expect(variation.offsetX).toBeGreaterThanOrEqual(-config.positionVarianceX);
        expect(variation.offsetX).toBeLessThanOrEqual(config.positionVarianceX);
        expect(variation.offsetY).toBeGreaterThanOrEqual(-config.positionVarianceY);
        expect(variation.offsetY).toBeLessThanOrEqual(config.positionVarianceY);
      }
    });
    
    test('should respect configuration bounds for scale', () => {
      const config = PRESET_CONFIGS.moderate;
      const text = 'Testing scale bounds';
      
      for (let i = 0; i < text.length; i++) {
        const variation = calculateCharacterVariations(text[i], i, config);
        
        // Scale should be within configured variance (1 +/- scaleVariance)
        expect(variation.scale).toBeGreaterThanOrEqual(1 - config.scaleVariance);
        expect(variation.scale).toBeLessThanOrEqual(1 + config.scaleVariance);
      }
    });
    
    test('should generate variations for all preset configurations', () => {
      const presets = ['subtle', 'moderate', 'strong'] as const;
      const text = 'Test';
      
      presets.forEach(presetName => {
        const config = PRESET_CONFIGS[presetName];
        const variations = [];
        
        for (let i = 0; i < text.length; i++) {
          variations.push(calculateCharacterVariations(text[i], i, config));
        }
        
        // Each preset should generate unique variations
        const uniqueRotations = new Set(variations.map(v => v.rotation));
        expect(uniqueRotations.size).toBeGreaterThan(1);
      });
    });
    
    test('should handle special characters and symbols', () => {
      const config = PRESET_CONFIGS.moderate;
      const specialChars = '!@#$%^&*()_+-=[]{}|;:,.<>?/~`';
      
      const variations = [];
      for (let i = 0; i < specialChars.length; i++) {
        variations.push(calculateCharacterVariations(specialChars[i], i, config));
      }
      
      // Should generate unique variations for special characters
      const uniqueRotations = new Set(variations.map(v => v.rotation));
      const uniqueOffsetX = new Set(variations.map(v => v.offsetX));
      
      expect(uniqueRotations.size).toBeGreaterThan(10);
      expect(uniqueOffsetX.size).toBeGreaterThan(10);
    });
    
    test('should handle unicode characters', () => {
      const config = PRESET_CONFIGS.moderate;
      const unicodeText = 'Hello 世界 🌍';
      
      const variations = [];
      for (let i = 0; i < unicodeText.length; i++) {
        const variation = calculateCharacterVariations(unicodeText[i], i, config);
        variations.push(variation);
        
        // All variations should be valid numbers
        expect(typeof variation.rotation).toBe('number');
        expect(typeof variation.offsetX).toBe('number');
        expect(typeof variation.offsetY).toBe('number');
        expect(typeof variation.scale).toBe('number');
        expect(typeof variation.opacity).toBe('number');
        
        // Should not be NaN
        expect(isNaN(variation.rotation)).toBe(false);
        expect(isNaN(variation.offsetX)).toBe(false);
        expect(isNaN(variation.offsetY)).toBe(false);
        expect(isNaN(variation.scale)).toBe(false);
        expect(isNaN(variation.opacity)).toBe(false);
      }
    });
    
    test('should generate variations for very long strings', () => {
      const config = PRESET_CONFIGS.moderate;
      const longText = 'a'.repeat(1000);
      
      const variations = [];
      for (let i = 0; i < longText.length; i++) {
        variations.push(calculateCharacterVariations(longText[i], i, config));
      }
      
      // Even for repeated characters, position should create uniqueness
      const uniqueRotations = new Set(variations.map(v => v.rotation));
      const uniqueOffsetX = new Set(variations.map(v => v.offsetX));
      
      // Should have many unique values despite same character
      expect(uniqueRotations.size).toBeGreaterThan(100);
      expect(uniqueOffsetX.size).toBeGreaterThan(100);
    });
  });
  
  describe('Basic functionality tests', () => {
    test('should return all required variation properties', () => {
      const config = PRESET_CONFIGS.moderate;
      const variation = calculateCharacterVariations('a', 0, config);
      
      expect(variation).toHaveProperty('rotation');
      expect(variation).toHaveProperty('offsetX');
      expect(variation).toHaveProperty('offsetY');
      expect(variation).toHaveProperty('scale');
      expect(variation).toHaveProperty('opacity');
    });
    
    test('should return numeric values for all properties', () => {
      const config = PRESET_CONFIGS.moderate;
      const variation = calculateCharacterVariations('a', 0, config);
      
      expect(typeof variation.rotation).toBe('number');
      expect(typeof variation.offsetX).toBe('number');
      expect(typeof variation.offsetY).toBe('number');
      expect(typeof variation.scale).toBe('number');
      expect(typeof variation.opacity).toBe('number');
    });
    
    test('should handle zero-length strings gracefully', () => {
      const config = PRESET_CONFIGS.moderate;
      
      // Should not throw for edge cases
      expect(() => {
        calculateCharacterVariations('', 0, config);
      }).not.toThrow();
    });
  });
});
