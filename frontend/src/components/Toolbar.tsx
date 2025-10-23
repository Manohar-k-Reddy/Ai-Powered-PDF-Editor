import { ToolType, TextFormatting } from '../types/editor';
import { CANVAS_CONSTRAINTS } from '../utils/constants';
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
}: ToolbarProps) => {
  const zoomPercentage = Math.round(zoom * 100);

  return (
    <div className="toolbar">
      {/* Tool Selection */}
      <div className="toolbar-section">
        <h3 className="toolbar-section-title">Tools</h3>
        <div className="tool-buttons">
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
        <div className="toolbar-section">
          <h3 className="toolbar-section-title">Text Formatting</h3>
          <div className="text-controls">
            <div className="text-control-row">
              <label htmlFor="font-family">Font:</label>
              <select
                id="font-family"
                value={textFormatting.fontFamily}
                onChange={(e) => onTextFormattingChange({ fontFamily: e.target.value })}
                className="font-selector"
              >
                <option value="'Caveat', cursive">Caveat</option>
                <option value="'Indie Flower', cursive">Indie Flower</option>
                <option value="'Permanent Marker', cursive">Permanent Marker</option>
                <option value="'Shadows Into Light', cursive">Shadows Into Light</option>
                <option value="'Kalam', cursive">Kalam</option>
                <option value="'Patrick Hand', cursive">Patrick Hand</option>
              </select>
            </div>
            <div className="text-control-row">
              <label htmlFor="font-size">Size:</label>
              <select
                id="font-size"
                value={textFormatting.fontSize}
                onChange={(e) => onTextFormattingChange({ fontSize: Number(e.target.value) })}
                className="font-size-selector"
              >
                {[8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72].map(size => (
                  <option key={size} value={size}>{size}pt</option>
                ))}
              </select>
            </div>
            <div className="text-control-row">
              <label htmlFor="text-color">Color:</label>
              <input
                id="text-color"
                type="color"
                value={textFormatting.color}
                onChange={(e) => onTextFormattingChange({ color: e.target.value })}
                className="color-picker"
              />
            </div>
          </div>
        </div>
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
  );
};

export default Toolbar;
