/**
 * Lighthouse CI Configuration for ScanScribe
 * 
 * This configuration defines performance budgets and thresholds
 * for automated Lighthouse testing.
 * 
 * Requirements: 6.1, 6.4
 */

export default {
  ci: {
    collect: {
      // URL to test (use preview server)
      url: ['http://localhost:4173'],
      
      // Number of runs to average
      numberOfRuns: 3,
      
      // Settings
      settings: {
        preset: 'desktop',
        // Also test mobile
        formFactor: 'mobile',
        throttling: {
          rttMs: 40,
          throughputKbps: 10240,
          cpuSlowdownMultiplier: 1
        }
      }
    },
    
    assert: {
      // Performance thresholds
      assertions: {
        'categories:performance': ['error', { minScore: 0.9 }],
        'categories:accessibility': ['warn', { minScore: 0.9 }],
        'categories:best-practices': ['warn', { minScore: 0.9 }],
        'categories:seo': ['warn', { minScore: 0.9 }],
        
        // Specific metrics
        'first-contentful-paint': ['warn', { maxNumericValue: 2000 }],
        'largest-contentful-paint': ['warn', { maxNumericValue: 2500 }],
        'cumulative-layout-shift': ['warn', { maxNumericValue: 0.1 }],
        'total-blocking-time': ['warn', { maxNumericValue: 300 }],
        'speed-index': ['warn', { maxNumericValue: 3000 }],
        
        // Resource budgets
        'resource-summary:script:size': ['error', { maxNumericValue: 512000 }], // 500KB
        'resource-summary:stylesheet:size': ['warn', { maxNumericValue: 102400 }], // 100KB
        'resource-summary:image:size': ['warn', { maxNumericValue: 512000 }], // 500KB
        'resource-summary:total:size': ['warn', { maxNumericValue: 2048000 }] // 2MB
      }
    },
    
    upload: {
      target: 'temporary-public-storage'
    }
  }
};
