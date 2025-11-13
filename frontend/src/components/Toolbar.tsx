import { useState, useEffect } from 'react';
import { ToolType, TextFormatting } from '../types/editor';
import { CANVAS_CONSTRAINTS, NORMAL_FONTS, HANDWRITTEN_FONTS } from '../utils/constants';
import './Toolbar.css';

interface ToolbarProps {
  currentTool: ToolType;
  brushSize: number;
  textFormatting: TextFormatting;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  onToolChange: (tool: ToolType) => void;
  onBrushSizeChange: (size: number) => void;
  onTextFormattingChange: (formatting: Partial<TextFormatting>) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToScreen: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onApplyErase?: () => void;
  isApplyingErase?: boolean;
  onExport?: () => void;
  isExporting?: boolean;
  hasDocument?: boolean;
  selectedTextId?: string | null;
  onDeleteText?: () => void;
  selectedTextFormatting?: TextFormatting;
  onAutoMatch?: () => void;
  isScanned?: boolean;
}

const Toolbar = ({
  currentTool,
  brushSize,
  textFormatting,
  zoom,
  canUndo,
  canRedo,
  onToolChange,
  onBrushSizeChange,
  onTextFormattingChange,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
  onUndo,
  onRedo,
  onApplyErase,
  isApplyingErase = false,
  onExport,
  isExporting = false,
  hasDocument = false,
  selectedTextId = null,
  onDeleteText,
  selectedTextFormatting,
  onAutoMatch,
  isScanned = false,
}: ToolbarProps) => {
  const zoomPercentage = Math.round(zoom * 100);

  // Color swatches and recent colors state
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [showColorPicker, setShowColorPicker] = useState(false);
  
  // Mobile toolbar collapse state
  const [isToolbarOpen, setIsToolbarOpen] = useState(false);
  
  const colorSwatches = ['#FF0000', '#0000FF', '#4FD1C5', '#6C757D', '#000000'];

  // Add color to recent colors when it changes
  useEffect(() => {
    if (textFormatting.color && !colorSwatches.includes(textFormatting.color)) {
      setRecentColors(prev => {
        const filtered = prev.filter(c => c !== textFormatting.color);
        const updated = [textFormatting.color, ...filtered].slice(0, 5);
        return updated;
      });
    }
  }, [textFormatting.color]);

  const handleColorSwatchClick = (color: string) => {
    onTextFormattingChange({ color });
  };

  const toggleToolbar = () => {
    setIsToolbarOpen(!isToolbarOpen);
  };

  // Use selected text formatting if available, otherwise use default formatting
  const currentFormatting = selectedTextFormatting || textFormatting;

  return (
    <>
      {/* Mobile toolbar toggle button */}
      <button 
        className={`toolbar-toggle ${isToolbarOpen ? 'open' : ''}`}
        onClick={toggleToolbar}
        aria-label={isToolbarOpen ? 'Close toolbar' : 'Open toolbar'}
        aria-expanded={isToolbarOpen}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          {isToolbarOpen ? (
            <path d="M19 12H5M12 19l-7-7 7-7" />
          ) : (
            <path d="M12 5v14M5 12l7 7 7-7" />
          )}
        </svg>
      </button>

      <div className={`toolbar ${isToolbarOpen ? 'open' : ''}`}>
      {/* Tool Selection */}
      <div className="toolbar-section">
        <h3 className="toolbar-section-title">Tools</h3>
        <div className="tool-buttons">
          <button
            className={`tool-button ${currentTool === 'hand' ? 'active' : ''}`}
            onClick={() => onToolChange('hand')}
            title="Hand Tool - Pan and Navigate"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0" />
              <path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2" />
              <path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8" />
              <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
            </svg>
            <span>Hand</span>
          </button>
          <button
            className={`tool-button ${currentTool === 'erase' ? 'active' : ''}`}
            onClick={() => onToolChange('erase')}
            title="Erase Tool"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 20H7L3 16L12 7L17 12M11 13L17 19" />
            </svg>
            <span>Erase</span>
          </button>
          <button
            className={`tool-button ${currentTool === 'text' ? 'active' : ''}`}
            onClick={() => onToolChange('text')}
            title="Add Text"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="4 7 4 4 20 4 20 7" />
              <line x1="9" y1="20" x2="15" y2="20" />
              <line x1="12" y1="4" x2="12" y2="20" />
            </svg>
            <span>Add Text</span>
          </button>
        </div>
      </div>

      {/* Erase Tool Controls */}
      {currentTool === 'erase' && (
        <div className="toolbar-section">
          <h3 className="toolbar-section-title">Brush Size</h3>
          <div className="brush-controls">
            <input
              type="range"
              min={CANVAS_CONSTRAINTS.MIN_BRUSH_SIZE}
              max={CANVAS_CONSTRAINTS.MAX_BRUSH_SIZE}
              value={brushSize}
              onChange={(e) => onBrushSizeChange(Number(e.target.value))}
              className="brush-slider"
            />
            <span className="brush-size-value">{brushSize}px</span>
          </div>
          {onApplyErase && (
            <button
              className="apply-erase-button"
              onClick={onApplyErase}
              disabled={isApplyingErase}
              title="Apply AI Inpainting"
            >
              {isApplyingErase ? (
                <>
                  <div className="spinner-small"></div>
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                  <span>Apply Erase</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Text Tool Controls */}
      {currentTool === 'text' && (
        <>
        <div className="toolbar-section">
          <h3 className="toolbar-section-title">Text Formatting</h3>
          <div className="text-controls">
            {/* Formatting Buttons Row */}
            <div className="formatting-buttons">
              <button
                className={`format-btn ${currentFormatting.fontWeight === 'bold' ? 'active' : ''}`}
                onClick={() => onTextFormattingChange({ 
                  fontWeight: currentFormatting.fontWeight === 'bold' ? 'normal' : 'bold' 
                })}
                title="Bold"
              >
                B
              </button>
              <button
                className={`format-btn ${currentFormatting.fontStyle === 'italic' ? 'active' : ''}`}
                onClick={() => onTextFormattingChange({ 
                  fontStyle: currentFormatting.fontStyle === 'italic' ? 'normal' : 'italic' 
                })}
                title="Italic"
              >
                <span style={{ fontStyle: 'italic' }}>I</span>
              </button>
              <button
                className={`format-btn ${currentFormatting.textDecoration === 'underline' ? 'active' : ''}`}
                onClick={() => onTextFormattingChange({ 
                  textDecoration: currentFormatting.textDecoration === 'underline' ? 'none' : 'underline' 
                })}
                title="Underline"
              >
                <span style={{ textDecoration: 'underline' }}>U</span>
              </button>
            </div>

            {/* Text Alignment Buttons */}
            <div className="formatting-buttons">
              <button
                className={`format-btn ${currentFormatting.align === 'left' || !currentFormatting.align ? 'active' : ''}`}
                onClick={() => onTextFormattingChange({ align: 'left' })}
                title="Align Left"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="17" y1="10" x2="3" y2="10" />
                  <line x1="21" y1="6" x2="3" y2="6" />
                  <line x1="21" y1="14" x2="3" y2="14" />
                  <line x1="17" y1="18" x2="3" y2="18" />
                </svg>
              </button>
              <button
                className={`format-btn ${currentFormatting.align === 'center' ? 'active' : ''}`}
                onClick={() => onTextFormattingChange({ align: 'center' })}
                title="Align Center"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="10" x2="6" y2="10" />
                  <line x1="21" y1="6" x2="3" y2="6" />
                  <line x1="21" y1="14" x2="3" y2="14" />
                  <line x1="18" y1="18" x2="6" y2="18" />
                </svg>
              </button>
              <button
                className={`format-btn ${currentFormatting.align === 'right' ? 'active' : ''}`}
                onClick={() => onTextFormattingChange({ align: 'right' })}
                title="Align Right"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="21" y1="10" x2="7" y2="10" />
                  <line x1="21" y1="6" x2="3" y2="6" />
                  <line x1="21" y1="14" x2="3" y2="14" />
                  <line x1="21" y1="18" x2="7" y2="18" />
                </svg>
              </button>
            </div>

            <div className="text-control-row">
              <label htmlFor="font-family">Font:</label>
              <select
                id="font-family"
                value={currentFormatting.fontFamily}
                onChange={(e) => onTextFormattingChange({ fontFamily: e.target.value })}
                className="font-selector"
              >
                <optgroup label="Normal Fonts">
                  {NORMAL_FONTS.map(font => (
                    <option key={font.value} value={font.value}>{font.label}</option>
                  ))}
                </optgroup>
                <optgroup label="Handwritten Fonts">
                  {HANDWRITTEN_FONTS.map(font => (
                    <option key={font.value} value={font.value}>{font.label}</option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div className="text-control-row">
              <label htmlFor="font-size">Size:</label>
              <select
                id="font-size"
                value={currentFormatting.fontSize}
                onChange={(e) => onTextFormattingChange({ fontSize: Number(e.target.value) })}
                className="font-size-selector"
              >
                {[8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72].map(size => (
                  <option key={size} value={size * 3}>{size}pt</option>
                ))}
              </select>
            </div>
            <div className="text-control-row">
              <label>Color:</label>
              <div className="color-swatches-container">
                <div className="color-swatches">
                  {colorSwatches.map(color => (
                    <button
                      key={color}
                      className={`color-swatch ${currentFormatting.color === color ? 'active' : ''}`}
                      style={{ backgroundColor: color }}
                      onClick={() => handleColorSwatchClick(color)}
                      title={color}
                    />
                  ))}
                  <button
                    className="color-swatch-add"
                    onClick={() => setShowColorPicker(!showColorPicker)}
                    title="Custom Color"
                  >
                    +
                  </button>
                </div>
                {showColorPicker && (
                  <input
                    type="color"
                    value={currentFormatting.color}
                    onChange={(e) => onTextFormattingChange({ color: e.target.value })}
                    className="color-picker-input"
                  />
                )}
                {recentColors.length > 0 && (
                  <div className="recent-colors">
                    <span className="recent-colors-label">Recent</span>
                    <div className="color-swatches">
                      {recentColors.map((color, index) => (
                        <button
                          key={`${color}-${index}`}
                          className={`color-swatch ${currentFormatting.color === color ? 'active' : ''}`}
                          style={{ backgroundColor: color }}
                          onClick={() => handleColorSwatchClick(color)}
                          title={color}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Delete Text Button */}
            {selectedTextId && onDeleteText && (
              <button
                className="delete-text-button"
                onClick={onDeleteText}
                title="Delete Text"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
                <span>Delete Text</span>
              </button>
            )}
          </div>
        </div>

        {/* Text Appearance Section (for scanned documents only) */}
        {isScanned && (
        <div className="toolbar-section">
          <h3 className="toolbar-section-title">Text Appearance</h3>
          <div className="text-appearance-controls">
            {/* Mode Toggle */}
            <div className="text-control-row">
              <label>Mode:</label>
              <div className="mode-toggle">
                <button
                  className={`mode-btn ${currentFormatting.realisticMode ? 'active' : ''}`}
                  onClick={() => onTextFormattingChange({ realisticMode: true })}
                  title="Auto-Match Document"
                >
                  Auto
                </button>
                <button
                  className={`mode-btn ${!currentFormatting.realisticMode ? 'active' : ''}`}
                  onClick={() => onTextFormattingChange({ realisticMode: false })}
                  title="Manual Settings"
                >
                  Manual
                </button>
              </div>
            </div>

            {/* Auto Mode: Auto-Match Button */}
            {currentFormatting.realisticMode && isScanned && onAutoMatch && (
              <button
                className="auto-match-button"
                onClick={onAutoMatch}
                title="Analyze document and apply optimal settings"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
                <span>Auto-Match Document</span>
              </button>
            )}

            {/* Manual Mode: Sliders */}
            {!currentFormatting.realisticMode && (
              <>
                <div className="text-control-row">
                  <label htmlFor="text-opacity">Opacity:</label>
                  <input
                    id="text-opacity"
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round((currentFormatting.opacity || 0.9) * 100)}
                    onChange={(e) => onTextFormattingChange({ opacity: Number(e.target.value) / 100 })}
                    className="slider"
                  />
                  <span className="slider-value">{Math.round((currentFormatting.opacity || 0.9) * 100)}%</span>
                </div>

                <div className="text-control-row">
                  <label htmlFor="text-blur">Blur:</label>
                  <input
                    id="text-blur"
                    type="range"
                    min="0"
                    max="200"
                    step="1"
                    value={Math.round((currentFormatting.blurRadius || 0.35) * 100)}
                    onChange={(e) => onTextFormattingChange({ blurRadius: Number(e.target.value) / 100 })}
                    className="slider"
                  />
                  <span className="slider-value">{(currentFormatting.blurRadius || 0.35).toFixed(2)}px</span>
                </div>
              </>
            )}

            {/* Display detected settings (read-only info) */}
            {currentFormatting.realisticMode && (
              <div className="detected-settings">
                <small className="settings-label">Detected Settings:</small>
                <div className="settings-info">
                  <span>Color: {currentFormatting.color || '#333333'}</span>
                  <span>Opacity: {Math.round((currentFormatting.opacity || 0.9) * 100)}%</span>
                  <span>Blur: {(currentFormatting.blurRadius || 0.35).toFixed(2)}px</span>
                </div>
              </div>
            )}
          </div>
        </div>
        )}
        </>
      )}

      {/* Zoom Controls */}
      <div className="toolbar-section">
        <h3 className="toolbar-section-title">View</h3>
        <div className="zoom-controls">
          <button
            onClick={onZoomOut}
            disabled={zoom <= CANVAS_CONSTRAINTS.MIN_ZOOM}
            className="zoom-button"
            title="Zoom Out"
          >
            −
          </button>
          <span className="zoom-display">{zoomPercentage}%</span>
          <button
            onClick={onZoomIn}
            disabled={zoom >= CANVAS_CONSTRAINTS.MAX_ZOOM}
            className="zoom-button"
            title="Zoom In"
          >
            +
          </button>
          <button
            onClick={onFitToScreen}
            className="fit-button"
            title="Fit to Screen"
          >
            Fit
          </button>
        </div>
      </div>

      {/* History Controls */}
      <div className="toolbar-section">
        <h3 className="toolbar-section-title">History</h3>
        <div className="history-controls">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="history-button"
            title="Undo"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 7v6h6" />
              <path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13" />
            </svg>
            Undo
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="history-button"
            title="Redo"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 7v6h-6" />
              <path d="M3 17a9 9 0 019-9 9 9 0 016 2.3l3 2.7" />
            </svg>
            Redo
          </button>
        </div>
      </div>

      {/* Export Actions */}
      {onExport && (
        <div className="toolbar-section">
          <h3 className="toolbar-section-title">Export</h3>
          <button
            className="export-button"
            onClick={onExport}
            disabled={isExporting || !hasDocument}
            title="Export PDF"
          >
            {isExporting ? (
              <>
                <div className="spinner-small"></div>
                <span>Exporting...</span>
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Export PDF</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
    </>
  );
};

export default Toolbar;
