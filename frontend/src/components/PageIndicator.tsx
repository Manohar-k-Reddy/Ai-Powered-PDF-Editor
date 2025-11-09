import './PageIndicator.css';

interface PageIndicatorProps {
  currentPage: number;
  totalPages: number;
}

const PageIndicator = ({ currentPage, totalPages }: PageIndicatorProps) => {
  return (
    <div className="page-indicator" role="status" aria-live="polite" aria-label={`Page ${currentPage} of ${totalPages}`}>
      <span className="page-indicator-text">
        {currentPage} / {totalPages}
      </span>
    </div>
  );
};

export default PageIndicator;
