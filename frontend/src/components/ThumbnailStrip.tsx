import { useEffect, useRef } from 'react';
import { Page } from '../types';
import { getAbsoluteApiUrl } from '../utils/urlHelper';
import './ThumbnailStrip.css';

interface ThumbnailStripProps {
  pages: Page[];
  currentPageNumber: number;
  totalPages: number;
  onPageSelect: (pageNumber: number) => void;
}

/**
 * Mobile-optimized horizontal thumbnail strip component
 * Requirements: 3.1, 3.2, 3.3
 */
const ThumbnailStrip = ({ pages, currentPageNumber, totalPages, onPageSelect }: ThumbnailStripProps) => {
  const stripRef = useRef<HTMLDivElement>(null);
  const activeThumbnailRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to active thumbnail when page changes
  useEffect(() => {
    if (activeThumbnailRef.current && stripRef.current) {
      const strip = stripRef.current;
      const thumbnail = activeThumbnailRef.current;
      
      // Calculate scroll position to center the active thumbnail
      const stripWidth = strip.offsetWidth;
      const thumbnailLeft = thumbnail.offsetLeft;
      const thumbnailWidth = thumbnail.offsetWidth;
      const scrollPosition = thumbnailLeft - (stripWidth / 2) + (thumbnailWidth / 2);
      
      strip.scrollTo({
        left: scrollPosition,
        behavior: 'smooth'
      });
    }
  }, [currentPageNumber]);

  const handleThumbnailClick = (pageNumber: number) => {
    onPageSelect(pageNumber);
  };

  const handleKeyDown = (e: React.KeyboardEvent, pageNumber: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleThumbnailClick(pageNumber);
    }
  };

  return (
    <div className="thumbnail-strip" ref={stripRef}>
      <div className="thumbnail-strip-content">
        {pages.map((page, index) => {
          const isActive = page.pageNumber === currentPageNumber;
          // Show badge on the page AFTER the active one (like reference design)
          const showBadge = index === pages.findIndex(p => p.pageNumber === currentPageNumber) + 1;

          return (
            <div
              key={page.pageNumber}
              ref={isActive ? activeThumbnailRef : null}
              className={`thumbnail-strip-item ${isActive ? 'active' : ''}`}
              onClick={() => handleThumbnailClick(page.pageNumber)}
              onKeyDown={(e) => handleKeyDown(e, page.pageNumber)}
              role="button"
              tabIndex={0}
              aria-label={`Page ${page.pageNumber} of ${totalPages}`}
              aria-current={isActive ? 'page' : undefined}
            >
              <div className="thumbnail-strip-image-wrapper">
                <img
                  src={getAbsoluteApiUrl(page.thumbnailUrl)}
                  alt={`Page ${page.pageNumber}`}
                  className="thumbnail-strip-image"
                  loading="lazy"
                />
                {/* Page indicator badge - on thumbnail after active (like reference) */}
                {showBadge && (
                  <div className="page-indicator-badge" aria-live="polite">
                    {currentPageNumber}/{totalPages}
                  </div>
                )}
              </div>
              
              {/* "PAGE X" label below active thumbnail only */}
              {isActive && (
                <div className="thumbnail-strip-label">
                  PAGE {page.pageNumber}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ThumbnailStrip;
