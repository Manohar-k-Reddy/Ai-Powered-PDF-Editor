import './LoadingSkeleton.css';

interface LoadingSkeletonProps {
  variant?: 'page' | 'thumbnail' | 'toolbar';
  count?: number;
}

const LoadingSkeleton = ({ variant = 'page', count = 1 }: LoadingSkeletonProps) => {
  const skeletons = Array.from({ length: count }, (_, i) => i);

  if (variant === 'page') {
    return (
      <div className="skeleton-page">
        <div className="skeleton-rect skeleton-page-content" />
      </div>
    );
  }

  if (variant === 'thumbnail') {
    return (
      <div className="skeleton-thumbnails">
        {skeletons.map((i) => (
          <div key={i} className="skeleton-thumbnail">
            <div className="skeleton-rect" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'toolbar') {
    return (
      <div className="skeleton-toolbar">
        <div className="skeleton-section">
          <div className="skeleton-rect skeleton-title" />
          <div className="skeleton-rect skeleton-button" />
          <div className="skeleton-rect skeleton-button" />
        </div>
        <div className="skeleton-section">
          <div className="skeleton-rect skeleton-title" />
          <div className="skeleton-rect skeleton-slider" />
        </div>
      </div>
    );
  }

  return null;
};

export default LoadingSkeleton;
