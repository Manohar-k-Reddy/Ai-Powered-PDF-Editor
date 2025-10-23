import { useEffect, useRef, useState, useCallback } from 'react';
import { Stage, Layer, Image as KonvaImage, Line, Circle, Text, Transformer } from 'react-konva';
import { Page, Stroke, TextElement } from '../types';
import { ToolType, TextFormatting } from '../types/editor';
import { CANVAS_CONSTRAINTS, ERROR_MESSAGES } from '../utils/constants';
import { throttle } from '../utils/performance';
import { useHistory } from '../hooks/useHistory';
import Toolbar from './Toolbar';
import Toast from './Toast';
import LoadingSpinner from './LoadingSpinner';
import api from '../utils/api';
import './CanvasEditor.css';

interface CanvasEditorProps {
  page: Page;
  onPageModified?: (page: Page) => void;
  onExport?: () => void;
  isExporting?: boolean;
  hasDocument?: boolean;
  onGetFlattenedImage?: (getFlattenFn: () => Promise<string>) => void;
}

const CanvasEditor = ({ 
  page, 
  onPageModified,
  onExport,
  isExporting = false,
  hasDocument = false,
  onGetFlattenedImage,
}: CanvasEditorProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
  const [pageImage, setPageImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const stageRef = useRef<any>(null);
  
  // Editor state
  const [currentTool, setCurrentTool] = useState<ToolType>('erase');
  const [brushSize, setBrushSize] = useState(20);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentStroke, setCurrentStroke] = useState<number[]>([]);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [isApplyingErase, setIsApplyingErase] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Text tool state
  const [textElements, setTextElements] = useState<TextElement[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [textFormatting, setTextFormatting] = useState<TextFormatting>({
    fontFamily: "'Caveat', cursive",
    fontSize: 24,
    color: '#000000',
  });
  const transformerRef = useRef<any>(null);
  const textRefs = useRef<Map<string, any>>(new Map());
  
  // History management
  const {
    canUndo,
    canRedo,
    addHistoryEntry,
    undo,
    redo,
    clearHistory,
    setInitialState,
  } = useHistory();

  // Load page image
  useEffect(() => {
    const img = new window.Image();
    img.src = page.imageUrl;
    img.onload = () => {
      setPageImage(img);
      // Fit to screen on initial load
      fitToScreen(img.width, img.height);
    };
    
    // Reset state when page changes
    const initialStrokes: Stroke[] = [];
    const initialTextElements = page.textElements || [];
    
    setStrokes(initialStrokes);
    setTextElements(initialTextElements);
    
    // Clear history and set initial state
    clearHistory();
    setInitialState({
      strokes: initialStrokes,
      textElements: initialTextElements,
    });
  }, [page.imageUrl, page.textElements, clearHistory, setInitialState]);

  // Handle container resize
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const { clientWidth, clientHeight } = containerRef.current;
        setStageSize({ width: clientWidth, height: clientHeight });
      }
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Update transformer when text is selected
  useEffect(() => {
    if (selectedTextId && transformerRef.current) {
      const textNode = textRefs.current.get(selectedTextId);
      if (textNode) {
        transformerRef.current.nodes([textNode]);
        transformerRef.current.getLayer()?.batchDraw();
      }
    } else if (transformerRef.current) {
      transformerRef.current.nodes([]);
      transformerRef.current.getLayer()?.batchDraw();
    }
  }, [selectedTextId]);

  // Handle keyboard input for text editing
  useEffect(() => {
    if (!editingTextId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const textElement = textElements.find(t => t.id === editingTextId);
      if (!textElement) return;

      // Prevent default for text editing keys
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter') {
        e.preventDefault();
      }

      if (e.key === 'Escape') {
        setEditingTextId(null);
        setSelectedTextId(null);
        return;
      }

      if (e.key === 'Enter') {
        // Add newline
        handleTextChange(editingTextId, textElement.text + '\n');
        return;
      }

      if (e.key === 'Backspace') {
        if (textElement.text.length > 0) {
          handleTextChange(editingTextId, textElement.text.slice(0, -1));
        }
        return;
      }

      if (e.key === 'Delete') {
        handleTextChange(editingTextId, '');
        return;
      }

      // Add character
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        handleTextChange(editingTextId, textElement.text + e.key);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingTextId, textElements]);

  const fitToScreen = (imageWidth: number, imageHeight: number) => {
    if (!containerRef.current) return;

    const containerWidth = containerRef.current.clientWidth;
    const containerHeight = containerRef.current.clientHeight;

    // Calculate zoom to fit image in container with padding
    const padding = 40;
    const scaleX = (containerWidth - padding) / imageWidth;
    const scaleY = (containerHeight - padding) / imageHeight;
    const newZoom = Math.min(scaleX, scaleY, 1); // Don't zoom in beyond 100%

    // Clamp zoom to constraints
    const clampedZoom = Math.max(
      CANVAS_CONSTRAINTS.MIN_ZOOM,
      Math.min(CANVAS_CONSTRAINTS.MAX_ZOOM, newZoom)
    );

    setZoom(clampedZoom);

    // Center the image
    const scaledWidth = imageWidth * clampedZoom;
    const scaledHeight = imageHeight * clampedZoom;
    setPosition({
      x: (containerWidth - scaledWidth) / 2,
      y: (containerHeight - scaledHeight) / 2,
    });
  };

  // Throttle wheel events to maintain 30+ FPS (requirement 12.1, 12.2)
  // Using 33ms throttle to ensure ~30 FPS minimum
  const handleWheelThrottled = useCallback(
    throttle((e: any, currentZoom: number, currentPosition: { x: number; y: number }) => {
      const stage = stageRef.current;
      if (!stage) return;

      const oldZoom = currentZoom;
      const pointer = stage.getPointerPosition();

      // Calculate new zoom
      const direction = e.evt.deltaY > 0 ? -1 : 1;
      const newZoom = oldZoom + direction * CANVAS_CONSTRAINTS.ZOOM_STEP;

      // Clamp zoom to constraints
      const clampedZoom = Math.max(
        CANVAS_CONSTRAINTS.MIN_ZOOM,
        Math.min(CANVAS_CONSTRAINTS.MAX_ZOOM, newZoom)
      );

      if (clampedZoom === oldZoom) return;

      // Calculate new position to zoom towards pointer
      const mousePointTo = {
        x: (pointer.x - currentPosition.x) / oldZoom,
        y: (pointer.y - currentPosition.y) / oldZoom,
      };

      const newPosition = {
        x: pointer.x - mousePointTo.x * clampedZoom,
        y: pointer.y - mousePointTo.y * clampedZoom,
      };

      setZoom(clampedZoom);
      setPosition(newPosition);
    }, 33), // 33ms = ~30 FPS
    []
  );

  const handleWheel = (e: any) => {
    e.evt.preventDefault();
    handleWheelThrottled(e, zoom, position);
  };

  // Throttle drag updates to maintain 30+ FPS during pan operations
  const handleDragMove = useCallback(
    throttle((e: any) => {
      setPosition({
        x: e.target.x(),
        y: e.target.y(),
      });
    }, 33), // 33ms = ~30 FPS
    []
  );

  const handleDragEnd = (e: any) => {
    setPosition({
      x: e.target.x(),
      y: e.target.y(),
    });
  };

  const handleFitToScreen = () => {
    if (pageImage) {
      fitToScreen(pageImage.width, pageImage.height);
    }
  };

  const handleZoomIn = () => {
    const newZoom = Math.min(zoom + CANVAS_CONSTRAINTS.ZOOM_STEP, CANVAS_CONSTRAINTS.MAX_ZOOM);
    setZoom(newZoom);
  };

  const handleZoomOut = () => {
    const newZoom = Math.max(zoom - CANVAS_CONSTRAINTS.ZOOM_STEP, CANVAS_CONSTRAINTS.MIN_ZOOM);
    setZoom(newZoom);
  };

  const isDraggable = zoom > 1 && currentTool !== 'erase' && currentTool !== 'text';

  // Mouse event handlers for drawing
  const handleMouseDown = (e: any) => {
    // Check if clicking on stage background (not on a shape)
    const clickedOnEmpty = e.target === e.target.getStage();
    
    if (currentTool === 'text' && clickedOnEmpty) {
      // Create new text element at click position
      const stage = stageRef.current;
      if (!stage) return;
      
      const pos = stage.getPointerPosition();
      const transform = stage.getAbsoluteTransform().copy().invert();
      const localPos = transform.point(pos);
      
      // Constrain to page boundaries
      if (!pageImage) return;
      const constrainedX = Math.max(0, Math.min(localPos.x, pageImage.width - 100));
      const constrainedY = Math.max(0, Math.min(localPos.y, pageImage.height - 50));
      
      const newTextElement: TextElement = {
        id: `text-${Date.now()}-${Math.random()}`,
        text: '',
        x: constrainedX,
        y: constrainedY,
        fontSize: textFormatting.fontSize,
        fontFamily: textFormatting.fontFamily,
        color: textFormatting.color,
        rotation: 0,
      };
      
      const updatedElements = [...textElements, newTextElement];
      setTextElements(updatedElements);
      setEditingTextId(newTextElement.id);
      setSelectedTextId(newTextElement.id);
      
      // Add to history
      addHistoryEntry('text', {
        textElement: newTextElement,
        snapshot: {
          strokes: strokes,
          textElements: updatedElements,
        },
      });
      
      return;
    }
    
    if (currentTool === 'text' && !clickedOnEmpty) {
      // Clicking outside text box finalizes it
      if (editingTextId) {
        setEditingTextId(null);
      }
      return;
    }
    
    if (currentTool !== 'erase') return;
    
    const stage = stageRef.current;
    if (!stage) return;
    
    const pos = stage.getPointerPosition();
    const transform = stage.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pos);
    
    setIsDrawing(true);
    setCurrentStroke([localPos.x, localPos.y]);
  };

  const handleMouseMove = () => {
    const stage = stageRef.current;
    if (!stage) return;
    
    const pos = stage.getPointerPosition();
    const transform = stage.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pos);
    
    // Update cursor position for brush cursor
    if (currentTool === 'erase') {
      setCursorPos(localPos);
    }
    
    // Draw stroke if mouse is down
    if (!isDrawing || currentTool !== 'erase') return;
    
    setCurrentStroke((prev) => [...prev, localPos.x, localPos.y]);
  };

  const handleMouseUp = () => {
    if (!isDrawing || currentTool !== 'erase') return;
    
    setIsDrawing(false);
    
    // Save the completed stroke
    if (currentStroke.length >= 4) {
      const newStroke: Stroke = {
        id: `stroke-${Date.now()}-${Math.random()}`,
        points: currentStroke,
        brushSize: brushSize,
        timestamp: Date.now(),
      };
      
      const newStrokes = [...strokes, newStroke];
      setStrokes(newStrokes);
      
      // Add to history with snapshot
      addHistoryEntry('erase', {
        stroke: newStroke,
        snapshot: {
          strokes: newStrokes,
          textElements: textElements,
        },
      });
    }
    
    setCurrentStroke([]);
  };

  const handleMouseLeave = () => {
    setCursorPos(null);
    if (isDrawing) {
      handleMouseUp();
    }
  };

  // Text element handlers
  const handleTextClick = (textId: string) => {
    if (currentTool === 'text') {
      setSelectedTextId(textId);
      setEditingTextId(textId);
    }
  };

  const handleTextChange = (textId: string, newText: string) => {
    const updatedElements = textElements.map(t => 
      t.id === textId ? { ...t, text: newText } : t
    );
    setTextElements(updatedElements);
  };

  const handleTextDragEnd = (textId: string, newX: number, newY: number) => {
    if (!pageImage) return;
    
    // Constrain to page boundaries
    const constrainedX = Math.max(0, Math.min(newX, pageImage.width - 100));
    const constrainedY = Math.max(0, Math.min(newY, pageImage.height - 50));
    
    const updatedElements = textElements.map(t => 
      t.id === textId ? { ...t, x: constrainedX, y: constrainedY } : t
    );
    setTextElements(updatedElements);
    
    // Add to history
    addHistoryEntry('move', {
      textId,
      oldPosition: textElements.find(t => t.id === textId),
      newPosition: { x: constrainedX, y: constrainedY },
      snapshot: {
        strokes: strokes,
        textElements: updatedElements,
      },
    });
  };

  const handleTextTransform = (textId: string, newAttrs: Partial<TextElement>) => {
    const updatedElements = textElements.map(t => 
      t.id === textId ? { ...t, ...newAttrs } : t
    );
    setTextElements(updatedElements);
    
    // Add to history
    addHistoryEntry('move', {
      textId,
      oldAttrs: textElements.find(t => t.id === textId),
      newAttrs,
      snapshot: {
        strokes: strokes,
        textElements: updatedElements,
      },
    });
  };

  const handleStageClick = (e: any) => {
    // Clicking on empty area deselects text
    const clickedOnEmpty = e.target === e.target.getStage();
    if (clickedOnEmpty && selectedTextId) {
      setSelectedTextId(null);
      setEditingTextId(null);
    }
  };

  const handleTextFormattingChange = (formatting: Partial<TextFormatting>) => {
    const newFormatting = { ...textFormatting, ...formatting };
    setTextFormatting(newFormatting);
    
    // Apply to selected text if any
    if (selectedTextId) {
      const updatedElements = textElements.map(t => 
        t.id === selectedTextId ? {
          ...t,
          fontFamily: formatting.fontFamily ?? t.fontFamily,
          fontSize: formatting.fontSize ?? t.fontSize,
          color: formatting.color ?? t.color,
        } : t
      );
      setTextElements(updatedElements);
      
      // Add to history
      addHistoryEntry('format', {
        textId: selectedTextId,
        oldFormatting: textElements.find(t => t.id === selectedTextId),
        newFormatting: formatting,
        snapshot: {
          strokes: strokes,
          textElements: updatedElements,
        },
      });
    }
  };

  // Undo/Redo handlers
  const handleUndo = () => {
    const snapshot = undo();
    if (snapshot) {
      setStrokes(snapshot.strokes);
      setTextElements(snapshot.textElements);
    }
  };

  const handleRedo = () => {
    const snapshot = redo();
    if (snapshot) {
      setStrokes(snapshot.strokes);
      setTextElements(snapshot.textElements);
    }
  };

  // Apply erase handler
  const handleApplyErase = async () => {
    if (strokes.length === 0) {
      setErrorMessage('Please draw on the areas you want to erase first.');
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }
    
    if (!pageImage) return;
    
    setIsApplyingErase(true);
    
    try {
      // Generate mask image from strokes
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = pageImage.width;
      maskCanvas.height = pageImage.height;
      const ctx = maskCanvas.getContext('2d');
      
      if (!ctx) {
        throw new Error('Failed to create canvas context');
      }
      
      // Fill with black (keep)
      ctx.fillStyle = 'black';
      ctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
      
      // Draw strokes in white (erase)
      ctx.strokeStyle = 'white';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      
      strokes.forEach((stroke) => {
        ctx.lineWidth = stroke.brushSize;
        ctx.beginPath();
        
        for (let i = 0; i < stroke.points.length; i += 2) {
          const x = stroke.points[i];
          const y = stroke.points[i + 1];
          
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        
        ctx.stroke();
      });
      
      // Convert mask to base64
      const maskDataUrl = maskCanvas.toDataURL('image/png');
      const maskBase64 = maskDataUrl.split(',')[1];
      
      // Call inpainting API
      const response = await api.post('/inpaint', {
        document_id: page.imageUrl.split('/')[3], // Extract document_id from URL
        page_number: page.pageNumber,
        mask_data: maskBase64,
      });
      
      // Load the inpainted image
      const inpaintedImg = new window.Image();
      inpaintedImg.src = response.data.inpainted_image_url;
      
      await new Promise<void>((resolve, reject) => {
        inpaintedImg.onload = () => {
          setPageImage(inpaintedImg);
          
          // Clear strokes after successful inpainting
          const newStrokes: Stroke[] = [];
          setStrokes(newStrokes);
          
          // Clear history and reset to initial state
          clearHistory();
          setInitialState({
            strokes: newStrokes,
            textElements: textElements,
          });
          
          // Mark page as modified
          if (onPageModified) {
            onPageModified({
              ...page,
              imageUrl: response.data.inpainted_image_url,
              isModified: true,
            });
          }
          
          resolve();
        };
        inpaintedImg.onerror = () => reject(new Error('Failed to load inpainted image'));
      });
      
    } catch (error: any) {
      console.error('Inpainting error:', error);
      
      let errorMsg: string = ERROR_MESSAGES.INPAINTING_FAILED;
      
      if (error.response?.status === 503) {
        errorMsg = 'Service unavailable. Please try again later.';
      } else if (!error.response) {
        errorMsg = ERROR_MESSAGES.NETWORK_ERROR;
      }
      
      setErrorMessage(errorMsg);
      setTimeout(() => setErrorMessage(null), 5000);
    } finally {
      setIsApplyingErase(false);
    }
  };

  // Flatten all layers into a single image and return base64
  const getFlattenedImage = useCallback(async (): Promise<string> => {
    const stage = stageRef.current;
    if (!stage || !pageImage) {
      throw new Error('Stage or page image not available');
    }

    // Create a temporary canvas to flatten all layers
    const canvas = document.createElement('canvas');
    canvas.width = pageImage.width;
    canvas.height = pageImage.height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Failed to create canvas context');
    }

    // Draw the base image
    ctx.drawImage(pageImage, 0, 0);

    // Draw text elements on top
    textElements.forEach((textElement) => {
      if (!textElement.text) return; // Skip empty text

      ctx.save();
      
      // Apply transformations
      ctx.translate(textElement.x, textElement.y);
      ctx.rotate((textElement.rotation * Math.PI) / 180);
      
      // Set text properties
      ctx.font = `${textElement.fontSize}px ${textElement.fontFamily}`;
      ctx.fillStyle = textElement.color;
      ctx.textBaseline = 'top';
      
      // Handle multi-line text
      const lines = textElement.text.split('\n');
      lines.forEach((line, index) => {
        ctx.fillText(line, 0, index * textElement.fontSize * 1.2);
      });
      
      ctx.restore();
    });

    // Convert to base64
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1];
    
    return base64;
  }, [pageImage, textElements]);

  // Expose the flattening function to parent component
  useEffect(() => {
    if (onGetFlattenedImage) {
      onGetFlattenedImage(getFlattenedImage);
    }
  }, [getFlattenedImage, onGetFlattenedImage]);

  // Update parent when text elements change
  useEffect(() => {
    if (onPageModified && textElements.length > 0) {
      onPageModified({
        ...page,
        textElements: textElements,
        isModified: true,
      });
    }
  }, [textElements]); // Only track textElements changes, not page or onPageModified to avoid loops

  return (
    <div className="canvas-editor">
      <Toolbar
        currentTool={currentTool}
        brushSize={brushSize}
        textFormatting={textFormatting}
        zoom={zoom}
        canUndo={canUndo}
        canRedo={canRedo}
        onToolChange={setCurrentTool}
        onBrushSizeChange={setBrushSize}
        onTextFormattingChange={handleTextFormattingChange}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFitToScreen={handleFitToScreen}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onApplyErase={handleApplyErase}
        isApplyingErase={isApplyingErase}
        onExport={onExport}
        isExporting={isExporting}
        hasDocument={hasDocument}
      />

      <div ref={containerRef} className="canvas-container">
        <Stage
          ref={stageRef}
          width={stageSize.width}
          height={stageSize.height}
          onWheel={handleWheel}
          draggable={isDraggable}
          x={position.x}
          y={position.y}
          scaleX={zoom}
          scaleY={zoom}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onClick={handleStageClick}
          style={{ cursor: currentTool === 'erase' ? 'none' : currentTool === 'text' ? 'text' : 'default' }}
        >
          {/* Layer 1: Base Image Layer */}
          <Layer name="baseImage" listening={false}>
            {pageImage && (
              <KonvaImage
                image={pageImage}
                x={0}
                y={0}
                width={pageImage.width}
                height={pageImage.height}
                perfectDrawEnabled={false}
              />
            )}
          </Layer>

          {/* Layer 2: Erase Mask Layer */}
          <Layer name="eraseMask">
            {/* Render completed strokes */}
            {strokes.map((stroke) => (
              <Line
                key={stroke.id}
                points={stroke.points}
                stroke="rgba(255, 0, 0, 0.5)"
                strokeWidth={stroke.brushSize}
                tension={0.5}
                lineCap="round"
                lineJoin="round"
                globalCompositeOperation="source-over"
              />
            ))}
            
            {/* Render current stroke being drawn */}
            {isDrawing && currentStroke.length >= 4 && (
              <Line
                points={currentStroke}
                stroke="rgba(255, 0, 0, 0.5)"
                strokeWidth={brushSize}
                tension={0.5}
                lineCap="round"
                lineJoin="round"
                globalCompositeOperation="source-over"
              />
            )}
          </Layer>

          {/* Layer 3: Text Layer */}
          <Layer name="text">
            {textElements.map((textElement) => (
              <Text
                key={textElement.id}
                ref={(node) => {
                  if (node) {
                    textRefs.current.set(textElement.id, node);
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
                draggable={currentTool === 'text' && selectedTextId === textElement.id}
                onClick={() => handleTextClick(textElement.id)}
                onTap={() => handleTextClick(textElement.id)}
                onDragEnd={(e) => {
                  handleTextDragEnd(textElement.id, e.target.x(), e.target.y());
                }}
                onTransformEnd={(e) => {
                  const node = e.target;
                  const scaleX = node.scaleX();
                  const scaleY = node.scaleY();
                  
                  // Reset scale and apply to fontSize
                  node.scaleX(1);
                  node.scaleY(1);
                  
                  handleTextTransform(textElement.id, {
                    x: node.x(),
                    y: node.y(),
                    rotation: node.rotation(),
                    fontSize: Math.max(8, textElement.fontSize * Math.max(scaleX, scaleY)),
                  });
                }}
                opacity={textElement.text || editingTextId === textElement.id ? 1 : 0.5}
              />
            ))}
            {selectedTextId && currentTool === 'text' && (
              <Transformer
                ref={transformerRef}
                boundBoxFunc={(oldBox, newBox) => {
                  // Limit resize
                  if (newBox.width < 20 || newBox.height < 20) {
                    return oldBox;
                  }
                  return newBox;
                }}
                enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
                rotateEnabled={true}
              />
            )}
          </Layer>

          {/* Layer 4: UI Layer */}
          <Layer name="ui" listening={false}>
            {/* Brush cursor */}
            {currentTool === 'erase' && cursorPos && (
              <Circle
                x={cursorPos.x}
                y={cursorPos.y}
                radius={brushSize / 2}
                stroke="rgba(255, 0, 0, 0.8)"
                strokeWidth={2}
                dash={[5, 5]}
              />
            )}
          </Layer>
        </Stage>
      </div>

      {/* Error Toast */}
      {errorMessage && (
        <Toast
          message={errorMessage}
          type="error"
          onDismiss={() => setErrorMessage(null)}
          autoDismiss={true}
          autoDismissDelay={5000}
        />
      )}

      {/* Loading Overlay for Inpainting */}
      {isApplyingErase && (
        <LoadingSpinner
          size="large"
          message="Applying AI inpainting..."
          overlay={true}
        />
      )}
    </div>
  );
};

export default CanvasEditor;
