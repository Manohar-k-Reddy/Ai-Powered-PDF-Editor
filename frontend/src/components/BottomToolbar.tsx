import { useRef, useEffect, useCallback } from 'react';
import { ToolType } from '../types/editor';
import './BottomToolbar.css';

interface BottomToolbarProps {
  currentTool: ToolType;
  onToolChange: (tool: ToolType) => void;
  // Export props
  onExport?: () => void;
  isExporting?: boolean;
  hasDocument?: boolean;
}

/**
 * BottomToolbar Component - Mobile-optimized tool selection
 * Design: Liquid glass pill with brown active state
 * Layout: Horizontally scrollable toolbar with tool buttons only
 * Tool options (erase slider, apply) are shown in ZoomBar above
 */
const BottomToolbar = ({
  currentTool,
  onToolChange,
  onExport,
  isExporting = false,
  hasDocument = false,
}: BottomToolbarProps) => {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Prevent touch events from propagating to parent gesture handlers
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    e.stopPropagation();
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    e.stopPropagation();
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    e.stopPropagation();
  }, []);

  // Handle tool button click with event isolation
  const handleToolClick = useCallback((tool: ToolType, e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onToolChange(tool);
  }, [onToolChange]);

  // Handle export click
  const handleExportClick = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (onExport && !isExporting && hasDocument) {
      onExport();
    }
  }, [onExport, isExporting, hasDocument]);

  // Scroll active tool into view when it changes
  useEffect(() => {
    if (scrollContainerRef.current) {
      const activeButton = scrollContainerRef.current.querySelector('.bottom-toolbar-button.active');
      if (activeButton) {
        activeButton.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }, [currentTool]);

  return (
    <div 
      className="bottom-toolbar" 
      role="toolbar" 
      aria-label="Tool selection"
      ref={toolbarRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div className="bottom-toolbar-scroll" ref={scrollContainerRef}>
        {/* VIEW Tool (Hand) */}
        <button
          className={`bottom-toolbar-button ${currentTool === 'hand' ? 'active' : ''}`}
          onClick={(e) => handleToolClick('hand', e)}
          onTouchEnd={(e) => { e.preventDefault(); handleToolClick('hand', e); }}
          aria-label="View tool - Pan and navigate"
          aria-pressed={currentTool === 'hand'}
          title="View tool"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v0M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" 
                  strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="bottom-toolbar-label">VIEW</span>
        </button>

        {/* Divider */}
        <div className="bottom-toolbar-divider" aria-hidden="true" />

        {/* Eraser Tool */}
        <button
          className={`bottom-toolbar-button ${currentTool === 'erase' ? 'active' : ''}`}
          onClick={(e) => handleToolClick('erase', e)}
          onTouchEnd={(e) => { e.preventDefault(); handleToolClick('erase', e); }}
          aria-label="Eraser tool - AI content removal"
          aria-pressed={currentTool === 'erase'}
          title="Eraser tool"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 20H7L3 16L12 7L17 12M11 13L17 19" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="bottom-toolbar-label">ERASE</span>
        </button>

        {/* Divider */}
        <div className="bottom-toolbar-divider" aria-hidden="true" />

        {/* Text Tool */}
        <button
          className={`bottom-toolbar-button ${currentTool === 'text' ? 'active' : ''}`}
          onClick={(e) => handleToolClick('text', e)}
          onTouchEnd={(e) => { e.preventDefault(); handleToolClick('text', e); }}
          aria-label="Text tool - Add text annotations"
          aria-pressed={currentTool === 'text'}
          title="Text tool"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="4 7 4 4 20 4 20 7" strokeLinecap="round" strokeLinejoin="round"/>
            <line x1="9" y1="20" x2="15" y2="20" strokeLinecap="round"/>
            <line x1="12" y1="4" x2="12" y2="20" strokeLinecap="round"/>
          </svg>
          <span className="bottom-toolbar-label">TEXT</span>
        </button>

        {/* Divider */}
        <div className="bottom-toolbar-divider" aria-hidden="true" />

        {/* Export Button */}
        {onExport && (
          <button
            className={`bottom-toolbar-button bottom-toolbar-action ${hasDocument ? 'ready' : ''}`}
            onClick={handleExportClick}
            onTouchEnd={(e) => { e.preventDefault(); handleExportClick(e); }}
            disabled={isExporting || !hasDocument}
            aria-label="Export PDF"
            title="Export PDF"
          >
            {isExporting ? (
              <div className="bottom-toolbar-spinner" />
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" strokeLinejoin="round"/>
                <polyline points="7 10 12 15 17 10" strokeLinecap="round" strokeLinejoin="round"/>
                <line x1="12" y1="15" x2="12" y2="3" strokeLinecap="round"/>
              </svg>
            )}
            <span className="bottom-toolbar-label">EXPORT</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default BottomToolbar;
