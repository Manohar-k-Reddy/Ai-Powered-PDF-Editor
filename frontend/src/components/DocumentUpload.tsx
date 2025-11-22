import React, { useState, useRef, DragEvent, ChangeEvent } from 'react';
import { FILE_CONSTRAINTS, ERROR_MESSAGES } from '../utils/constants';
import ProgressBar from './ProgressBar';
import './DocumentUpload.css';

interface DocumentUploadProps {
  onUploadComplete: (sessionId: string, documentId: string, pages: any[]) => void;
  onError: (error: string) => void;
}

const DocumentUpload: React.FC<DocumentUploadProps> = ({ onUploadComplete, onError }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);

  const validateFile = (file: File): string | null => {
    // Validate file type first
    const fileExtension = ('.' + file.name.split('.').pop()?.toLowerCase()) as typeof FILE_CONSTRAINTS.SUPPORTED_EXTENSIONS[number];
    if (!FILE_CONSTRAINTS.SUPPORTED_EXTENSIONS.includes(fileExtension)) {
      return ERROR_MESSAGES.UNSUPPORTED_FORMAT;
    }

    // Validate file size based on type
    const isPDF = fileExtension === '.pdf';
    const maxSize = isPDF ? FILE_CONSTRAINTS.MAX_PDF_SIZE : FILE_CONSTRAINTS.MAX_IMAGE_SIZE;
    
    if (file.size > maxSize) {
      return ERROR_MESSAGES.FILE_TOO_LARGE;
    }

    return null;
  };

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileSelection(files[0]);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileSelection(files[0]);
    }
  };

  const handleFileSelection = async (file: File) => {
    setValidationError(null);

    // Validate file
    const error = validateFile(file);
    if (error) {
      setValidationError(error);
      onError(error);
      return;
    }

    // Upload file
    await uploadFile(file);
  };

  const uploadFile = async (file: File) => {
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', file);

      // In development, use proxy (empty string = relative URL)
      // In production, use Azure backend directly
      const apiUrl = import.meta.env.PROD && import.meta.env.VITE_API_URL 
        ? import.meta.env.VITE_API_URL 
        : '';
      
      const xhr = new XMLHttpRequest();

      // Track upload progress
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          const progress = Math.round((e.loaded / e.total) * 100);
          setUploadProgress(progress);
        }
      });

      // Handle completion
      xhr.addEventListener('load', () => {
        if (xhr.status === 200) {
          const response = JSON.parse(xhr.responseText);
          setIsUploading(false);
          setUploadProgress(100);
          onUploadComplete(response.session_id, response.document_id, response.pages);
        } else {
          const errorResponse = JSON.parse(xhr.responseText);
          const errorMessage = errorResponse.message || ERROR_MESSAGES.NETWORK_ERROR;
          setIsUploading(false);
          setValidationError(errorMessage);
          onError(errorMessage);
        }
      });

      // Handle errors
      xhr.addEventListener('error', () => {
        setIsUploading(false);
        setValidationError(ERROR_MESSAGES.NETWORK_ERROR);
        onError(ERROR_MESSAGES.NETWORK_ERROR);
      });

      // Send directly to backend, bypassing Vercel proxy
      xhr.open('POST', `${apiUrl}/api/upload`);
      xhr.send(formData);
    } catch (error) {
      setIsUploading(false);
      const errorMessage = error instanceof Error ? error.message : ERROR_MESSAGES.NETWORK_ERROR;
      setValidationError(errorMessage);
      onError(errorMessage);
    }
  };

  const handleBrowseClick = () => {
    fileInputRef.current?.click();
  };

  const handleDemoLoad = async () => {
    setIsLoadingDemo(true);
    setValidationError(null);

    try {
      // Fetch the demo PDF file
      const response = await fetch('/23BTRE123 MHR ASSIGN.pdf');
      if (!response.ok) {
        throw new Error('Failed to load demo file');
      }

      const blob = await response.blob();
      const file = new File([blob], '23BTRE123 MHR ASSIGN.pdf', { type: 'application/pdf' });

      // Upload the demo file
      await uploadFile(file);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to load demo file';
      setValidationError(errorMessage);
      onError(errorMessage);
    } finally {
      setIsLoadingDemo(false);
    }
  };

  return (
    <div className="document-upload-container">
      <div className="upload-header">
        <h1 className="upload-title">ScanScribe</h1>
        <p className="upload-subtitle">AI-Powered Document Editor</p>
        <div className="upload-features">
          <div className="feature-item">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2L2 7l10 5 10-5-10-5z"/>
              <path d="M2 17l10 5 10-5"/>
              <path d="M2 12l10 5 10-5"/>
            </svg>
            <span>Generative Fill - Remove unwanted content with AI</span>
          </div>
          <div className="feature-item">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            <span>Add handwritten-style text annotations</span>
          </div>
          <div className="feature-item">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
            </svg>
            <span>Export edited PDFs with all changes applied</span>
          </div>
        </div>
      </div>
      
      <div
        className={`upload-dropzone ${isDragging ? 'dragging' : ''} ${isUploading || isLoadingDemo ? 'uploading' : ''}`}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {!isUploading && !isLoadingDemo ? (
          <>
            <div className="upload-icon">
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </div>
            <h3>Upload Your Document</h3>
            <p className="upload-instructions">
              Drag and drop your file here, or{' '}
              <button className="browse-button" onClick={handleBrowseClick}>
                browse
              </button>
            </p>
            <p className="upload-formats">Supported formats: PDF (max 100MB), JPG, PNG (max 10MB)</p>
            <div className="demo-button-container">
              <button className="demo-button" onClick={handleDemoLoad}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                Load Demo PDF
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={handleFileInputChange}
              style={{ display: 'none' }}
            />
          </>
        ) : (
          <div className="upload-progress">
            <div className="progress-spinner"></div>
            <h3>{isLoadingDemo ? 'Loading Demo...' : 'Uploading...'}</h3>
            <ProgressBar 
              progress={uploadProgress} 
              message={isLoadingDemo ? 'Loading demo document...' : 'Uploading your document...'}
              showPercentage={true}
            />
          </div>
        )}
      </div>

      {validationError && (
        <div className="validation-error">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{validationError}</span>
        </div>
      )}
    </div>
  );
};

export default DocumentUpload;
