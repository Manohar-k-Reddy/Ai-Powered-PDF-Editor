import { useState, useRef, useCallback } from 'react';
import DocumentUpload from './components/DocumentUpload';
import PageThumbnails from './components/PageThumbnails';
import CanvasEditor from './components/CanvasEditor';
import Toast from './components/Toast';
import LoadingSpinner from './components/LoadingSpinner';
import BrowserCompatibilityWarning from './components/BrowserCompatibilityWarning';
import { Document as DocumentType, Page, ExportRequest, ExportPageData } from './types';
import { PageState } from './types/editor';
import { PERFORMANCE_CONSTRAINTS } from './utils/constants';
import api from './utils/api';
import './App.css';

function App() {
  const [document, setDocument] = useState<DocumentType | null>(null);
  const [currentPageNumber, setCurrentPageNumber] = useState<number>(1);
  const [currentPageImage, setCurrentPageImage] = useState<string | null>(null);
  const [isLoadingPage, setIsLoadingPage] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [showToast, setShowToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  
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
    // Convert PageInfo to Page objects (handle both snake_case and camelCase)
    const documentPages: Page[] = pages.map((pageInfo) => ({
      pageNumber: pageInfo.page_number || pageInfo.pageNumber,
      imageUrl: pageInfo.image_url || pageInfo.imageUrl,
      thumbnailUrl: pageInfo.thumbnail_url || pageInfo.thumbnailUrl,
      width: pageInfo.width,
      height: pageInfo.height,
      textElements: [],
      isModified: false,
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
    loadPage(1, documentPages[0].imageUrl);
    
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

  const loadPage = async (_pageNumber: number, imageUrl: string) => {
    setIsLoadingPage(true);
    
    const startTime = Date.now();
    
    try {
      // Preload the full-resolution image
      const img = new Image();
      img.src = imageUrl;
      
      await new Promise<void>((resolve, reject) => {
        img.onload = () => {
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
    loadPage(pageNumber, page.imageUrl);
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

  const handleGetFlattenedImage = (getFlattenFn: () => Promise<string>) => {
    currentPageFlattenRef.current = getFlattenFn;
  };

  const handleExport = async () => {
    if (!document) return;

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
          img.src = imageUrlToUse;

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
              ctx.textAlign = textElement.align || 'left';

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

      // Call export API
      const exportRequest: ExportRequest = {
        document_id: currentDocument.id,
        pages: exportPages,
      };

      const response = await api.post('/export', exportRequest, {
        responseType: 'blob',
      });

      // Create download link
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = `${currentDocument.filename.replace('.pdf', '')}_edited.pdf`;
      window.document.body.appendChild(link);
      link.click();
      window.document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      // Display success message
      setShowToast({
        message: 'PDF exported successfully!',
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
      <BrowserCompatibilityWarning />
      
      <header className="App-header">
        <h1>ScanScribe</h1>
        <p>AI-Powered Document Editor</p>
      </header>

      <main className="App-main">
        {!document ? (
          <DocumentUpload 
            onUploadComplete={handleUploadComplete}
            onError={handleUploadError}
          />
        ) : (
          <div className="editor-container">
            <PageThumbnails
              pages={document.pages}
              currentPageNumber={currentPageNumber}
              onPageSelect={handlePageSelect}
            />
            
            <div className="editor-content">
              <div className="editor-canvas-area">
                {isLoadingPage ? (
                  <div className="page-loading">
                    <div className="spinner-large"></div>
                    <p>Loading page {currentPageNumber}...</p>
                  </div>
                ) : currentPageImage ? (
                  <CanvasEditor 
                    key={`page-${currentPageNumber}`}
                    page={document.pages[currentPageNumber - 1]}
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
                    onExport={handleExport}
                    isExporting={isExporting}
                    hasDocument={!!document}
                    onGetFlattenedImage={handleGetFlattenedImage}
                    savePageState={savePageState}
                    loadPageState={loadPageState}
                  />
                ) : (
                  <div className="editor-placeholder">
                    <h2>Select a page to begin editing</h2>
                  </div>
                )}
              </div>
            </div>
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
    </div>
  );
}

export default App;
