/**
 * V2.0 Realistic Text Engine - "Indistinguishable" Quality
 * Implements advanced filters: Blur, Noise, Multiply Blend, and proper caching
 */

import { useRef, useEffect } from 'react';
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
  
  // V2.0 Configuration - VERY subtle for natural look
  const config: RealisticRenderingConfig = {
    rotationVariance: 0.3,
    positionVarianceX: 0.15,
    positionVarianceY: 0.2,
    scaleVariance: 0.01,
    inkBleedRadius: 0.4,
    inkOpacityVariance: 0.03,
    inkFeathering: 0.4,
    strokeWidthVariance: 0.05,
    paperTextureInfluence: 0.3,
    microJitter: 0.2,
    pressureSimulation: false,
  };
  
  const inkEffect = calculateInkBleedEffect(config, textElement.fontSize);
  const lines = text.split('\n');
  const maxLineWidth = Math.max(...lines.map(line => line.length)) * textElement.fontSize * 0.6;
  const textHeight = lines.length * textElement.fontSize * 1.2;
  
  // CRITICAL: Apply filters and cache after render
  useEffect(() => {
    textRefs.current.forEach((node) => {
      if (node) {
        // Apply V2.0 filters
        node.filters([Konva.Filters.Blur, Konva.Filters.Noise]);
        node.blurRadius(0.4);
        node.noise(0.05);
        
        // CRITICAL: Must cache for filters to work
        node.cache({ pixelRatio: 2 });
        node.getLayer()?.batchDraw();
      }
    });
  }, [text, textElement.fontSize, textElement.color]);
  
  // Render each line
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
        
        // Reset scale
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
      {/* Invisible interaction overlay - handles all clicks */}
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
      
      {/* Visual rendering group - non-interactive */}
      <Group listening={false}>
      {lines.map((line, lineIndex) => {
        const chars = line.split('');
        let currentX = 0;
        const lineY = lineIndex * textElement.fontSize * 1.2;
        
        return chars.map((char, charIndex) => {
          // Calculate character-specific variations
          const globalCharIndex = lines.slice(0, lineIndex).join('').length + charIndex;
          const variations = calculateCharacterVariations(char, globalCharIndex, config);
          const pressure = calculatePressureVariation(globalCharIndex, text.length, config);
          
          // Calculate letter spacing
          const nextChar = charIndex < chars.length - 1 ? chars[charIndex + 1] : null;
          const spacing = calculateLetterSpacing(char, nextChar, textElement.fontSize * 0.5, config);
          
          // Calculate this character's position
          const charX = currentX + variations.offsetX;
          const charY = lineY + variations.offsetY;
          
          // Update X position for next character
          currentX += spacing;
          
          // Calculate scaled blur based on pressure
          const scaledBlur = inkEffect.blurRadius * pressure;
          
          // V2.0 Realistic Text with Golden Recipe + Advanced Filters
          const charKey = `${textElement.id}-line${lineIndex}-char${charIndex}`;
          const charElement = (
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
              // V1.5: Color Match (Faded Ink)
              fill={textElement.color}
              fontStyle={`${textElement.fontStyle || 'normal'} ${textElement.fontWeight || 'normal'}`}
              // V1.5: Tiny Random Rotation (Human Jitter)
              rotation={variations.rotation}
              scaleX={variations.scale}
              scaleY={variations.scale}
              opacity={(textElement.opacity || 0.95) * variations.opacity}
              // V1.5: Subtle Blur (Ink Bleed) - applied via shadowBlur
              shadowColor={textElement.color}
              shadowBlur={scaledBlur}
              shadowOpacity={0.3}
              shadowOffset={{ x: 0, y: 0 }}
              shadowForStrokeEnabled={false}
              // V1.5: Multiply Blend Mode (Ink Soak)
              globalCompositeOperation="multiply"
              listening={false}
            />
          );
          
          return charElement;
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
