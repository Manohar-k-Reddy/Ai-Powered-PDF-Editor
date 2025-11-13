import { onCLS, onINP, onFCP, onLCP, onTTFB, Metric } from 'web-vitals';

/**
 * Send web vitals metrics to analytics endpoint
 * @param metric - Web Vitals metric object
 */
function sendToAnalytics(metric: Metric): void {
  const body = JSON.stringify({
    name: metric.name,
    value: metric.value,
    rating: metric.rating,
    delta: metric.delta,
    id: metric.id,
    navigationType: metric.navigationType,
    timestamp: Date.now(),
    url: window.location.href,
    userAgent: navigator.userAgent,
  });

  const url = '/api/analytics';

  // Use `navigator.sendBeacon()` if available, falling back to `fetch()` with keepalive
  if (navigator.sendBeacon) {
    navigator.sendBeacon(url, body);
  } else {
    fetch(url, {
      body,
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
      },
    }).catch((error) => {
      // Silently fail - don't disrupt user experience
      console.debug('Failed to send web vitals:', error);
    });
  }
}

/**
 * Report Core Web Vitals metrics to analytics
 * Should only be called in production environment
 */
export function reportWebVitals(): void {
  // Cumulative Layout Shift - measures visual stability
  onCLS(sendToAnalytics);

  // Interaction to Next Paint - measures interactivity (replaces FID)
  onINP(sendToAnalytics);

  // First Contentful Paint - measures loading performance
  onFCP(sendToAnalytics);

  // Largest Contentful Paint - measures loading performance
  onLCP(sendToAnalytics);

  // Time to First Byte - measures server response time
  onTTFB(sendToAnalytics);
}
