import { useEffect, useRef, useState, useCallback } from 'react';
import { Stage, Layer, Image as KonvaImage, Circle, Text, Transformer, Shape } from 'react-konva';
import { Page, Stroke, TextElement } from '../types';
import { ToolType, TextFormatting, InpaintingOperation, InpaintedPatch } from '../types/editor';
import { CANVAS_CONSTRAINTS, ERROR_MESSAGES } from '../utils/constants';
import { throttle } from '../utils/performance';
import { useHistory } from '../hooks/useHistory';
import { documentAnalyzer } from '../services/documentAnalyzer';
import { getAbsoluteApiUrl } from '../utils/urlHelper';
import { RealisticText } from './RealisticText';
import Toolbar from './Toolbar';
import Toast from './Toast';
import LoadingSpinner from './LoadingSpinner';
import api from '../utils/api';
import './CanvasEditor.css';

// Create checkerboard pattern for erase brush visualization
const createCheckerboardPattern = (): HTMLCanvasElement => {
  const patternCanvas = document.createElement('canvas');
  const patternSize = 16; // 16x16px total (8px squares in 2x2 grid)
  patternCanvas.width = patternSize;
  patternCanvas.height = patternSize;

  const ctx = patternCanvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create pattern context');

  const squareSize = patternSize / 2; // 8px squares

  // Draw white squares at (0,0) and (8,8)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, squareSize, squareSize);
  ctx.fillRect(squareSize, squareSize, squareSize, squareSize);

  // Draw dark gray squares at (8,0) and (0,8)
  ctx.fillStyle = '#666666';
  ctx.fillRect(squareSize, 0, squareSize, squareSize);
  ctx.fillRect(0, squareSize, squareSize, squareSize);

  return patternCanvas;
};

// Component to render a stroke with checkerboard pattern
interface PatternStrokeProps {
  points: number[];
  brushSize: number;
  patternImage: HTMLCanvasElement;
}

const PatternStroke = ({ points, brushSize, patternImage }: PatternStrokeProps) => {
  return (
    <Shape
      sceneFunc={(context) => {
        if (points.length < 4) return;

        const ctx = context as any;

        // Create pattern from the checkerboard canvas
        const pattern = ctx.createPattern(patternImage, 'repeat');

        if (!pattern) {
          console.error('Failed to create pattern');
          return;
        }

        // Apply pattern as stroke style
        ctx.strokeStyle = pattern;
        ctx.lineWidth = brushSize;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Draw the stroke path
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);

        for (let i = 2; i < points.length; i += 2) {
          ctx.lineTo(points[i], points[i + 1]);
        }

        ctx.stroke();
      }}
    />
  );
};

interface CanvasEditorProps {
  page: Page;
  sessionId?: string;
  onPageModified?: (page: Page) => void;
  onExport?: () => void;
  isExporting?: boolean;
  hasDocument?: boolean;
  onGetFlattenedImage?: (getFlattenFn: () => Promise<string>) => void;
  savePageState?: (pageNumber: number, state: any) => void;
  loadPageState?: (pageNumber: number) => any | null;
}

const CanvasEditor = ({
  page,
  sessionId,
  onPageModified: _onPageModified,
  onExport,
  isExporting = false,
  hasDocument = false,
  onGetFlattenedImage,
  savePageState,
  loadPageState,
}: CanvasEditorProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
  const [pageImage, setPageImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const stageRef = useRef<any>(null);
  const [checkerboardPattern, setCheckerboardPattern] = useState<HTMLCanvasElement | null>(null);

  // Editor state
  const [currentTool, setCurrentTool] = useState<ToolType>('hand');
  const [brushSize, setBrushSize] = useState(20);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentStroke, setCurrentStroke] = useState<number[]>([]);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [isApplyingErase, setIsApplyingErase] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Inpainting state
  const [inpaintingHistory, setInpaintingHistory] = useState<InpaintingOperation[]>([]);
  const [originalBaseImageUrl] = useState<string>(page.imageUrl); // Immutable - never changes
  const [inpaintedPatches, setInpaintedPatches] = useState<InpaintedPatch[]>([]);
  const [patchImages, setPatchImages] = useState<Map<string, HTMLImageElement>>(new Map());

  // Text tool state
  const [textElements, setTextElements] = useState<TextElement[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [textFormatting, setTextFormatting] = useState<TextFormatting>({
    fontFamily: "'Caveat', cursive",
    fontSize: 72 * 3, // Scaled for high-res PDF canvas (300 DPI)
    color: '#2a2e34', // Default dark gray
    fontWeight: 'normal',
    fontStyle: 'normal',
    textDecoration: 'none',
    opacity: 0.9,
    blurRadius: 0.35,
    realisticMode: true, // Auto mode by default
  });
  const transformerRef = useRef<any>(null);
  const textRefs = useRef<Map<string, any>>(new Map());
  const textBeforeEditRef = useRef<string>('');
  const baseImageLayerRef = useRef<any>(null);

  // History management
  const {
    canUndo,
    canRedo,
    addHistoryEntry,
    undo,
    redo,
    clearHistory,
    setInitialState,
    restoreHistory,
    history,
    historyIndex,
  } = useHistory();

  // Initialize checkerboard pattern on component mount
  useEffect(() => {
    const pattern = createCheckerboardPattern();
    setCheckerboardPattern(pattern);
  }, []);

  // Update text formatting when page.isScanned changes
  useEffect(() => {
    // Load mode preference from localStorage
    const savedMode = localStorage.getItem('scanscribe_realistic_mode');
    const realisticMode = savedMode !== 'manual'; // Default to auto

    setTextFormatting(prev => ({
      ...prev,
      color: page.isScanned ? '#2a2e34' : '#000000',
      realisticMode,
    }));
  }, [page.isScanned]);

  // Load page image and restore state if available
  useEffect(() => {
    // Reset pageImage to null first to ensure clean state
    setPageImage(null);
    
    // Try to load saved page state
    const savedState = loadPageState ? loadPageState(page.pageNumber) : null;

    const img = new window.Image();
    // Use saved imageUrl if available (for inpainted images), otherwise use page.imageUrl
    const imageUrlToLoad = savedState?.imageUrl || page.imageUrl;
    
    // Convert relative URLs to absolute URLs pointing to Azure backend
    const absoluteUrl = getAbsoluteApiUrl(imageUrlToLoad);
    
    // Add cache-busting timestamp to prevent stale cache issues
    const cacheBustUrl = `${absoluteUrl}?t=${Date.now()}`;
    
    console.log('[CanvasEditor] Loading image:', cacheBustUrl);
    
    // Set crossOrigin to handle CORS properly
    img.crossOrigin = 'anonymous';
    img.src = cacheBustUrl;
    
    img.onload = () => {
      console.log('[CanvasEditor] Image loaded successfully:', img.width, 'x', img.height);
      // Set the image state which will trigger re-render
      setPageImage(img);
      // Fit to screen on initial load
      fitToScreen(img.width, img.height);
    };
    
    img.onerror = (error) => {
      // Comprehensive error logging with URL and error details
      console.error('[CanvasEditor] Image failed to load:', {
        url: cacheBustUrl,
        originalUrl: imageUrlToLoad,
        error: error,
        errorMessage: typeof error === 'string' ? error : (error as Event).type || 'Unknown error',
        pageNumber: page.pageNumber
      });
      
      // Show error toast notification to user
      setErrorMessage('Failed to load PDF page. Please try refreshing or re-uploading the document.');
    };

    if (savedState) {
      // Restore saved state
      setTextElements(savedState.textElements || []);
      setStrokes(savedState.strokes || []);
      setInpaintingHistory(savedState.inpaintingHistory || []);
      setInpaintedPatches(savedState.inpaintedPatches || []);
      
      // Restore patch images if available
      if (savedState.patchImages) {
        const restoredPatchImages = new Map<string, HTMLImageElement>();
        savedState.patchImages.forEach((patchData: any) => {
          const img = new window.Image();
          img.src = patchData.url;
          restoredPatchImages.set(patchData.id, img);
        });
        setPatchImages(restoredPatchImages);
      }

      // Restore history stack
      if (savedState.historyStack && savedState.historyStack.length > 0) {
        // Reconstruct snapshots from history entries
        const reconstructedSnapshots: any[] = [
          {
            strokes: [],
            textElements: [],
          }
        ];
        
        savedState.historyStack.forEach((entry: any) => {
          if (entry.data?.snapshot) {
            reconstructedSnapshots.push(entry.data.snapshot);
          }
        });

        restoreHistory(savedState.historyStack, savedState.historyIndex, reconstructedSnapshots);
      } else {
        // No history to restore, set initial state
        clearHistory();
        setInitialState({
          strokes: savedState.strokes || [],
          textElements: savedState.textElements || [],
        });
      }
    } else {
      // No saved state - initialize with default values
      const initialStrokes: Stroke[] = [];
      const initialTextElements = page.textElements || [];

      setStrokes(initialStrokes);
      setTextElements(initialTextElements);
      setInpaintingHistory([]);
      setInpaintedPatches([]);
      setPatchImages(new Map());

      // Clear history and set initial state
      clearHistory();
      setInitialState({
        strokes: initialStrokes,
        textElements: initialTextElements,
      });
    }
  }, [page.pageNumber]); // Only depend on page number changes, not imageUrl to avoid reloading after inpainting

  // Force layer redraw when pageImage changes
  useEffect(() => {
    if (pageImage && baseImageLayerRef.current) {
      console.log('[CanvasEditor] Forcing layer redraw after pageImage update');
      // Use requestAnimationFrame to ensure the layer is ready
      requestAnimationFrame(() => {
        if (baseImageLayerRef.current) {
          baseImageLayerRef.current.batchDraw();
        }
      });
    }
  }, [pageImage]);

  // Save page state when switching pages (cleanup function)
  useEffect(() => {
    return () => {
      // Save current page state before unmounting or page change
      if (savePageState) {
        // Convert patchImages Map to serializable format
        const patchImagesArray = Array.from(patchImages.entries()).map(([id, img]) => ({
          id,
          url: img.src,
        }));
        
        savePageState(page.pageNumber, {
          pageNumber: page.pageNumber,
          imageUrl: originalBaseImageUrl, // Use original, not modified
          textElements: textElements,
          strokes: strokes,
          inpaintingHistory: inpaintingHistory,
          inpaintedPatches: inpaintedPatches,
          patchImages: patchImagesArray,
          historyStack: history,
          historyIndex: historyIndex,
        });
      }
    };
  }, [page.pageNumber, originalBaseImageUrl, textElements, strokes, inpaintingHistory, inpaintedPatches, patchImages, history, historyIndex, savePageState]);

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
        // Add to history if text changed during editing
        const currentText = textElement.text;
        if (textBeforeEditRef.current !== currentText) {
          addHistoryEntry('text', {
            textId: editingTextId,
            oldText: textBeforeEditRef.current,
            newText: currentText,
            snapshot: {
              strokes: strokes,
              textElements: textElements,
            },
          });
        }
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
      // Only handle Stage drag, not text element drag
      if (e.target === e.target.getStage()) {
        setPosition({
          x: e.target.x(),
          y: e.target.y(),
        });
      }
    }, 33), // 33ms = ~30 FPS
    []
  );

  const handleDragEnd = (e: any) => {
    // Only handle Stage drag, not text element drag
    if (e.target === e.target.getStage()) {
      setPosition({
        x: e.target.x(),
        y: e.target.y(),
      });
    }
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

  const isDraggable = currentTool === 'hand' || (zoom > 1 && currentTool !== 'erase' && currentTool !== 'text');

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
        fontWeight: textFormatting.fontWeight || 'normal',
        fontStyle: textFormatting.fontStyle || 'normal',
        textDecoration: textFormatting.textDecoration || 'none',
        opacity: textFormatting.opacity,
        blurRadius: textFormatting.blurRadius,
        realisticMode: textFormatting.realisticMode,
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
        // Add to history if text changed during editing
        const textElement = textElements.find(t => t.id === editingTextId);
        if (textElement && textBeforeEditRef.current !== textElement.text) {
          addHistoryEntry('text', {
            textId: editingTextId,
            oldText: textBeforeEditRef.current,
            newText: textElement.text,
            snapshot: {
              strokes: strokes,
              textElements: textElements,
            },
          });
        }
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

  // Touch event handlers for mobile support
  const handleTouchStart = (e: any) => {
    // Prevent default to avoid scrolling while drawing
    if (currentTool === 'erase') {
      e.evt.preventDefault();
    }
    handleMouseDown(e);
  };

  const handleTouchMove = (e: any) => {
    if (currentTool === 'erase') {
      e.evt.preventDefault();
    }
    handleMouseMove();
  };

  const handleTouchEnd = (e: any) => {
    if (currentTool === 'erase') {
      e.evt.preventDefault();
    }
    handleMouseUp();
  };

  // Text element handlers
  const handleTextClick = (textId: string) => {
    if (currentTool === 'text') {
      setSelectedTextId(textId);
      // Don't immediately enter edit mode - let user double-click to edit
    }
  };

  const handleTextDoubleClick = (textId: string) => {
    if (currentTool === 'text') {
      setSelectedTextId(textId);
      setEditingTextId(textId);
      // Store initial text for history tracking
      const textElement = textElements.find(t => t.id === textId);
      if (textElement) {
        textBeforeEditRef.current = textElement.text;
      }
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
      // Add to history if text changed during editing
      if (editingTextId) {
        const textElement = textElements.find(t => t.id === editingTextId);
        if (textElement && textBeforeEditRef.current !== textElement.text) {
          addHistoryEntry('text', {
            textId: editingTextId,
            oldText: textBeforeEditRef.current,
            newText: textElement.text,
            snapshot: {
              strokes: strokes,
              textElements: textElements,
            },
          });
        }
      }
      setSelectedTextId(null);
      setEditingTextId(null);
    }
  };

  const handleDeleteText = () => {
    if (!selectedTextId) return;

    const textToDelete = textElements.find(t => t.id === selectedTextId);
    if (!textToDelete) return;

    const updatedElements = textElements.filter(t => t.id !== selectedTextId);
    setTextElements(updatedElements);
    setSelectedTextId(null);
    setEditingTextId(null);

    // Add to history
    addHistoryEntry('delete', {
      textElement: textToDelete,
      snapshot: {
        strokes: strokes,
        textElements: updatedElements,
      },
    });
  };

  // Apply text alignment positioning logic
  const applyTextAlignment = (textId: string, alignment: 'left' | 'center' | 'right') => {
    const textNode = textRefs.current.get(textId);
    if (!textNode) return;

    const textElement = textElements.find(t => t.id === textId);
    if (!textElement) return;

    // Get text width using Konva's getWidth() method
    const textWidth = textNode.getWidth();
    const currentAlign = textElement.align || 'left';
    let currentX = textElement.x;

    // First, reverse the current alignment to get the "left-aligned" x position
    switch (currentAlign) {
      case 'left':
        // Already at left position, no adjustment needed
        break;
      case 'center':
        // Current x is centered, so add back half width to get left position
        currentX = currentX + textWidth / 2;
        break;
      case 'right':
        // Current x is right-aligned, so add back full width to get left position
        currentX = currentX + textWidth;
        break;
    }

    // Now apply the new alignment from the left position
    let newX = currentX;
    switch (alignment) {
      case 'left':
        // No adjustment needed for left alignment
        newX = currentX;
        break;
      case 'center':
        // Center: x - width/2
        newX = currentX - textWidth / 2;
        break;
      case 'right':
        // Right: x - width
        newX = currentX - textWidth;
        break;
    }

    // Update text element with new alignment and position
    const updatedElements = textElements.map(t =>
      t.id === textId ? {
        ...t,
        align: alignment,
        x: newX,
      } : t
    );
    setTextElements(updatedElements);

    // Update the text node's align property
    textNode.align(alignment);
    
    // Call batchDraw() to re-render
    textNode.getLayer()?.batchDraw();

    return updatedElements;
  };

  const handleAutoMatch = () => {
    if (!pageImage) return;

    try {
      // Analyze the document
      const analysis = documentAnalyzer.analyzeDocument(pageImage);

      // Apply detected settings to text formatting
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

      console.log('[AutoMatch] Applied settings:', analysis);
    } catch (error) {
      console.error('[AutoMatch] Failed to analyze document:', error);
      setErrorMessage('Failed to analyze document. Using default settings.');
      setTimeout(() => setErrorMessage(null), 3000);
    }
  };

  const handleTextFormattingChange = (formatting: Partial<TextFormatting>) => {
    const newFormatting = { ...textFormatting, ...formatting };
    setTextFormatting(newFormatting);

    // Save mode preference to localStorage
    if (formatting.realisticMode !== undefined) {
      localStorage.setItem('scanscribe_realistic_mode', formatting.realisticMode ? 'auto' : 'manual');
    }

    // Apply to selected text if any
    if (selectedTextId) {
      // If alignment is being changed, apply positioning logic
      if (formatting.align) {
        const updatedElements = applyTextAlignment(selectedTextId, formatting.align);
        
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
      } else {
        // Apply other formatting changes
        const updatedElements = textElements.map(t =>
          t.id === selectedTextId ? {
            ...t,
            fontFamily: formatting.fontFamily ?? t.fontFamily,
            fontSize: formatting.fontSize ?? t.fontSize,
            color: formatting.color ?? t.color,
            fontWeight: formatting.fontWeight ?? t.fontWeight,
            fontStyle: formatting.fontStyle ?? t.fontStyle,
            textDecoration: formatting.textDecoration ?? t.textDecoration,
            opacity: formatting.opacity ?? t.opacity,
            blurRadius: formatting.blurRadius ?? t.blurRadius,
            realisticMode: formatting.realisticMode ?? t.realisticMode,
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
    }
  };

  // Undo/Redo handlers
  const handleUndo = () => {
    const snapshot = undo();
    if (snapshot) {
      // Apply snapshot to both strokes and textElements
      setStrokes(snapshot.strokes);
      setTextElements(snapshot.textElements);
      
      // Clear any active selections to avoid confusion
      setSelectedTextId(null);
      setEditingTextId(null);
    }
  };

  const handleRedo = () => {
    const snapshot = redo();
    if (snapshot) {
      // Apply snapshot to both strokes and textElements
      setStrokes(snapshot.strokes);
      setTextElements(snapshot.textElements);
      
      // Clear any active selections to avoid confusion
      setSelectedTextId(null);
      setEditingTextId(null);
    }
  };

  // Handle global keyboard shortcuts (when not editing text)
  useEffect(() => {
    const handleKeyboardShortcuts = (e: KeyboardEvent) => {
      // Don't handle shortcuts while editing text content
      if (editingTextId) return;

      // Ctrl+Z / Cmd+Z for Undo
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }

      // Ctrl+Y / Cmd+Shift+Z for Redo
      if ((e.ctrlKey && e.key === 'y') || (e.metaKey && e.shiftKey && e.key === 'z')) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Delete or Backspace to delete selected text (only when text is selected but not being edited)
      if (selectedTextId && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        handleDeleteText();
        return;
      }

      // Escape to deselect
      if (e.key === 'Escape' && selectedTextId) {
        e.preventDefault();
        setSelectedTextId(null);
        setEditingTextId(null);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyboardShortcuts);
    return () => window.removeEventListener('keydown', handleKeyboardShortcuts);
  }, [editingTextId, selectedTextId]);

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

      // Extract document_id from the original page URL (not baseImageUrl which may be inpainted)
      // URL format: /api/pages/{document_id}/{page_number} or /api/pages/{document_id}/{page_number}/inpainted
      const urlParts = page.imageUrl.split('/');
      const documentId = urlParts[3]; // Index 3 is always the document_id

      // Validate sessionId is available
      if (!sessionId) {
        throw new Error('Session ID is required for inpainting');
      }

      // Call patch-based inpainting API
      const response = await api.post('/inpaint', {
        session_id: sessionId,
        document_id: documentId,
        page_number: page.pageNumber,
        mask_data: maskBase64,
      });

      // Response now contains patch data: { patch_url, patch_x, patch_y, patch_width, patch_height, processing_time }
      const { patch_url, patch_x, patch_y, patch_width, patch_height, processing_time } = response.data;

      console.log('[CanvasEditor] Received patch:', { patch_url, patch_x, patch_y, patch_width, patch_height });

      // Load the patch image
      const patchImg = new window.Image();
      
      // Convert relative URLs to absolute URLs pointing to Azure backend
      const absolutePatchUrl = getAbsoluteApiUrl(patch_url);
      const cacheBustUrl = `${absolutePatchUrl}?t=${Date.now()}`;
      
      console.log('[CanvasEditor] Loading patch image:', cacheBustUrl);
      patchImg.crossOrigin = 'anonymous';
      patchImg.src = cacheBustUrl;

      await new Promise<void>((resolve, reject) => {
        patchImg.onload = () => {
          console.log('[CanvasEditor] Patch loaded successfully:', patch_width, 'x', patch_height);
          
          // Create new patch object
          const newPatch: InpaintedPatch = {
            id: `patch-${Date.now()}-${Math.random()}`,
            url: cacheBustUrl,
            x: patch_x,
            y: patch_y,
            width: patch_width,
            height: patch_height,
            timestamp: Date.now()
          };
          
          // Add patch to patches array
          const updatedPatches = [...inpaintedPatches, newPatch];
          setInpaintedPatches(updatedPatches);
          
          // Store patch image in Map
          setPatchImages(prev => {
            const newMap = new Map(prev);
            newMap.set(newPatch.id, patchImg);
            return newMap;
          });
          
          // Clear strokes after successful inpainting but preserve text elements
          const newStrokes: Stroke[] = [];
          setStrokes(newStrokes);

          // Add inpainting action to history with patch data
          addHistoryEntry('erase', {
            type: 'inpaint',
            patch: newPatch,
            snapshot: {
              strokes: newStrokes,
              textElements: textElements,
              patches: updatedPatches,
            },
          });

          console.log(`✓ Inpainting completed in ${processing_time.toFixed(2)}s`);
          
          resolve();
        };
        
        patchImg.onerror = (error) => {
          // Comprehensive error logging for patch image load failures
          console.error('[CanvasEditor] Patch image failed to load:', {
            url: cacheBustUrl,
            originalUrl: patch_url,
            error: error,
            errorMessage: typeof error === 'string' ? error : (error as Event).type || 'Unknown error',
            pageNumber: page.pageNumber
          });
          reject(new Error('Failed to load patch image'));
        };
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

    // Layer 1: Draw the original base image first
    ctx.drawImage(pageImage, 0, 0);

    // Layer 2: Draw all inpainted patches at their x,y positions
    for (const patch of inpaintedPatches) {
      const patchImg = patchImages.get(patch.id);
      if (patchImg) {
        ctx.drawImage(patchImg, patch.x, patch.y, patch.width, patch.height);
      }
    }

    // Layer 3: Draw text elements on top
    textElements.forEach((textElement) => {
      if (!textElement.text) return; // Skip empty text

      ctx.save();

      // Apply transformations
      ctx.translate(textElement.x, textElement.y);
      ctx.rotate((textElement.rotation * Math.PI) / 180);

      // For scanned documents, apply multiply blend mode and blur
      if (page.isScanned) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = textElement.opacity !== undefined ? textElement.opacity : 0.9;
        
        // Apply blur using shadow blur (canvas doesn't have direct blur filter)
        const blurRadius = textElement.blurRadius !== undefined ? textElement.blurRadius : 0.35;
        if (blurRadius > 0) {
          ctx.shadowBlur = blurRadius * 2; // Multiply by 2 for visible effect
          ctx.shadowColor = textElement.color;
        }
      }

      // Set text properties with formatting
      const fontStyle = textElement.fontStyle || 'normal';
      const fontWeight = textElement.fontWeight || 'normal';
      ctx.font = `${fontStyle} ${fontWeight} ${textElement.fontSize}px ${textElement.fontFamily}`;
      ctx.fillStyle = textElement.color;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      // Handle multi-line text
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
      });

      ctx.restore();
    });

    // Convert to base64
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1];

    return base64;
  }, [pageImage, inpaintedPatches, patchImages, textElements]);

  // Expose the flattening function to parent component
  useEffect(() => {
    if (onGetFlattenedImage) {
      onGetFlattenedImage(getFlattenedImage);
    }
  }, [getFlattenedImage, onGetFlattenedImage]); // Update when function changes

  // Update parent when text elements change - DISABLED to prevent infinite loop
  // The parent will get updates through savePageState instead
  // useEffect(() => {
  //   if (onPageModified && textElements.length > 0) {
  //     onPageModified({
  //       ...page,
  //       textElements: textElements,
  //       isModified: true,
  //     });
  //   }
  // }, [textElements]);

  // Debug logging
  console.log('[CanvasEditor] Render - pageImage:', !!pageImage, 'stageSize:', stageSize, 'zoom:', zoom);

  return (
    <div className="canvas-editor">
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
          onDragMove={isDraggable ? handleDragMove : undefined}
          onDragEnd={isDraggable ? handleDragEnd : undefined}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onClick={handleStageClick}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{ 
            cursor: currentTool === 'erase' ? 'none' : 
                   currentTool === 'text' ? 'text' : 
                   currentTool === 'hand' ? 'grab' : 
                   'default' 
          }}
        >
          {/* Layer 1: Base Image Layer (Original - Never Changes) */}
          <Layer name="baseImage" listening={false} ref={baseImageLayerRef}>
            {pageImage && (
              <KonvaImage
                image={pageImage}
                x={0}
                y={0}
                width={pageImage.width}
                height={pageImage.height}
              />
            )}
          </Layer>

          {/* Layer 2: Inpainted Patches Layer (NEW - Layered on top of original) */}
          <Layer name="patches" listening={false}>
            {inpaintedPatches.map((patch) => {
              const patchImg = patchImages.get(patch.id);
              if (!patchImg) return null;
              
              return (
                <KonvaImage
                  key={patch.id}
                  image={patchImg}
                  x={patch.x}
                  y={patch.y}
                  width={patch.width}
                  height={patch.height}
                />
              );
            })}
          </Layer>

          {/* Layer 3: Erase Mask Layer */}
          <Layer name="eraseMask">
            {/* Render completed strokes */}
            {checkerboardPattern && strokes.map((stroke) => (
              <PatternStroke
                key={stroke.id}
                points={stroke.points}
                brushSize={stroke.brushSize}
                patternImage={checkerboardPattern}
              />
            ))}

            {/* Render current stroke being drawn */}
            {checkerboardPattern && isDrawing && currentStroke.length >= 4 && (
              <PatternStroke
                points={currentStroke}
                brushSize={brushSize}
                patternImage={checkerboardPattern}
              />
            )}
          </Layer>

          {/* Layer 4: Text Layer */}
          <Layer name="text">
            {textElements.map((textElement) => {
              // Use RealisticText component for scanned documents with character-level variations
              if (page.isScanned && textElement.realisticMode) {
                return (
                  <RealisticText
                    key={textElement.id}
                    textElement={textElement}
                    isSelected={selectedTextId === textElement.id}
                    isEditing={editingTextId === textElement.id}
                    onTextRef={(id, node) => {
                      if (node) {
                        textRefs.current.set(id, node);
                      } else {
                        textRefs.current.delete(id);
                      }
                    }}
                    onClick={() => handleTextClick(textElement.id)}
                    onDblClick={() => handleTextDoubleClick(textElement.id)}
                    onDragEnd={(x, y) => handleTextDragEnd(textElement.id, x, y)}
                    onTransformEnd={(attrs) => handleTextTransform(textElement.id, attrs)}
                    draggable={currentTool === 'text' && selectedTextId === textElement.id && editingTextId !== textElement.id}
                  />
                );
              }
              
              // Fallback: Simple rendering for scanned documents in manual mode
              if (page.isScanned) {
                const blurAmount = (textElement.blurRadius !== undefined ? textElement.blurRadius : 0.4) * textElement.fontSize;
                
                return (
                  <Text
                    key={textElement.id}
                    ref={(node) => {
                      if (node) {
                        textRefs.current.set(textElement.id, node);
                        node.shadowForStrokeEnabled(false);
                        node.cache({ pixelRatio: 2 });
                        node.getLayer()?.batchDraw();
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
                    opacity={textElement.opacity !== undefined ? textElement.opacity : 0.95}
                    shadowColor={textElement.color}
                    shadowBlur={blurAmount}
                    shadowOpacity={0.3}
                    shadowOffset={{ x: 0, y: 0 }}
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

              // For normal PDFs, render Text directly without Group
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
                  opacity={textElement.text || editingTextId === textElement.id ? 1 : 0.5}
                />
              );
            })}
            {selectedTextId && currentTool === 'text' && editingTextId !== selectedTextId && (
              <Transformer
                ref={transformerRef}
                boundBoxFunc={(oldBox, newBox) => {
                  // Limit resize
                  if (newBox.width < 50 || newBox.height < 30) {
                    return oldBox;
                  }
                  return newBox;
                }}
                enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right', 'middle-left', 'middle-right']}
                rotateEnabled={true}
                rotateAnchorOffset={30}
                borderStroke="#4299e1"
                borderStrokeWidth={2}
                anchorFill="#4299e1"
                anchorStroke="#ffffff"
                anchorSize={8}
                anchorCornerRadius={4}
              />
            )}
          </Layer>

          {/* Layer 5: UI Layer (Brush Cursor) */}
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
          message="Applying Generative Fill..."
          overlay={true}
        />
      )}

      {/* Toolbar */}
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
        selectedTextId={selectedTextId}
        onDeleteText={handleDeleteText}
        selectedTextFormatting={selectedTextId ? textElements.find(t => t.id === selectedTextId) : undefined}
        onAutoMatch={handleAutoMatch}
        isScanned={page.isScanned || false}
      />
    </div>
  );
};

export default CanvasEditor;
