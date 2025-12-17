import React, { useState, useRef, DragEvent, ChangeEvent } from 'react';
import { FILE_CONSTRAINTS, ERROR_MESSAGES } from '../utils/constants';
import ProgressBar from './ProgressBar';
import LoadingOverlay from './LoadingOverlay';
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
        <div className="title-wrapper">
          <h1 className="upload-title">ScanScribe</h1>
          <span className="beta-tag">BETA</span>
        </div>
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

      {/* SEO Landing Page Content */}
      <article className="seo-content">
        <section className="seo-section seo-hero">
          <h1>Remove Text from Scanned PDF Online Free</h1>
          <p>
            Upload your scanned document and use AI-powered tools to erase unwanted content 
            while preserving the original paper texture and layout. The best free PDF editor 
            for scanned documents - no watermark, no sign-up required.
          </p>
        </section>

        <section className="seo-section">
          <h2>How to Delete Handwriting from Scanned Documents</h2>
          <p>
            Easily clean up scanned handwritten notes, remove grades from assignments, 
            or fix typos on bank statements without ruining the paper texture. 
            Our AI preserves the background lines, paper grain, and noise patterns 
            for a seamless, undetectable result.
          </p>
        </section>

        <section className="seo-section">
          <h2>Advanced AI Content Removal Technology</h2>
          <p>
            Unlike standard OCR tools that break formatting, ScanScribe uses advanced 
            generative AI technology to seamlessly erase content and intelligently restore 
            the background. Delete unwanted text, erase signatures, and clean up any 
            scanned document. It is the best free alternative to Adobe Acrobat for 
            editing scanned files.
          </p>
        </section>

        <section className="seo-section">
          <h2>Remove Watermarks from PDF and Images</h2>
          <p>
            ScanScribe can remove watermarks from PDFs and images using advanced generative AI. 
            Whether it's a distracting logo, copyright text, or draft watermark, our AI 
            intelligently erases it while reconstructing the original background. Get clean, 
            professional-looking documents without any trace of the removed watermark.
          </p>
        </section>

        <section className="seo-section">
          <h2>Add Realistic Handwriting That Looks Authentic</h2>
          <p>
            ScanScribe doesn't just remove content - it also adds realistic handwritten text 
            that is indistinguishable from real handwriting. Our AI automatically matches 
            the document's ink color, paper texture, and writing style. Add annotations, 
            fill in forms, or replace text with natural-looking handwriting that blends 
            perfectly with the original document.
          </p>
        </section>

        <section className="seo-section">
          <h2>Edit Scanned Images with No Watermark</h2>
          <p>
            ScanScribe is completely free with no hidden costs. Remove text from images, 
            erase signatures, delete watermarks, and cleanup documents with no watermark 
            added to your exports and no sign-up required. Export high-quality PDFs 
            instantly - your edited documents are ready to use immediately.
          </p>
        </section>

        <section className="seo-section">
          <h2>Why Choose ScanScribe?</h2>
          <ul className="seo-features-list">
            <li>✓ 100% Free - No subscription, no hidden fees</li>
            <li>✓ No Watermark - Clean exports every time</li>
            <li>✓ No Sign-up Required - Start editing instantly</li>
            <li>✓ AI-Powered - Advanced generative fill technology</li>
            <li>✓ Privacy First - Files processed securely, never stored</li>
            <li>✓ Works on Any Device - Desktop, tablet, and mobile</li>
          </ul>
        </section>
      </article>

      {/* Loading Overlay for Cold Start */}
      <LoadingOverlay isVisible={isUploading || isLoadingDemo} />

      {/* Feedback Footer */}
      <footer className="feedback-footer">
        <div className="feedback-content">
          <div className="feedback-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
            </svg>
          </div>
          <div className="feedback-text">
            <span className="feedback-label">Have feedback or found an issue?</span>
            <span className="feedback-cta">We'd love to hear from you!</span>
          </div>
          <a href="mailto:speed7dev@gmail.com?subject=ScanScribe Feedback" className="feedback-button">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
              <polyline points="22,6 12,13 2,6"/>
            </svg>
            Send Feedback
          </a>
        </div>
        <p className="feedback-email">speed7dev@gmail.com</p>
      </footer>
    </div>
  );
};

export default DocumentUpload;
