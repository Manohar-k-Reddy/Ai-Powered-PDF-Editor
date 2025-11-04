# Design Document: ScanScribe Bug Fixes & UI Enhancements V2

## Overview

This design document addresses critical bugs in the existing ScanScribe implementation and introduces UI/UX improvements based on user feedback and mockup designs. The focus is on fixing the multiple inpainting limitation, text tool issues, and modernizing the interface.

## Architecture Changes

### Current Issues Analysis

**Issue 1: Single Inpainting Limitation**
- **Root Cause**: After inpainting, the system clears strokes but doesn't properly update the base image reference for subsequent operations
- **Impact**: Users cannot perform multiple erase operations on the same page
- **Solution**: Update the page image state and maintain inpainting history

**Issue 2: Text Tool Undo/Redo Broken**
- **Root Cause**: History management doesn't properly track text operations; snapshots may not include complete state
- **Impact**: Undo/redo doesn't work for text additions, deletions, or modifications
- **Solution**: Fix history snapshot mechanism and ensure all text operations are tracked

**Issue 3: Text Deletion Not Working**
- **Root Cause**: No delete functionality implemented; keyboard handlers don't distinguish between text editing and element deletion
- **Impact**: Users cannot remove unwanted text elements
- **Solution**: Add delete button and keyboard shortcuts with proper context detection

## Component Design Updates

### 1. Canvas Editor Component Enhancements

#### 1.0 Checkerboard Mosaic Pattern for Erase Brush

**Implementation:**
Replace the red translucent overlay with a black and gray checkerboard pattern for better visual clarity.

```typescript
// Create checkerboard pattern
const createCheckerboardPattern = (): HTMLCanvasElement => {
  const patternCanvas = document.createElement('canvas');
  const patternSize = 8; // 4px squares, 2x2 grid = 8px total
  patternCanvas.width = patternSize;
  patternCanvas.height = patternSize;
  
  const ctx = patternCanvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create pattern context');
  
  // Draw checkerboard pattern
  ctx.fillStyle = '#000000'; // Black
  ctx.fillRect(0, 0, 4, 4);
  ctx.fillRect(4, 4, 4, 4);
  
  ctx.fillStyle = '#808080'; // Gray
  ctx.fillRect(4, 0, 4, 4);
  ctx.fillRect(0, 4, 4, 4);
  
  return patternCanvas;
};

// In component state
const [checkerboardPattern, setCheckerboardPattern] = useState<HTMLCanvasElement | null>(null);

// Initialize pattern on mount
useEffect(() => {
  const pattern = createCheckerboardPattern();
  setCheckerboardPattern(pattern);
}, []);

// Use pattern in Line components
<Line
  points={stroke.points}
  fillPatternImage={checkerboardPattern}
  strokeWidth={stroke.brushSize}
  // ... other props
/>
```

**Benefits:**
- Lightweight: Static pattern, no real-time processing
- Clear visual feedback: Mosaic effect indicates "marked for removal"
- Performance: Minimal CPU overhead compared to red overlay
- Professional: Similar to industry-standard design tools

#### 1.1 Multiple Inpainting Support

**State Management Changes:**
```typescript
interface CanvasEditorState {
  // ... existing state
  inpaintingHistory: InpaintingOperation[];
  baseImageUrl: string; // Track current base image
  hasUnappliedStrokes: boolean;
}

interface InpaintingOperation {
  id: string;
  timestamp: number;
  originalImageUrl: string;
  resultImageUrl: string;
  maskData: string;
}
```

**Implementation Strategy:**
1. After successful inpainting, update `baseImageUrl` to the inpainted result
2. Store inpainting operation in `inpaintingHistory`
3. Allow new strokes to be drawn on the updated image
4. Each "Apply Erase" operation works on the current base image state

**Code Changes:**
```typescript
const handleApplyErase = async () => {
  // ... existing validation
  
  try {
    // Generate mask from current strokes
    const maskBase64 = generateMaskFromStrokes(strokes);
    
    // Call inpainting API with current base image
    const response = await api.post('/inpaint', {
      document_id: extractDocumentId(baseImageUrl),
      page_number: page.pageNumber,
      mask_data: maskBase64,
    });
    
    // Store inpainting operation
    const operation: InpaintingOperation = {
      id: `inpaint-${Date.now()}`,
      timestamp: Date.now(),
      originalImageUrl: baseImageUrl,
      resultImageUrl: response.data.inpainted_image_url,
      maskData: maskBase64,
    };
    
    setInpaintingHistory(prev => [...prev, operation]);
    
    // Update base image to inpainted result
    setBaseImageUrl(response.data.inpainted_image_url);
    
    // Load new image
    const newImg = new Image();
    newImg.src = response.data.inpainted_image_url;
    await new Promise((resolve) => { newImg.onload = resolve; });
    
    setPageImage(newImg);
    
    // Clear strokes but keep text elements and history
    setStrokes([]);
    setHasUnappliedStrokes(false);
    
    // Update page state
    if (onPageModified) {
      onPageModified({
        ...page,
        imageUrl: response.data.inpainted_image_url,
        isModified: true,
      });
    }
    
  } catch (error) {
    // ... error handling
  }
};
```

#### 1.2 Text Element Deletion

**New Functions:**
```typescript
const handleDeleteText = (textId: string) => {
  const textToDelete = textElements.find(t => t.id === textId);
  if (!textToDelete) return;
  
  const updatedElements = textElements.filter(t => t.id !== textId);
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
  
  // Delete or Backspace to delete selected text
  if (selectedTextId && (e.key === 'Delete' || e.key === 'Backspace')) {
    e.preventDefault();
    handleDeleteText(selectedTextId);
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
```

#### 1.3 Fixed History Management

**Updated History Hook:**
```typescript
export const useHistory = (): UseHistoryReturn => {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [snapshots, setSnapshots] = useState<EditorSnapshot[]>([]);

  const addHistoryEntry = useCallback((type: HistoryActionType, data: any) => {
    // Ensure snapshot is complete
    if (!data.snapshot || !data.snapshot.strokes || !data.snapshot.textElements) {
      console.error('Invalid snapshot data', data);
      return;
    }
    
    setHistory((prevHistory) => {
      // Truncate future history
      const newHistory = prevHistory.slice(0, historyIndex + 1);
      
      const entry: HistoryEntry = {
        type,
        data,
        timestamp: Date.now(),
      };
      
      newHistory.push(entry);
      
      // Maintain max size
      if (newHistory.length > MAX_HISTORY_SIZE) {
        newHistory.shift();
        setSnapshots((prev) => prev.slice(1));
        setHistoryIndex(MAX_HISTORY_SIZE - 1);
        return newHistory;
      }
      
      setHistoryIndex(newHistory.length - 1);
      return newHistory;
    });
    
    // Store snapshot
    setSnapshots((prevSnapshots) => {
      const newSnapshots = prevSnapshots.slice(0, historyIndex + 2);
      // Deep clone to prevent reference issues
      newSnapshots.push({
        strokes: JSON.parse(JSON.stringify(data.snapshot.strokes)),
        textElements: JSON.parse(JSON.stringify(data.snapshot.textElements)),
      });
      
      if (newSnapshots.length > MAX_HISTORY_SIZE + 1) {
        newSnapshots.shift();
      }
      
      return newSnapshots;
    });
  }, [historyIndex]);

  const undo = useCallback((): EditorSnapshot | null => {
    if (historyIndex < 0) return null;
    
    const newIndex = historyIndex - 1;
    setHistoryIndex(newIndex);
    
    // Return snapshot before the action
    return newIndex >= 0 ? snapshots[newIndex] : snapshots[0];
  }, [historyIndex, snapshots]);

  const redo = useCallback((): EditorSnapshot | null => {
    if (historyIndex >= history.length - 1) return null;
    
    const newIndex = historyIndex + 1;
    setHistoryIndex(newIndex);
    
    // Return snapshot after the action
    return snapshots[newIndex + 1];
  }, [historyIndex, history.length, snapshots]);

  // ... rest of implementation
};
```

### 2. Toolbar Component Redesign

#### 2.1 New Layout Structure

```typescript
interface ToolbarProps {
  // ... existing props
  onDeleteText?: () => void;
  selectedTextId?: string | null;
  historyActions?: HistoryAction[];
}

interface HistoryAction {
  type: string;
  description: string;
  timestamp: number;
}
```

**Component Structure:**
```tsx
<div className="toolbar">
  {/* Text Settings Section */}
  <div className="toolbar-section">
    <h3 className="toolbar-section-title">Text Settings</h3>
    <div className="text-settings-content">
      <div className="button-row">
        <button className="highlight-button">
          <HighlightIcon />
          Highlight
        </button>
        <button className="add-text-button">
          <PlusIcon />
          Add Text
        </button>
      </div>
      
      <div className="formatting-buttons">
        <button className="format-btn" title="Bold">B</button>
        <button className="format-btn" title="Italic">I</button>
        <button className="format-btn" title="Underline">U</button>
        <div className="divider"></div>
        <button className="format-btn" title="Align Left">
          <AlignLeftIcon />
        </button>
        <button className="format-btn" title="Align Center">
          <AlignCenterIcon />
        </button>
        <button className="format-btn" title="Align Right">
          <AlignRightIcon />
        </button>
      </div>
      
      <div className="font-controls">
        <select className="font-dropdown">
          <optgroup label="Normal Fonts">
            <option value="Arial">Arial</option>
            <option value="Times New Roman">Times New Roman</option>
            <option value="Georgia">Georgia</option>
            <option value="Helvetica">Helvetica</option>
            <option value="Verdana">Verdana</option>
          </optgroup>
          <optgroup label="Handwritten Fonts">
            <option value="'Caveat', cursive">Caveat</option>
            <option value="'Indie Flower', cursive">Indie Flower</option>
            <option value="'Permanent Marker', cursive">Permanent Marker</option>
            <option value="'Shadows Into Light', cursive">Shadows Into Light</option>
            <option value="'Kalam', cursive">Kalam</option>
            <option value="'Patrick Hand', cursive">Patrick Hand</option>
          </optgroup>
        </select>
        
        <select className="size-dropdown">
          <option value="12">12pt</option>
          <option value="14">14pt</option>
          {/* ... more sizes */}
        </select>
      </div>
      
      <div className="color-controls">
        <label>Color</label>
        <div className="color-picker-row">
          <div className="color-swatches">
            <button className="color-swatch red"></button>
            <button className="color-swatch blue"></button>
            <button className="color-swatch teal"></button>
            <button className="color-swatch gray"></button>
            <button className="color-swatch black"></button>
            <button className="color-swatch-add">+</button>
          </div>
        </div>
        <div className="recent-colors">
          <span>Recent</span>
          <div className="recent-color-swatches">
            {/* Recent colors */}
          </div>
        </div>
      </div>
      
      {selectedTextId && (
        <button className="delete-text-button" onClick={onDeleteText}>
          <TrashIcon />
          Delete Text
        </button>
      )}
    </div>
  </div>

  {/* Brush Settings Section */}
  {currentTool === 'erase' && (
    <div className="toolbar-section">
      <h3 className="toolbar-section-title">Brush Settings</h3>
      <div className="brush-settings-content">
        <select className="brush-style-dropdown">
          <option value="handwritten-script">Handwritten Script</option>
          <option value="round">Round</option>
          <option value="square">Square</option>
        </select>
        
        <div className="size-control">
          <label>Size</label>
          <input type="range" min="5" max="100" value={brushSize} />
          <span className="size-value">{brushSize}px</span>
        </div>
        
        <div className="color-control">
          <label>Color</label>
          <div className="color-swatches">
            {/* Color swatches */}
          </div>
        </div>
        
        <button className="apply-erase-button">
          Apply Erase
        </button>
      </div>
    </div>
  )}

  {/* History Section */}
  <div className="toolbar-section">
    <h3 className="toolbar-section-title">History</h3>
    <div className="history-content">
      <div className="history-buttons">
        <button className="history-btn" onClick={onUndo} disabled={!canUndo}>
          <UndoIcon />
        </button>
        <button className="history-btn" onClick={onRedo} disabled={!canRedo}>
          <RedoIcon />
        </button>
      </div>
      
      <div className="history-list">
        {historyActions?.slice(-5).reverse().map((action, index) => (
          <div key={index} className="history-item">
            <span className="history-description">{action.description}</span>
            <span className="history-time">{formatTime(action.timestamp)}</span>
          </div>
        ))}
      </div>
    </div>
  </div>

  {/* Export Section */}
  <div className="toolbar-section toolbar-section-bottom">
    <button className="export-pdf-button" onClick={onExport}>
      <DownloadIcon />
      Export PDF
    </button>
  </div>
</div>
```

#### 2.2 CSS Styling Updates

**Color Scheme:**
- Primary: `#4FD1C5` (Teal/Turquoise)
- Secondary: `#38B2AC`
- Background: `#F7FAFC`
- Text: `#2D3748`
- Border: `#E2E8F0`

**Key Styles:**
```css
.toolbar {
  width: 320px;
  background: #ffffff;
  border-left: 1px solid #E2E8F0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.toolbar-section {
  padding: 20px;
  border-bottom: 1px solid #E2E8F0;
}

.toolbar-section-title {
  font-size: 14px;
  font-weight: 600;
  color: #2D3748;
  margin-bottom: 16px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.add-text-button {
  background: #4FD1C5;
  color: white;
  border: none;
  border-radius: 8px;
  padding: 10px 16px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s;
}

.add-text-button:hover {
  background: #38B2AC;
}

.formatting-buttons {
  display: flex;
  gap: 4px;
  margin-bottom: 16px;
}

.format-btn {
  width: 36px;
  height: 36px;
  border: 1px solid #E2E8F0;
  border-radius: 6px;
  background: white;
  cursor: pointer;
  transition: all 0.2s;
}

.format-btn:hover {
  background: #F7FAFC;
  border-color: #4FD1C5;
}

.format-btn.active {
  background: #4FD1C5;
  color: white;
  border-color: #4FD1C5;
}

.color-swatch {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  transition: border-color 0.2s;
}

.color-swatch:hover,
.color-swatch.active {
  border-color: #4FD1C5;
}

.history-item {
  padding: 8px 12px;
  background: #F7FAFC;
  border-radius: 6px;
  margin-bottom: 8px;
  font-size: 12px;
}

.history-description {
  display: block;
  color: #2D3748;
  font-weight: 500;
}

.history-time {
  display: block;
  color: #718096;
  margin-top: 4px;
}

.export-pdf-button {
  width: 100%;
  background: #4FD1C5;
  color: white;
  border: none;
  border-radius: 8px;
  padding: 14px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s;
}

.export-pdf-button:hover {
  background: #38B2AC;
}
```

### 3. Page State Management

#### 3.1 Multi-Page State Persistence

**App Context Updates:**
```typescript
interface PageState {
  pageNumber: number;
  imageUrl: string;
  textElements: TextElement[];
  strokes: Stroke[];
  inpaintingHistory: InpaintingOperation[];
  historyStack: HistoryEntry[];
  historyIndex: number;
}

interface AppContextType {
  // ... existing
  pageStates: Map<number, PageState>;
  savePageState: (pageNumber: number, state: PageState) => void;
  loadPageState: (pageNumber: number) => PageState | null;
}
```

**Implementation:**
```typescript
const [pageStates, setPageStates] = useState<Map<number, PageState>>(new Map());

const savePageState = useCallback((pageNumber: number, state: PageState) => {
  setPageStates(prev => {
    const newMap = new Map(prev);
    newMap.set(pageNumber, state);
    return newMap;
  });
}, []);

const loadPageState = useCallback((pageNumber: number): PageState | null => {
  return pageStates.get(pageNumber) || null;
}, [pageStates]);

// In CanvasEditor, save state when switching pages
useEffect(() => {
  return () => {
    // Save current page state before unmounting
    savePageState(page.pageNumber, {
      pageNumber: page.pageNumber,
      imageUrl: baseImageUrl,
      textElements: textElements,
      strokes: strokes,
      inpaintingHistory: inpaintingHistory,
      historyStack: history,
      historyIndex: historyIndex,
    });
  };
}, [page.pageNumber, baseImageUrl, textElements, strokes, inpaintingHistory]);

// Load state when page changes
useEffect(() => {
  const savedState = loadPageState(page.pageNumber);
  if (savedState) {
    setBaseImageUrl(savedState.imageUrl);
    setTextElements(savedState.textElements);
    setStrokes(savedState.strokes);
    setInpaintingHistory(savedState.inpaintingHistory);
    // Restore history
    restoreHistory(savedState.historyStack, savedState.historyIndex);
  }
}, [page.pageNumber]);
```

## Data Model Updates

### Updated TypeScript Interfaces

```typescript
// Add to editor.ts
export interface InpaintingOperation {
  id: string;
  timestamp: number;
  originalImageUrl: string;
  resultImageUrl: string;
  maskData: string;
}

export interface PageState {
  pageNumber: number;
  imageUrl: string;
  textElements: TextElement[];
  strokes: Stroke[];
  inpaintingHistory: InpaintingOperation[];
  historyStack: HistoryEntry[];
  historyIndex: number;
}

export interface HistoryAction {
  type: 'text' | 'erase' | 'delete' | 'move' | 'format' | 'inpaint';
  description: string;
  timestamp: number;
}

// Font categories
export const NORMAL_FONTS = [
  { value: 'Arial', label: 'Arial' },
  { value: 'Times New Roman', label: 'Times New Roman' },
  { value: 'Georgia', label: 'Georgia' },
  { value: 'Helvetica', label: 'Helvetica' },
  { value: 'Verdana', label: 'Verdana' },
];

export const HANDWRITTEN_FONTS = [
  { value: "'Caveat', cursive", label: 'Caveat' },
  { value: "'Indie Flower', cursive", label: 'Indie Flower' },
  { value: "'Permanent Marker', cursive", label: 'Permanent Marker' },
  { value: "'Shadows Into Light', cursive", label: 'Shadows Into Light' },
  { value: "'Kalam', cursive", label: 'Kalam' },
  { value: "'Patrick Hand', cursive", label: 'Patrick Hand' },
];
```

## Testing Strategy

### Unit Tests

1. **Multiple Inpainting Tests**
   - Test sequential inpainting operations
   - Verify base image updates after each operation
   - Test inpainting history tracking

2. **Text Deletion Tests**
   - Test delete button functionality
   - Test keyboard shortcuts (Delete, Backspace)
   - Verify history tracking for deletions

3. **Undo/Redo Tests**
   - Test undo for text addition
   - Test undo for text deletion
   - Test undo for text modification
   - Test redo for all operations
   - Test history stack limits

4. **Page State Tests**
   - Test state saving when switching pages
   - Test state restoration when returning to page
   - Test independent history per page

### Integration Tests

1. **Complete Workflow Test**
   - Upload document
   - Perform multiple inpainting operations
   - Add and delete text elements
   - Test undo/redo throughout
   - Switch pages and verify state persistence
   - Export final document

2. **Error Recovery Test**
   - Test inpainting failure handling
   - Verify state preservation on error
   - Test retry functionality

## Performance Considerations

1. **History Management**: Limit to 20 entries per page to prevent memory issues
2. **Image Caching**: Cache inpainted images to avoid re-downloading
3. **State Serialization**: Use efficient serialization for page states
4. **Debouncing**: Maintain existing debouncing for brush strokes and transformations

## Conclusion

These changes address all critical bugs and implement the requested UI improvements. The design maintains backward compatibility while significantly enhancing usability and visual appeal.
