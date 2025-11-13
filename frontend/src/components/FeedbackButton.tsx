import React, { useState } from 'react';
import './FeedbackButton.css';

export interface FeedbackButtonProps {
  feedbackEmail?: string;
  feedbackFormUrl?: string;
}

const FeedbackButton: React.FC<FeedbackButtonProps> = ({
  feedbackEmail = 'feedback@scanscribe.app',
  feedbackFormUrl,
}) => {
  const [showTooltip, setShowTooltip] = useState(false);

  const handleClick = () => {
    if (feedbackFormUrl) {
      window.open(feedbackFormUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = `mailto:${feedbackEmail}?subject=ScanScribe Feedback`;
    }
  };

  return (
    <button
      className="feedback-button"
      onClick={handleClick}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
      onFocus={() => setShowTooltip(true)}
      onBlur={() => setShowTooltip(false)}
      aria-label="Send feedback"
      title="Send feedback"
    >
      <svg
        className="feedback-icon"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
      {showTooltip && (
        <span className="feedback-tooltip" role="tooltip">
          Send Feedback
        </span>
      )}
    </button>
  );
};

export default FeedbackButton;
