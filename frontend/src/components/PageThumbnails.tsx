import { useState, useEffect } from 'react';
import { Page } from '../types';
import { PERFORMANCE_CONSTRAINTS } from '../utils/constants';
import { getAbsoluteApiUrl } from '../utils/urlHelper';
import './PageThumbnails.css';

interface PageThumbnailsProps {
  pages: Page[];
  currentPageNumber: number;
  onPageSelect: (pageNumber: number) => void;
}

const PageThumbnails = ({ pages, currentPageNumber, onPageSelect }: PageThumbnailsProps) => {
  const [loadedThumbnails, setLoadedThumbnails] = useState<Set<number>>(new Set());
  const [loadingThumbnails, setLoadingThumbnails] = useState<Set<number>>(new Set());

  useEffect(() => {
    // Lazy load thumbnails progressively (500ms per thumbnail)
    const loadThumbnailsSequentially = async () => {
      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        
        // Skip if already loaded
        if (loadedThumbnails.has(page.pageNumber)) {
          continue;
        }

        // Mark as loading
        setLoadingThumbnails(prev => new Set(prev).add(page.pageNumber));

        // Wait for the specified delay (500ms per thumbnail)
        await new Promise(resolve => 
          setTimeout(resolve, PERFORMANCE_CONSTRAINTS.THUMBNAIL_LOAD_TIME)
        );

        // Preload the image
        const img = new Image();
        img.src = getAbsoluteApiUrl(page.thumbnailUrl);
        
        await new Promise<void>((resolve) => {
          img.onload = () => {
            setLoadedThumbnails(prev => new Set(prev).add(page.pageNumber));
            setLoadingThumbnails(prev => {
              const newSet = new Set(prev);
              newSet.delete(page.pageNumber);
              return newSet;
            });
            resolve();
          };
          
          img.onerror = () => {
            // Still mark as loaded to prevent infinite retry
            setLoadedThumbnails(prev => new Set(prev).add(page.pageNumber));
            setLoadingThumbnails(prev => {
              const newSet = new Set(prev);
              newSet.delete(page.pageNumber);
              return newSet;
            });
            resolve();
          };
        });
      }
    };

    loadThumbnailsSequentially();
  }, [pages, loadedThumbnails]);

  const handleThumbnailClick = (pageNumber: number) => {
    onPageSelect(pageNumber);
  };

  return (
    <div className="page-thumbnails">
      {/* Sidebar Branding */}
      <div className="sidebar-branding">
        <h1 className="sidebar-title">ScanScribe</h1>
        <p className="sidebar-subtitle">AI PDF Editor</p>
      </div>

      <div className="thumbnails-header">
        <h3>Pages</h3>
        <span className="page-count">{pages.length}</span>
      </div>
      
      <div className="thumbnails-grid custom-scrollbar">
        {pages.map((page) => {
          const isActive = page.pageNumber === currentPageNumber;
          const isLoaded = loadedThumbnails.has(page.pageNumber);
          const isLoading = loadingThumbnails.has(page.pageNumber);

          return (
            <div
              key={page.pageNumber}
              className={`thumbnail-item ${isActive ? 'active' : ''}`}
              onClick={() => handleThumbnailClick(page.pageNumber)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleThumbnailClick(page.pageNumber);
                }
              }}
              aria-label={`Page ${page.pageNumber}`}
              aria-current={isActive ? 'page' : undefined}
            >
              <div className="thumbnail-wrapper">
                <div className="thumbnail-image-container">
                {isLoading && (
                  <div className="thumbnail-placeholder loading">
                    <div className="spinner"></div>
                  </div>
                )}
                
                {!isLoaded && !isLoading && (
                  <div className="thumbnail-placeholder">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                )}
                
                {isLoaded && (
                  <img
                    src={getAbsoluteApiUrl(page.thumbnailUrl)}
                    alt={`Page ${page.pageNumber}`}
                    className="thumbnail-image"
                    loading="lazy"
                  />
                )}
                </div>
              </div>
              
              <div className="thumbnail-label">
                <span className="page-number">Page {page.pageNumber}</span>
                {page.isModified && (
                  <span className="modified-indicator" title="Modified">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="12" cy="12" r="10" />
                    </svg>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PageThumbnails;
