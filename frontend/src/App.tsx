import { useState, useRef, useCallback, useEffect, lazy, Suspense } from 'react';
import SEO from './components/SEO';
import PageThumbnails from './components/PageThumbnails';
import ThumbnailStrip from './components/ThumbnailStrip';
import ZoomBar from './components/ZoomBar';
import BottomToolbar from './components/BottomToolbar';
import Toast from './components/Toast';
import LoadingSpinner from './components/LoadingSpinner';
import BrowserCompatibilityWarning from './components/BrowserCompatibilityWarning';
import SwipeHint from './components/SwipeHint';
import PageIndicator from './components/PageIndicator';

import { Document as DocumentType, Page, ExportRequest, ExportPageData } from './types';
import { PageState } from './types/editor';
import { ToolType } from './types/editor';
import { PERFORMANCE_CONSTRAINTS } from './utils/constants';
import { useSwipeGesture } from './hooks/useSwipeGesture';
import { wakeupService } from './services/wakeupService';
import { keepAliveService } from './services/keepAliveService';
import { pageCacheService } from './services/pageCacheService';
import api from './utils/api';
import { getAbsoluteApiUrl, logEnvironmentInfo } from './utils/urlHelper';
import './App.css';

// Log environment info on app load (only in non-production)
logEnvironmentInfo();

// Lazy load heavy components for better initial load performance
const CanvasEditor = lazy(() => import(/* webpackChunkName: "canvas-editor", webpackPrefetch: true */ './components/CanvasEditor'));
const DocumentUpload = lazy(() => import(/* webpackChunkName: "document-upload", webpackPrefetch: true */ './components/DocumentUpload'));
const ExportOptionsModal = lazy(() => import(/* webpackChunkName: "export-modal", webpackPrefetch: true */ './components/ExportOptionsModal'));

function App() {
  const [document, setDocument] = useState<DocumentType | null>(null);
  const [currentPageNumber, setCurrentPageNumber] = useState<number>(1);
  const [currentPageImage, setCurrentPageImage] = useState<string | null>(null);
  const [isLoadingPage, setIsLoadingPage] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [showToast, setShowToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  
  // Mobile layout state - Requirement 3.9 (includes tablets up to 1366px for iPad Pro)
  const [isMobile, setIsMobile] = useState<boolean>(window.innerWidth < 1367);
  
  // Mobile tool and zoom state - shared with CanvasEditor
  const [currentTool, setCurrentTool] = useState<ToolType>('hand');
  const [zoom, setZoom] = useState<number>(1);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);
  
  // Mobile erase tool state
  const [brushSize, setBrushSize] = useState<number>(20);
  const [hasStrokes, setHasStrokes] = useState<boolean>(false);
  const [isApplyingErase, setIsApplyingErase] = useState<boolean>(false);
  
  // Refs to communicate with CanvasEditor
  const zoomHandlersRef = useRef<{
    onZoomIn: () => void;
    onZoomOut: () => void;
    onFitScreen: () => void;
  } | null>(null);
  
  const historyHandlersRef = useRef<{
    onUndo: () => void;
    onRedo: () => void;
  } | null>(null);
  
  const eraseHandlersRef = useRef<{
    onApplyErase: () => void;
  } | null>(null);
  
  const textHandlersRef = useRef<{
    getTextFormatting: () => any;
    setTextFormatting: (formatting: any) => void;
    getSelectedTextId: () => string | null;
    deleteSelectedText: () => void;
    autoMatch: () => void;
  } | null>(null);
  
  // Mobile text tool state (synced from CanvasEditor)
  const [textFormatting, setTextFormatting] = useState<any>({
    fontFamily: "'Caveat', cursive",
    fontSize: 72,
    color: '#2A2A2A',
    fontWeight: 'normal',
    fontStyle: 'normal',
  });
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  
  // Page state management for persistence across page switches
  const [pageStates, setPageStates] = useState<Map<number, PageState>>(new Map());

  // Save page state for persistence
  const savePageState = useCallback((pageNumber: number, state: PageState) => {
    setPageStates(prev => {
      const newMap = new Map(prev);
      newMap.set(pageNumber, state);
      return newMap;
    });
  }, []);

  // Load page state from persistence
  const loadPageState = useCallback((pageNumber: number): PageState | null => {
    return pageStates.get(pageNumber) || null;
  }, [pageStates]);

  const handleUploadComplete = (sessionId: string, documentId: string, pages: any[]) => {
    // Clear cache for previous document (Requirement 1.5)
    if (document) {
      pageCacheService.clearDocument(document.id);
    }
    
    // Convert PageInfo to Page objects (handle both snake_case and camelCase)
    const documentPages: Page[] = pages.map((pageInfo) => ({
      pageNumber: pageInfo.page_number || pageInfo.pageNumber,
      imageUrl: pageInfo.image_url || pageInfo.imageUrl,
      thumbnailUrl: pageInfo.thumbnail_url || pageInfo.thumbnailUrl,
      width: pageInfo.width,
      height: pageInfo.height,
      textElements: [],
      isModified: false,
      // TEMPORARY: Set all pages as scanned for testing realistic text rendering
      isScanned: pageInfo.is_scanned || pageInfo.isScanned || true,
    }));

    // Create Document object
    const newDocument: DocumentType = {
      id: documentId,
      sessionId: sessionId,
      filename: 'document.pdf', // Will be enhanced later with actual filename
      pageCount: pages.length,
      pages: documentPages,
      uploadedAt: new Date(),
    };

    setDocument(newDocument);
    
    // Load the first page
    setCurrentPageNumber(1);
    loadPage(newDocument.id, 1, documentPages[0].imageUrl);
    
    // Start keep-alive service to prevent backend scale-down during editing
    keepAliveService.start();
    
    // Display confirmation message within 2 seconds (requirement 1.5)
    setShowToast({
      message: `Document uploaded successfully! ${pages.length} page(s) ready for editing.`,
      type: 'success'
    });
    
    // Auto-dismiss confirmation after 2 seconds
    setTimeout(() => {
      setShowToast(null);
    }, PERFORMANCE_CONSTRAINTS.CONFIRMATION_DISPLAY_TIME);
  };

  const loadPage = async (documentId: string, pageNumber: number, imageUrl: string) => {
    setIsLoadingPage(true);
    
    const startTime = Date.now();
    
    try {
      // Check cache first (Requirement 1.2: Load from cache within 100ms)
      const cachedImage = pageCacheService.get(documentId, pageNumber);
      
      if (cachedImage) {
        // Cache hit - load immediately
        const loadTime = Date.now() - startTime;
        
        // Ensure we meet the 1 second requirement (2.3)
        if (loadTime < PERFORMANCE_CONSTRAINTS.PAGE_LOAD_TIME) {
          setTimeout(() => {
            setCurrentPageImage(imageUrl);
            setIsLoadingPage(false);
          }, PERFORMANCE_CONSTRAINTS.PAGE_LOAD_TIME - loadTime);
        } else {
          setCurrentPageImage(imageUrl);
          setIsLoadingPage(false);
        }
        return;
      }
      
      // Cache miss - load from server and store in cache
      const img = new Image();
      img.src = getAbsoluteApiUrl(imageUrl);
      
      await new Promise<void>((resolve, reject) => {
        img.onload = () => {
          // Store in cache (Requirement 1.1)
          pageCacheService.set(documentId, pageNumber, img, false);
          
          const loadTime = Date.now() - startTime;
          
          // Ensure we meet the 1 second requirement (2.3)
          if (loadTime < PERFORMANCE_CONSTRAINTS.PAGE_LOAD_TIME) {
            setTimeout(() => {
              setCurrentPageImage(imageUrl);
              setIsLoadingPage(false);
              resolve();
            }, PERFORMANCE_CONSTRAINTS.PAGE_LOAD_TIME - loadTime);
          } else {
            setCurrentPageImage(imageUrl);
            setIsLoadingPage(false);
            resolve();
          }
        };
        
        img.onerror = () => {
          setIsLoadingPage(false);
          setShowToast({
            message: 'Failed to load page image. Please try again.',
            type: 'error'
          });
          reject(new Error('Failed to load page image'));
        };
      });
    } catch (error) {
      console.error('Error loading page:', error);
      setIsLoadingPage(false);
    }
  };

  const handlePageSelect = (pageNumber: number) => {
    if (!document) return;
    
    const page = document.pages.find(p => p.pageNumber === pageNumber);
    if (!page) return;
    
    setCurrentPageNumber(pageNumber);
    loadPage(document.id, pageNumber, page.imageUrl);
  };

  const handleUploadError = (error: string) => {
    setShowToast({
      message: error,
      type: 'error'
    });
    
    // Auto-dismiss error after 5 seconds
    setTimeout(() => {
      setShowToast(null);
    }, 5000);
  };

  const dismissToast = () => {
    setShowToast(null);
  };

  // Store reference to the current page's flattening function
  const currentPageFlattenRef = useRef<(() => Promise<string>) | null>(null);
  const editorContentRef = useRef<HTMLDivElement>(null);

  // Mobile zoom handlers - Requirements 3.4, 3.5
  const handleZoomIn = useCallback(() => {
    if (zoomHandlersRef.current) {
      zoomHandlersRef.current.onZoomIn();
    }
  }, []);

  const handleZoomOut = useCallback(() => {
    if (zoomHandlersRef.current) {
      zoomHandlersRef.current.onZoomOut();
    }
  }, []);

  const handleFitScreen = useCallback(() => {
    if (zoomHandlersRef.current) {
      zoomHandlersRef.current.onFitScreen();
    }
  }, []);

  // Mobile history handlers - Requirements 3.5
  const handleUndo = useCallback(() => {
    if (historyHandlersRef.current) {
      historyHandlersRef.current.onUndo();
    }
  }, []);

  const handleRedo = useCallback(() => {
    if (historyHandlersRef.current) {
      historyHandlersRef.current.onRedo();
    }
  }, []);

  // Mobile tool change handler - Requirements 3.6, 3.7
  const handleToolChange = useCallback((tool: ToolType) => {
    setCurrentTool(tool);
  }, []);

  // Mobile erase handlers
  const handleApplyErase = useCallback(() => {
    if (eraseHandlersRef.current) {
      eraseHandlersRef.current.onApplyErase();
    }
  }, []);

  const handleEraseStateChange = useCallback((strokesExist: boolean, applying: boolean) => {
    setHasStrokes(strokesExist);
    setIsApplyingErase(applying);
  }, []);

  // Mobile text formatting handlers
  const handleTextFormattingChange = useCallback((formatting: any) => {
    if (textHandlersRef.current) {
      textHandlersRef.current.setTextFormatting(formatting);
    }
    setTextFormatting((prev: any) => ({ ...prev, ...formatting }));
  }, []);

  const handleDeleteText = useCallback(() => {
    if (textHandlersRef.current) {
      textHandlersRef.current.deleteSelectedText();
    }
  }, []);

  const handleAutoMatch = useCallback(() => {
    if (textHandlersRef.current) {
      textHandlersRef.current.autoMatch();
    }
  }, []);

  // Callback to sync text state from CanvasEditor
  const handleTextStateChange = useCallback((formatting: any, selectedId: string | null) => {
    setTextFormatting(formatting);
    setSelectedTextId(selectedId);
  }, []);

  const handleGetFlattenedImage = (getFlattenFn: () => Promise<string>) => {
    currentPageFlattenRef.current = getFlattenFn;
  };

  // Swipe gesture handlers for page navigation on mobile
  const handleSwipeLeft = useCallback(() => {
    if (!document || currentPageNumber >= document.pageCount) return;
    handlePageSelect(currentPageNumber + 1);
  }, [document, currentPageNumber]);

  const handleSwipeRight = useCallback(() => {
    if (!document || currentPageNumber <= 1) return;
    handlePageSelect(currentPageNumber - 1);
  }, [document, currentPageNumber]);

  // Enable swipe gestures on the editor content area
  useSwipeGesture(editorContentRef, {
    onSwipeLeft: handleSwipeLeft,
    onSwipeRight: handleSwipeRight,
    minSwipeDistance: 75,
    maxSwipeTime: 400,
  });

  // Send wake-up ping to backend on app load
  // This preemptively starts backend initialization to reduce cold start delays
  useEffect(() => {
    wakeupService.sendWakeupPing();
  }, []); // Run once on mount

  // Manage keep-alive service lifecycle
  // Stop the service when component unmounts to clean up resources
  useEffect(() => {
    return () => {
      keepAliveService.stop();
    };
  }, []); // Run cleanup on unmount

  // Track window resize for responsive layout - Requirement 3.9, 3.10
  // Using 1024px breakpoint to include tablets in mobile layout
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 1367);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Keyboard navigation for accessibility
  useEffect(() => {
    if (!document) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Arrow keys for page navigation (when not editing text)
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return; // Don't interfere with text input
      }

      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (currentPageNumber > 1) {
          handlePageSelect(currentPageNumber - 1);
        }
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (currentPageNumber < document.pageCount) {
          handlePageSelect(currentPageNumber + 1);
        }
      } else if (e.key === 'Home') {
        e.preventDefault();
        handlePageSelect(1);
      } else if (e.key === 'End') {
        e.preventDefault();
        handlePageSelect(document.pageCount);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [document, currentPageNumber]);

  const handleExportClick = () => {
    setShowExportModal(true);
  };

  const handleExport = async (compressed: boolean) => {
    if (!document) return;

    setShowExportModal(false);
    setIsExporting(true);

    try {
      const currentDocument = document; // Store reference to avoid naming conflict
      
      // Collect flattened images for all pages
      const exportPages: ExportPageData[] = [];

      // For each page, we need to get the flattened image
      // Since we can only flatten the currently visible page, we'll need to iterate through pages
      for (const page of currentDocument.pages) {
        let imageData: string;

        if (page.pageNumber === currentPageNumber && currentPageFlattenRef.current) {
          // Current page - use the flattening function
          imageData = await currentPageFlattenRef.current();
        } else {
          // Other pages - check if we have saved state with inpainted image or text elements
          const savedState = pageStates.get(page.pageNumber);
          
          // Use saved imageUrl if available (for inpainted images), otherwise use page.imageUrl
          const imageUrlToUse = savedState?.imageUrl || page.imageUrl;
          
          // Use saved textElements if available, otherwise use page.textElements
          const textElementsToUse = savedState?.textElements || page.textElements || [];
          
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = getAbsoluteApiUrl(imageUrlToUse);

          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error(`Failed to load page ${page.pageNumber}`));
          });

          // Create canvas and draw image
          const canvas = window.document.createElement('canvas');
          canvas.width = page.width;
          canvas.height = page.height;
          const ctx = canvas.getContext('2d');

          if (!ctx) {
            throw new Error('Failed to create canvas context');
          }

          ctx.drawImage(img, 0, 0);

          // Draw text elements if any
          if (textElementsToUse.length > 0) {
            textElementsToUse.forEach((textElement: any) => {
              if (!textElement.text) return;

              ctx.save();
              ctx.translate(textElement.x, textElement.y);
              ctx.rotate((textElement.rotation * Math.PI) / 180);
              
              // Apply text formatting
              const fontStyle = textElement.fontStyle || 'normal';
              const fontWeight = textElement.fontWeight || 'normal';
              ctx.font = `${fontStyle} ${fontWeight} ${textElement.fontSize}px ${textElement.fontFamily}`;
              ctx.fillStyle = textElement.color;
              ctx.textBaseline = 'top';
              ctx.textAlign = 'left';

              const lines = textElement.text.split('\n');
              lines.forEach((line: string, index: number) => {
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
          }

          // Convert to base64
          const dataUrl = canvas.toDataURL('image/png');
          imageData = dataUrl.split(',')[1];
        }

        exportPages.push({
          page_number: page.pageNumber,
          image_data: imageData,
        });
      }

      // Call export API with compression parameter
      const exportRequest: ExportRequest = {
        document_id: currentDocument.id,
        pages: exportPages,
        compress: compressed,
      };

      const response = await api.post('/export', exportRequest, {
        responseType: 'blob',
      });

      // Extract file size from response headers or blob
      const fileSize = response.data.size;
      const fileSizeMB = (fileSize / (1024 * 1024)).toFixed(2);

      // Create download link with appropriate filename
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      const baseFilename = currentDocument.filename.replace('.pdf', '');
      link.download = compressed 
        ? `${baseFilename}_edited_compressed.pdf`
        : `${baseFilename}_edited.pdf`;
      window.document.body.appendChild(link);
      link.click();
      window.document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      // Display success message with file size
      const compressionInfo = compressed ? ' (compressed)' : '';
      setShowToast({
        message: `PDF exported successfully${compressionInfo}! File size: ${fileSizeMB} MB`,
        type: 'success'
      });
      setTimeout(() => {
        setShowToast(null);
      }, 3000);

    } catch (error: any) {
      console.error('Export error:', error);
      
      let errorMsg = 'Failed to export PDF. Please try again.';
      
      if (error.response?.status === 404) {
        errorMsg = 'Document not found. The session may have expired.';
      } else if (!error.response) {
        errorMsg = 'Network error. Please check your connection.';
      }
      
      setShowToast({
        message: errorMsg,
        type: 'error'
      });
      setTimeout(() => {
        setShowToast(null);
      }, 5000);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="App">
      <SEO />
      <BrowserCompatibilityWarning />
      
      {/* Desktop header - hidden on mobile */}
      <header className="App-header" role="banner">
        <h1>ScanScribe</h1>
        <p>AI-Powered Document Editor</p>
      </header>
      
      {/* Mobile branding - shown only in editor mode on mobile/tablet */}
      {isMobile && document && (
        <div className="mobile-branding">
          <span className="mobile-brand-name">ScanScribe</span>
        </div>
      )}

      <main className="App-main" role="main" aria-label="Document editor workspace">
        {!document ? (
          <Suspense fallback={<LoadingSpinner size="large" message="Loading upload interface..." overlay={false} />}>
            <DocumentUpload 
              onUploadComplete={handleUploadComplete}
              onError={handleUploadError}
            />
          </Suspense>
        ) : (
          <div className="editor-container" role="application" aria-label="PDF document editor">
            {/* Mobile: ThumbnailStrip at top - Requirement 3.9 */}
            {isMobile && (
              <ThumbnailStrip
                pages={document.pages}
                currentPageNumber={currentPageNumber}
                totalPages={document.pageCount}
                onPageSelect={handlePageSelect}
              />
            )}
            
            {/* Desktop: Sidebar thumbnails - Requirement 3.10 */}
            {!isMobile && (
              <PageThumbnails
                pages={document.pages}
                currentPageNumber={currentPageNumber}
                onPageSelect={handlePageSelect}
              />
            )}
            
            <div className="editor-content" role="region" aria-label="Canvas editing area" ref={editorContentRef}>
              {/* Mobile: ZoomBar at top - Requirement 3.4, 3.5 */}
              {isMobile && document && (
                <ZoomBar
                  zoom={zoom}
                  onZoomIn={handleZoomIn}
                  onZoomOut={handleZoomOut}
                  onFitScreen={handleFitScreen}
                  canUndo={canUndo}
                  canRedo={canRedo}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  currentTool={currentTool}
                  brushSize={brushSize}
                  onBrushSizeChange={setBrushSize}
                  onApplyErase={handleApplyErase}
                  isApplyingErase={isApplyingErase}
                  hasStrokes={hasStrokes}
                  textFormatting={textFormatting}
                  onTextFormattingChange={handleTextFormattingChange}
                  selectedTextId={selectedTextId}
                  onDeleteText={handleDeleteText}
                  onAutoMatch={handleAutoMatch}
                  isScanned={document?.pages[currentPageNumber - 1]?.isScanned || false}
                />
              )}
              
              <div className="editor-canvas-area">
                {isLoadingPage ? (
                  <div className="page-loading">
                    <div className="spinner-large"></div>
                    <p>Loading page {currentPageNumber}...</p>
                  </div>
                ) : currentPageImage ? (
                  <Suspense fallback={<LoadingSpinner size="large" message="Loading canvas editor..." overlay={false} />}>
                    <CanvasEditor 
                      key={`page-${currentPageNumber}`}
                      page={document.pages[currentPageNumber - 1]}
                      sessionId={document.sessionId}
                      documentId={document.id}
                      onPageModified={(modifiedPage) => {
                        // Update the page in the document
                        const updatedPages = document.pages.map(p => 
                          p.pageNumber === modifiedPage.pageNumber ? modifiedPage : p
                        );
                        setDocument({
                          ...document,
                          pages: updatedPages,
                        });
                      }}
                      onExport={handleExportClick}
                      isExporting={isExporting}
                      hasDocument={!!document}
                      onGetFlattenedImage={handleGetFlattenedImage}
                      onInpaintComplete={(pageNumber, compositeImage) => {
                        // Update cache with composite image after inpainting (Requirement 1.4)
                        pageCacheService.set(document.id, pageNumber, compositeImage, true);
                      }}
                      savePageState={savePageState}
                      loadPageState={loadPageState}
                      isMobile={isMobile}
                      currentTool={currentTool}
                      onToolChange={setCurrentTool}
                      zoom={zoom}
                      onZoomChange={setZoom}
                      onHistoryChange={(undo, redo) => {
                        setCanUndo(undo);
                        setCanRedo(redo);
                      }}
                      zoomHandlersRef={zoomHandlersRef}
                      historyHandlersRef={historyHandlersRef}
                      brushSize={brushSize}
                      onBrushSizeChange={setBrushSize}
                      onEraseStateChange={handleEraseStateChange}
                      eraseHandlersRef={eraseHandlersRef}
                      textHandlersRef={textHandlersRef}
                      onTextStateChange={handleTextStateChange}
                    />
                  </Suspense>
                ) : (
                  <div className="editor-placeholder">
                    <h2>Select a page to begin editing</h2>
                  </div>
                )}
              </div>
              
              {/* Mobile: BottomToolbar at bottom - Requirement 3.6, 3.7, 3.8 */}
              {isMobile && document && (
                <BottomToolbar
                  currentTool={currentTool}
                  onToolChange={handleToolChange}
                  onExport={handleExportClick}
                  isExporting={isExporting}
                  hasDocument={!!document}
                />
              )}
            </div>

            {/* Page indicator for mobile */}
            {document && (
              <PageIndicator
                currentPage={currentPageNumber}
                totalPages={document.pageCount}
              />
            )}

            {/* Swipe hint for mobile users */}
            {document && (
              <SwipeHint
                currentPage={currentPageNumber}
                totalPages={document.pageCount}
              />
            )}
          </div>
        )}
      </main>

      {showToast && (
        <Toast
          message={showToast.message}
          type={showToast.type}
          onDismiss={dismissToast}
          autoDismiss={true}
          autoDismissDelay={showToast.type === 'error' ? 5000 : 3000}
        />
      )}

      {isExporting && (
        <LoadingSpinner
          size="large"
          message="Exporting PDF..."
          overlay={true}
        />
      )}

      <Suspense fallback={null}>
        <ExportOptionsModal
          isOpen={showExportModal}
          onClose={() => setShowExportModal(false)}
          onExportNormal={() => handleExport(false)}
          onExportCompressed={() => handleExport(true)}
          isExporting={isExporting}
        />
      </Suspense>
    </div>
  );
}

export default App;
