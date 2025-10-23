import React from 'react';
import './ProgressBar.css';

export interface ProgressBarProps {
  progress: number; // 0-100
  message?: string;
  showPercentage?: boolean;
}

const ProgressBar: React.FC<ProgressBarProps> = ({
  progress,
  message,
  showPercentage = true,
}) => {
  const clampedProgress = Math.min(Math.max(progress, 0), 100);

  return (
    <div className="progress-bar-container">
      {message && <p className="progress-message">{message}</p>}
      <div className="progress-bar-wrapper">
        <div className="progress-bar-track">
          <div
            className="progress-bar-fill"
            style={{ width: `${clampedProgress}%` }}
          >
            {showPercentage && clampedProgress > 10 && (
              <span className="progress-percentage">{Math.round(clampedProgress)}%</span>
            )}
          </div>
        </div>
        {showPercentage && clampedProgress <= 10 && (
          <span className="progress-percentage-outside">{Math.round(clampedProgress)}%</span>
        )}
      </div>
    </div>
  );
};

export default ProgressBar;
