import { useCallback } from 'react';
import { ToolType, TextFormatting } from '../types/editor';
import { NORMAL_FONTS, HANDWRITTEN_FONTS } from '../utils/constants';
import './ZoomBar.css';

interface ZoomBarProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitScreen: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  currentTool?: ToolType;
  brushSize?: number;
  onBrushSizeChange?: (size: number) => void;
  onApplyErase?: () => void;
  isApplyingErase?: boolean;
  hasStrokes?: boolean;
  textFormatting?: TextFormatting;
  onTextFormattingChange?: (formatting: Partial<TextFormatting>) => void;
  selectedTextId?: string | null;
  onDeleteText?: () => void;
  onAutoMatch?: () => void;
  isScanned?: boolean;
}

const ZoomBar = ({
  zoom,
  onZoomIn,
  onZoomOut,
  onFitScreen,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  currentTool,
  brushSize = 20,
  onBrushSizeChange,
  onApplyErase,
  isApplyingErase = false,
  hasStrokes = false,
  textFormatting,
  onTextFormattingChange,
  selectedTextId,
  onDeleteText,
  onAutoMatch,
  isScanned = false,
}: ZoomBarProps) => {
  const zoomPercentage = Math.round(zoom * 100);

  const handleBrushSizeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    onBrushSizeChange?.(Number(e.target.value));
  }, [onBrushSizeChange]);

  const handleApplyEraseClick = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onApplyErase?.();
  }, [onApplyErase]);

  const handlePresetColorClick = useCallback((color: string, e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onTextFormattingChange?.({ color });
  }, [onTextFormattingChange]);

  const showEraseOptions = currentTool === 'erase';
  const showTextOptions = currentTool === 'text' && textFormatting && onTextFormattingChange;

  const presetInkColors = [
    { hex: '#2A2A2A', name: 'Black' },
    { hex: '#3017FE', name: 'Blue' },
    { hex: '#00008B', name: 'Navy' },
    { hex: '#CC0000', name: 'Red' },
    { hex: '#36454F', name: 'Gray' },
  ];

  return (
    <div className="zoom-bar" role="toolbar" aria-label="Zoom and tool controls">
      <div className="zoom-bar-scroll">
        {/* Zoom Controls */}
        <div className="zoom-bar-section">
          <button className="zoom-bar-button" onClick={onZoomOut} disabled={zoom <= 0.1}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <span className="zoom-bar-percentage">{zoomPercentage}%</span>
          <button className="zoom-bar-button" onClick={onZoomIn} disabled={zoom >= 3.0}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <button className="zoom-bar-fit-button" onClick={onFitScreen}>FIT SCREEN</button>
        </div>

        <div className="zoom-bar-divider" />

        {/* History Controls */}
        <div className="zoom-bar-section">
          <button className="zoom-bar-button" onClick={onUndo} disabled={!canUndo}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 7v6h6" /><path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13" />
            </svg>
          </button>
          <button className="zoom-bar-button" onClick={onRedo} disabled={!canRedo}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 7v6h-6" /><path d="M3 17a9 9 0 019-9 9 9 0 016 2.3l3 2.7" />
            </svg>
          </button>
        </div>

        {/* Erase Tool Options */}
        {showEraseOptions && (
          <>
            <div className="zoom-bar-divider" />
            <div className="zoom-bar-section zoom-bar-tool-section">
              <div className="zoom-bar-slider-group">
                <input
                  type="range" min="5" max="100" value={brushSize}
                  onChange={handleBrushSizeChange}
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchMove={(e) => e.stopPropagation()}
                  className="zoom-bar-slider"
                />
                <span className="zoom-bar-slider-value">{brushSize}px</span>
              </div>
              <button
                className={`zoom-bar-action-button ${hasStrokes ? 'ready' : ''}`}
                onClick={handleApplyEraseClick}
                onTouchEnd={(e) => { e.preventDefault(); handleApplyEraseClick(e); }}
                disabled={isApplyingErase || !hasStrokes}
              >
                {isApplyingErase ? <div className="zoom-bar-spinner" /> : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                )}
                <span>APPLY</span>
              </button>
            </div>
          </>
        )}

        {/* Text Tool Options */}
        {showTextOptions && (
          <>
            <div className="zoom-bar-divider" />
            <div className="zoom-bar-section zoom-bar-tool-section">
              {/* Auto-Match Button */}
              {isScanned && onAutoMatch && (
                <button className="zoom-bar-auto-match-btn" onClick={onAutoMatch}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                  <span>AUTO</span>
                </button>
              )}

              {/* Font Selector - Using native select for reliable mobile support */}
              <select
                className="zoom-bar-select zoom-bar-font-select"
                value={textFormatting.fontFamily}
                onChange={(e) => {
                  e.stopPropagation();
                  onTextFormattingChange?.({ fontFamily: e.target.value });
                }}
                style={{ fontFamily: textFormatting.fontFamily }}
              >
                <optgroup label="Normal">
                  {NORMAL_FONTS.map(font => (
                    <option key={font.value} value={font.value} style={{ fontFamily: font.value }}>
                      {font.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Handwritten">
                  {HANDWRITTEN_FONTS.map(font => (
                    <option key={font.value} value={font.value} style={{ fontFamily: font.value }}>
                      {font.label}
                    </option>
                  ))}
                </optgroup>
              </select>

              {/* Font Size */}
              <select
                className="zoom-bar-select"
                value={textFormatting.fontSize}
                onChange={(e) => onTextFormattingChange({ fontSize: Number(e.target.value) })}
              >
                {[8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48].map(size => (
                  <option key={size} value={size * 3}>{size}pt</option>
                ))}
              </select>

              {/* Format Buttons */}
              <div className="zoom-bar-format-buttons">
                <button
                  className={`zoom-bar-format-btn ${textFormatting.fontWeight === 'bold' ? 'active' : ''}`}
                  onClick={() => onTextFormattingChange({ fontWeight: textFormatting.fontWeight === 'bold' ? 'normal' : 'bold' })}
                >B</button>
                <button
                  className={`zoom-bar-format-btn ${textFormatting.fontStyle === 'italic' ? 'active' : ''}`}
                  onClick={() => onTextFormattingChange({ fontStyle: textFormatting.fontStyle === 'italic' ? 'normal' : 'italic' })}
                ><i>I</i></button>
              </div>

              {/* Preset Ink Colors */}
              <div className="zoom-bar-preset-colors">
                {presetInkColors.map(ink => (
                  <button
                    key={ink.hex}
                    className={`zoom-bar-preset-swatch ${textFormatting.color?.toUpperCase() === ink.hex.toUpperCase() ? 'active' : ''}`}
                    style={{ backgroundColor: ink.hex }}
                    onClick={(e) => handlePresetColorClick(ink.hex, e)}
                    onTouchEnd={(e) => handlePresetColorClick(ink.hex, e)}
                    title={ink.name}
                  />
                ))}
              </div>

              {/* Custom Color Picker - Using native input for reliable mobile support */}
              <div className="zoom-bar-color-container">
                <input
                  type="color"
                  value={textFormatting.color || '#000000'}
                  onChange={(e) => {
                    e.stopPropagation();
                    onTextFormattingChange?.({ color: e.target.value });
                  }}
                  className="zoom-bar-color-native"
                  title="Custom color"
                />
              </div>

              {/* Delete Text */}
              {selectedTextId && onDeleteText && (
                <button className="zoom-bar-delete-btn" onClick={onDeleteText}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ZoomBar;
