import React from 'react';
import './ExportOptionsModal.css';

interface ExportOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportNormal: () => void;
  onExportCompressed: () => void;
  isExporting: boolean;
}

const ExportOptionsModal: React.FC<ExportOptionsModalProps> = ({
  isOpen,
  onClose,
  onExportNormal,
  onExportCompressed,
  isExporting
}) => {
  if (!isOpen) return null;

  return (
    <div className="export-modal-overlay" onClick={onClose}>
      <div className="export-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="export-modal-header">
          <h2>Export Options</h2>
          <button
            className="export-modal-close"
            onClick={onClose}
            aria-label="Close modal"
            disabled={isExporting}
          >
            ×
          </button>
        </div>
        
        <p className="export-modal-description">
          Choose how you want to export your PDF:
        </p>
        
        <div className="export-options">
          <button
            className="export-option-btn normal"
            onClick={onExportNormal}
            disabled={isExporting}
          >
            <div className="export-option-icon">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <line x1="9" y1="15" x2="15" y2="15" />
              </svg>
            </div>
            <div className="export-option-content">
              <h3>Download Normal</h3>
              <p>Original quality, larger file size</p>
            </div>
          </button>

          <button
            className="export-option-btn compressed"
            onClick={onExportCompressed}
            disabled={isExporting}
          >
            <div className="export-option-icon">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <path d="M12 18v-6" />
                <path d="M9 15l3 3 3-3" />
              </svg>
            </div>
            <div className="export-option-content">
              <h3>Download Compressed</h3>
              <p>Reduced file size (~40-60% smaller), good quality</p>
            </div>
          </button>
        </div>

        {isExporting && (
          <div className="export-modal-loading">
            <div className="export-spinner"></div>
            <p>Exporting PDF...</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ExportOptionsModal;
