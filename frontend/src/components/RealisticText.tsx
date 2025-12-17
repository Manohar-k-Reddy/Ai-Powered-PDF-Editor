/**
 * V4.0 Realistic Text Engine - "Ink Displacement" Quality
 * 
 * Implements techniques from temp-text-rendering:
 * - Displacement-based ink bleed (random X/Y offset per character for distortion)
 * - Multiply blend mode for authentic ink-on-paper look
 * - Blur for edge softening
 * - Noise for paper texture grain
 * - Per-character opacity variation for rubber stamp effect
 */

import { useRef, useEffect, useMemo } from 'react';
import { Group, Text } from 'react-konva';
import Konva from 'konva';
import { TextElement } from '../types';
import {
  calculateCharacterVariations,
  calculateInkBleedEffect,
  calculatePressureVariation,
  calculateLetterSpacing,
  RealisticRenderingConfig,
} from '../services/advancedRealisticRenderer';

interface RealisticTextProps {
  textElement: TextElement;
  isSelected: boolean;
  isEditing: boolean;
  onTextRef: (id: string, node: any) => void;
  onClick: () => void;
  onDblClick: () => void;
  onDragEnd: (x: number, y: number) => void;
  onTransformEnd: (attrs: any) => void;
  draggable: boolean;
}

/**
 * Seeded random for consistent displacement per character
 * Uses same algorithm as advancedRealisticRenderer for consistency
 */
class DisplacementRandom {
  private seed: number;
  
  constructor(seed: number) {
    this.seed = seed;
  }
  
  next(): number {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }
  
  // Returns value in range [-1, 1]
  displacement(): number {
    return (this.next() - 0.5) * 2;
  }
}

/**
 * Calculate displacement offset for ink bleed effect
 * Based on temp-text-rendering/script.js displacement map technique
 */
function calculateDisplacement(
  charIndex: number,
  charCode: number,
  displacementStrength: number
): { dx: number; dy: number } {
  // Use character code + index as seed for consistent but varied displacement
  const seed = charCode * 1000 + charIndex * 7;
  const rng = new DisplacementRandom(seed);
  
  return {
    dx: rng.displacement() * displacementStrength,
    dy: rng.displacement() * displacementStrength,
  };
}

export const RealisticText = ({
  textElement,
  isSelected,
  isEditing,
  onTextRef,
  onClick,
  onDblClick,
  onDragEnd,
  onTransformEnd,
  draggable,
}: RealisticTextProps) => {
  const text = textElement.text || (isEditing ? '|' : 'Type here...');
  const textRefs = useRef<Map<string, Konva.Text>>(new Map());
  
  // V4.0 Configuration - Ink displacement effect
  // Based on temp-text-rendering parameters
  const BLUR_RADIUS = 0.5; // Matches script.js blurRadius
  const DISPLACEMENT_STRENGTH = 0.8; // Subtle ink bleed distortion (scaled down from script.js's 5)
  const NOISE_STRENGTH = 0.12; // Grain intensity for paper texture
  const GRAIN_INTENSITY = textElement.grainIntensity || 0.35;
  
  const config: RealisticRenderingConfig = {
    rotationVariance: 0.3,
    positionVarianceX: 0.15,
    positionVarianceY: 0.2,
    scaleVariance: 0.01,
    inkBleedRadius: BLUR_RADIUS,
    inkOpacityVariance: 0.03,
    inkFeathering: 0.4,
    strokeWidthVariance: 0.05,
    paperTextureInfluence: 0.3,
    microJitter: 0.2,
    pressureSimulation: false,
  };
  
  // Pre-calculate displacement values for all characters (memoized for performance)
  const displacementMap = useMemo(() => {
    const map = new Map<string, { dx: number; dy: number }>();
    const allChars = text.split('');
    allChars.forEach((char, index) => {
      if (char !== '\n') {
        const key = `${index}-${char}`;
        map.set(key, calculateDisplacement(index, char.charCodeAt(0), DISPLACEMENT_STRENGTH));
      }
    });
    return map;
  }, [text, DISPLACEMENT_STRENGTH]);
  
  const inkEffect = calculateInkBleedEffect(config, textElement.fontSize);
  const lines = text.split('\n');
  const maxLineWidth = Math.max(...lines.map(line => line.length)) * textElement.fontSize * 0.6;
  const textHeight = lines.length * textElement.fontSize * 1.2;
  
  // Apply filters and cache after render
  // V4.0: Enhanced filter chain for ink displacement effect
  useEffect(() => {
    textRefs.current.forEach((node) => {
      if (node) {
        // V4.0 filters: Blur for ink bleed + Noise for paper texture
        // Based on temp-text-rendering technique
        node.filters([Konva.Filters.Blur, Konva.Filters.Noise]);
        node.blurRadius(BLUR_RADIUS);
        // Noise for paper grain texture (matches process_image.js overlay approach)
        node.noise(NOISE_STRENGTH + GRAIN_INTENSITY * 0.08);
        
        // Cache for filter performance with higher pixel ratio for quality
        node.cache({ pixelRatio: 2 });
        node.getLayer()?.batchDraw();
      }
    });
  }, [text, textElement.fontSize, textElement.color, GRAIN_INTENSITY, BLUR_RADIUS, NOISE_STRENGTH]);
  
  // Render each line with grain effect
  return (
    <Group
      id={textElement.id}
      ref={(node) => {
        if (node) {
          onTextRef(textElement.id, node);
        }
      }}
      x={textElement.x}
      y={textElement.y}
      rotation={textElement.rotation}
      draggable={draggable}
      onDragEnd={(e) => {
        onDragEnd(e.target.x(), e.target.y());
      }}
      onTransformEnd={(e) => {
        const node = e.target;
        const scaleX = node.scaleX();
        const scaleY = node.scaleY();
        const newRotation = node.rotation();
        
        node.scaleX(1);
        node.scaleY(1);
        
        onTransformEnd({
          x: node.x(),
          y: node.y(),
          rotation: newRotation,
          fontSize: Math.max(8, textElement.fontSize * Math.max(scaleX, scaleY)),
        });
      }}
    >
      {/* Invisible interaction overlay */}
      <Text
        text={text}
        fontSize={textElement.fontSize}
        fontFamily={textElement.fontFamily}
        fill="transparent"
        width={maxLineWidth}
        height={textHeight}
        onClick={onClick}
        onDblClick={onDblClick}
        onTap={onClick}
        onDblTap={onDblClick}
      />
      
      {/* Visual rendering group with grain effect */}
      <Group listening={false}>
        {lines.map((line, lineIndex) => {
          const chars = line.split('');
          let currentX = 0;
          const lineY = lineIndex * textElement.fontSize * 1.2;
          
          return chars.map((char, charIndex) => {
            const globalCharIndex = lines.slice(0, lineIndex).join('').length + charIndex;
            const variations = calculateCharacterVariations(char, globalCharIndex, config);
            const pressure = calculatePressureVariation(globalCharIndex, text.length, config);
            
            const nextChar = charIndex < chars.length - 1 ? chars[charIndex + 1] : null;
            const spacing = calculateLetterSpacing(char, nextChar, textElement.fontSize * 0.5, config);
            
            // V4.0: Apply displacement offset for ink bleed distortion
            // Based on temp-text-rendering/script.js displacement map technique
            const displacementKey = `${globalCharIndex}-${char}`;
            const displacement = displacementMap.get(displacementKey) || { dx: 0, dy: 0 };
            
            // Combine character variations with displacement effect
            const charX = currentX + variations.offsetX + displacement.dx;
            const charY = lineY + variations.offsetY + displacement.dy;
            currentX += spacing;
            
            const scaledBlur = inkEffect.blurRadius * pressure;
            const charKey = `${textElement.id}-line${lineIndex}-char${charIndex}`;
            
            // V4.0: Enhanced per-character opacity variation
            // Simulates ink absorption variance like real rubber stamps/handwriting
            // Uses seeded random for consistency (not Math.random())
            const opacitySeed = globalCharIndex * 1.7;
            const grainOpacityVariation = 0.88 + (Math.sin(opacitySeed) * 0.08) + (Math.cos(opacitySeed * 0.7) * 0.04);
            const finalOpacity = (textElement.opacity || 0.92) * variations.opacity * grainOpacityVariation;
            
            return (
              <Text
                key={charKey}
                ref={(node) => {
                  if (node) {
                    textRefs.current.set(charKey, node);
                  } else {
                    textRefs.current.delete(charKey);
                  }
                }}
                text={char}
                x={charX}
                y={charY}
                fontSize={textElement.fontSize}
                fontFamily={textElement.fontFamily}
                // V4.0: Use the dynamically sampled ink color
                fill={textElement.color}
                fontStyle={`${textElement.fontStyle || 'normal'} ${textElement.fontWeight || 'normal'}`}
                rotation={variations.rotation}
                scaleX={variations.scale}
                scaleY={variations.scale}
                // V4.0: Optimized opacity for multiply blend
                opacity={finalOpacity}
                // Ink bleed shadow - subtle spread for paper absorption effect
                shadowColor={textElement.color}
                shadowBlur={scaledBlur * 0.6}
                shadowOpacity={0.15}
                shadowOffset={{ x: 0, y: 0 }}
                shadowForStrokeEnabled={false}
                // V4.0: Multiply blend mode for authentic ink-on-paper look
                // Based on temp-text-rendering/script.js: Result = (Text * Paper) / 255
                // This makes text appear to absorb into the paper rather than sit on top
                globalCompositeOperation="multiply"
                listening={false}
              />
            );
          });
        })}
      </Group>
      
      {/* Selection stroke overlay */}
      {isSelected && !isEditing && (
        <Text
          text={text}
          fontSize={textElement.fontSize}
          fontFamily={textElement.fontFamily}
          fill="transparent"
          stroke="#4299e1"
          strokeWidth={2}
          listening={false}
        />
      )}
    </Group>
  );
};
