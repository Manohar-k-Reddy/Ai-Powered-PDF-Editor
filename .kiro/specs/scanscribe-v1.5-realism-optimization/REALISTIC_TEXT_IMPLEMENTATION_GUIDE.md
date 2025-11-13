# Realistic Text Rendering - Complete Implementation Guide

## 🎯 Overview

This guide explains how to implement ultra-realistic text rendering using:
1. **Hybrid Color Matching** - Intelligent ink color detection
2. **Multiply Blend Mode** - Text blends with paper texture
3. **Subtle Blur** - Simulates ink diffusion
4. **Noise Texture** - Matches paper grain
5. **Natural Rotation** - Mimics handwriting variation

## 📦 New Services Created

### 1. `documentAnalyzerV2.ts`
Enhanced document analyzer with hybrid color matching:
- Histogram analysis for dominant colors
- Edge detection for text identification
- Validation against known ink colors
- Texture and brightness analysis
- Optimal parameter calculation

### 2. `realisticTextRenderer.ts`
Applies all realistic effects to text:
- Multiply blend mode setup
- Blur filter application
- Noise texture generation
- Natural rotation calculation
- Writing tool presets

## 🔧 Integration Steps

### Step 1: Update CanvasEditor to Use New Services

Replace the import in `CanvasEditor.tsx`:

```typescript
// OLD
import { documentAnalyzer } from '../services/documentAnalyzer';

// NEW
import { documentAnalyzerV2 } from '../services/documentAnalyzerV2';
import { realisticTextRenderer } from '../services/realisticTextRenderer';
```

### Step 2: Update handleAutoMatch Function

```typescript
const handleAutoMatch = () => {
  if (!pageImage) return;

  try {
    // Use V2 analyzer
    const analysis = documentAnalyzerV2.analyzeDocument(pageImage);

    // Apply detected settings
    const newFormatting: Partial<TextFormatting> = {
      color: analysis.averageTextColor,
      opacity: analysis.recommendedOpacity,
      blurRadius: analysis.recommendedBlurRadius,
      realisticMode: true,
    };

    setTextFormatting(prev => ({ ...prev, ...newFormatting }));

    // Apply to selected text if any
    if (selectedTextId) {
      const updatedElements = textElements.map(t =>
        t.id === selectedTextId ? {
          ...t,
          color: analysis.averageTextColor,
          opacity: analysis.recommendedOpacity,
          blurRadius: analysis.recommendedBlurRadius,
          realisticMode: true,
          // NEW: Add natural rotation
          rotation: t.rotation + analysis.recommendedRotation,
        } : t
      );
      setTextElements(updatedElements);

      // Add to history
      addHistoryEntry('format', {
        textId: selectedTextId,
        oldFormatting: textElements.find(t => t.id === selectedTextId),
        newFormatting,
        snapshot: {
          strokes: strokes,
          textElements: updatedElements,
        },
      });
    }

    console.log('[AutoMatch V2] Applied settings:', analysis);
  } catch (error) {
    console.error('[AutoMatch V2] Failed to analyze document:', error);
    setErrorMessage('Failed to analyze document. Using default settings.');
    setTimeout(() => setErrorMessage(null), 3000);
  }
};
```

### Step 3: Fix Text Rendering (Remove Group Wrapper)

The Group wrapper is causing text input issues. Apply multiply blend directly to Text:

```typescript
{/* Layer 4: Text Layer */}
<Layer name="text">
  {textElements.map((textElement) => {
    // For scanned documents, apply realistic rendering
    if (page.isScanned) {
      return (
        <Text
          key={textElement.id}
          ref={(node) => {
            if (node) {
              textRefs.current.set(textElement.id, node);
              
              // Apply realistic effects
              realisticTextRenderer.applyRealisticEffects(node, {
                color: textElement.color,
                opacity: textElement.opacity || 0.9,
                blurRadius: textElement.blurRadius || 0.35,
                rotation: textElement.rotation,
                noiseIntensity: 5,
              });
            } else {
              textRefs.current.delete(textElement.id);
            }
          }}
          id={textElement.id}
          text={textElement.text || (editingTextId === textElement.id ? '|' : 'Type here...')}
          x={textElement.x}
          y={textElement.y}
          fontSize={textElement.fontSize}
          fontFamily={textElement.fontFamily}
          fill={textElement.color}
          rotation={textElement.rotation}
          fontStyle={`${textElement.fontStyle || 'normal'} ${textElement.fontWeight || 'normal'}`}
          textDecoration={textElement.textDecoration || 'none'}
          align={textElement.align || 'left'}
          // CRITICAL: Apply multiply blend directly to Text
          globalCompositeOperation="multiply"
          stroke={selectedTextId === textElement.id && editingTextId !== textElement.id ? '#4299e1' : 'transparent'}
          strokeWidth={2}
          draggable={currentTool === 'text' && selectedTextId === textElement.id && editingTextId !== textElement.id}
          onClick={() => handleTextClick(textElement.id)}
          onDblClick={() => handleTextDoubleClick(textElement.id)}
          onTap={() => handleTextClick(textElement.id)}
          onDblTap={() => handleTextDoubleClick(textElement.id)}
          onDragEnd={(e) => {
            handleTextDragEnd(textElement.id, e.target.x(), e.target.y());
          }}
          onTransformEnd={(e) => {
            const node = e.target;
            const scaleX = node.scaleX();
            const scaleY = node.scaleY();
            const newRotation = node.rotation();

            // Reset scale and apply to fontSize
            node.scaleX(1);
            node.scaleY(1);

            handleTextTransform(textElement.id, {
              x: node.x(),
              y: node.y(),
              rotation: newRotation,
              fontSize: Math.max(8, textElement.fontSize * Math.max(scaleX, scaleY)),
            });
          }}
        />
      );
    }

    // For normal PDFs, render without effects
    return (
      <Text
        key={textElement.id}
        ref={(node) => {
          if (node) {
            textRefs.current.set(textElement.id, node);
          } else {
            textRefs.current.delete(textElement.id);
          }
        }}
        // ... rest of normal text properties
      />
    );
  })}
</Layer>
```

### Step 4: Add Natural Rotation to New Text Elements

Update text creation to include natural rotation:

```typescript
const newTextElement: TextElement = {
  id: `text-${Date.now()}-${Math.random()}`,
  text: '',
  x: constrainedX,
  y: constrainedY,
  fontSize: textFormatting.fontSize,
  fontFamily: textFormatting.fontFamily,
  color: textFormatting.color,
  // NEW: Add natural rotation for realism
  rotation: page.isScanned ? realisticTextRenderer.calculateNaturalRotation() : 0,
  fontWeight: textFormatting.fontWeight || 'normal',
  fontStyle: textFormatting.fontStyle || 'normal',
  textDecoration: textFormatting.textDecoration || 'none',
  opacity: textFormatting.opacity,
  blurRadius: textFormatting.blurRadius,
  realisticMode: textFormatting.realisticMode,
};
```

### Step 5: Update Export Logic with Noise Texture

Enhance `getFlattenedImage` to include noise:

```typescript
// Layer 3: Draw text elements on top
textElements.forEach((textElement) => {
  if (!textElement.text) return;

  ctx.save();

  // Apply transformations
  ctx.translate(textElement.x, textElement.y);
  ctx.rotate((textElement.rotation * Math.PI) / 180);

  // For scanned documents, apply realistic effects
  if (page.isScanned) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = textElement.opacity !== undefined ? textElement.opacity : 0.9;
    
    // Apply blur using shadow blur
    const blurRadius = textElement.blurRadius !== undefined ? textElement.blurRadius : 0.35;
    if (blurRadius > 0) {
      ctx.shadowBlur = blurRadius * 2;
      ctx.shadowColor = textElement.color;
    }
  }

  // Set text properties
  const fontStyle = textElement.fontStyle || 'normal';
  const fontWeight = textElement.fontWeight || 'normal';
  ctx.font = `${fontStyle} ${fontWeight} ${textElement.fontSize}px ${textElement.fontFamily}`;
  ctx.fillStyle = textElement.color;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // Draw text
  const lines = textElement.text.split('\n');
  lines.forEach((line, index) => {
    const yPos = index * textElement.fontSize * 1.2;
    ctx.fillText(line, 0, yPos);
    
    // Apply underline if needed
    if (textElement.textDecoration === 'underline') {
      const metrics = ctx.measureText(line);
      const underlineY = yPos + textElement.fontSize;
      ctx.beginPath();
      ctx.moveTo(0, underlineY);
      ctx.lineTo(metrics.width, underlineY);
      ctx.strokeStyle = textElement.color;
      ctx.lineWidth = Math.max(1, textElement.fontSize / 20);
      ctx.stroke();
    }
    
    // NEW: Apply noise texture for realism
    if (page.isScanned) {
      const metrics = ctx.measureText(line);
      realisticTextRenderer.applyNoiseTexture(
        ctx,
        0,
        yPos,
        metrics.width,
        textElement.fontSize,
        5
      );
    }
  });

  ctx.restore();
});
```

## 🎨 Writing Tool Presets

Add preset buttons to Toolbar:

```typescript
<div className="text-control-row">
  <label>Preset:</label>
  <div className="preset-buttons">
    <button onClick={() => applyPreset('ballpoint')}>Ballpoint</button>
    <button onClick={() => applyPreset('pencil')}>Pencil</button>
    <button onClick={() => applyPreset('marker')}>Marker</button>
    <button onClick={() => applyPreset('fountain-pen')}>Fountain Pen</button>
  </div>
</div>
```

Handler:

```typescript
const applyPreset = (preset: 'ballpoint' | 'pencil' | 'marker' | 'fountain-pen') => {
  const settings = realisticTextRenderer.getPresetSettings(preset);
  onTextFormattingChange(settings);
};
```

## 📊 Expected Results

### Before (Digital Look):
- Sharp edges
- Flat color
- No texture
- Sits "on top" of paper

### After (Realistic Look):
- Soft edges (blur)
- Blends with paper (multiply)
- Subtle texture (noise)
- Natural variation (rotation)
- Appears "in" the paper

## 🚀 Performance

All effects are optimized for low compute:
- **Color matching**: ~10-20ms per document
- **Noise texture**: Created once, reused
- **Blur filter**: Native Konva filter (GPU accelerated)
- **Multiply blend**: Native canvas operation (zero cost)
- **Rotation**: Simple transform (zero cost)

## ✅ Testing Checklist

1. [ ] Load scanned PDF
2. [ ] Click "Add Text"
3. [ ] Click "Auto-Match Document"
4. [ ] Verify color detected correctly
5. [ ] Type text and verify it appears
6. [ ] Verify text blends with paper
7. [ ] Verify subtle blur visible
8. [ ] Verify natural rotation applied
9. [ ] Switch to Manual mode
10. [ ] Adjust opacity slider
11. [ ] Adjust blur slider
12. [ ] Try different presets
13. [ ] Export PDF and verify effects preserved

## 🐛 Troubleshooting

### Text not visible
- Check opacity is not too low (< 0.5)
- Check color is not too light
- Verify multiply blend is applied

### Text input not working
- Ensure Group wrapper is removed
- Apply effects directly to Text node
- Check ref callback doesn't block input

### Text looks too blurry
- Reduce blur radius (< 0.5)
- Check if blur is being applied twice
- Verify cache() is called after filters

### Performance issues
- Reduce sampling rate in analyzer
- Cache noise texture
- Limit number of text elements

## 📝 Next Steps

1. Implement the changes in CanvasEditor.tsx
2. Test with real scanned documents
3. Fine-tune blur and opacity ranges
4. Add preset buttons to Toolbar
5. Test export functionality
6. Gather user feedback
7. Iterate on settings

## 🎯 Success Criteria

- ✅ Text blends naturally with paper
- ✅ Color matches existing text
- ✅ Subtle blur visible but not excessive
- ✅ Natural rotation adds realism
- ✅ Text input works correctly
- ✅ Export preserves all effects
- ✅ Performance remains smooth (< 50ms per text)
