# Browser Compatibility Testing Guide

## Overview
This document describes how to test the browser compatibility checks implemented in ScanScribe.

## Implementation Details

### Files Created
1. **`src/utils/browserDetection.ts`** - Browser detection utility
2. **`src/components/BrowserCompatibilityWarning.tsx`** - Warning component
3. **`src/components/BrowserCompatibilityWarning.css`** - Warning styles

### Supported Browsers
- **Google Chrome**: Version 120 or later
- **Mozilla Firefox**: Version 120 or later
- **Safari**: Version 17 or later
- **Microsoft Edge**: Chromium-based (treated as Chrome)

## Testing Instructions

### 1. Test on Supported Browsers

#### Chrome 120+
1. Open Chrome and navigate to `chrome://version/`
2. Verify version is 120 or higher
3. Launch the ScanScribe application
4. **Expected**: No warning banner should appear

#### Firefox 120+
1. Open Firefox and navigate to `about:support`
2. Verify version is 120 or higher
3. Launch the ScanScribe application
4. **Expected**: No warning banner should appear

#### Safari 17+
1. Open Safari and go to Safari > About Safari
2. Verify version is 17 or higher
3. Launch the ScanScribe application
4. **Expected**: No warning banner should appear

### 2. Test on Unsupported Browsers

#### Older Browser Versions
To test with older versions, you can:
1. Use browser developer tools to spoof the User Agent string
2. Use virtual machines with older browser versions
3. Use browser testing services like BrowserStack or Sauce Labs

**Expected Behavior**:
- A red warning banner should appear at the top of the page
- The banner should display:
  - Browser name and current version
  - Minimum required version
  - Links to download supported browsers
  - A dismiss button (×)

#### Unknown Browsers
1. Use a less common browser (e.g., Opera, Brave with modified UA)
2. **Expected**: Warning banner indicating browser is not recognized

### 3. Test Warning Dismissal

1. Open the application in an unsupported browser
2. Click the dismiss button (×) in the top-right of the warning
3. **Expected**: Warning should disappear
4. Refresh the page
5. **Expected**: Warning should NOT reappear (stored in sessionStorage)
6. Close the browser and reopen
7. **Expected**: Warning should reappear (sessionStorage cleared)

### 4. Test Canvas API Detection

The implementation also checks for HTML5 Canvas support:

1. Open browser developer console
2. Run: `document.createElement('canvas').getContext('2d')`
3. If this returns `null`, the Canvas API is not supported
4. **Expected**: Warning should indicate Canvas is required

### 5. Manual User Agent Testing

You can test different browsers by modifying the User Agent in Chrome DevTools:

1. Open Chrome DevTools (F12)
2. Open the Network conditions panel (Ctrl+Shift+P → "Show Network conditions")
3. Uncheck "Use browser default"
4. Select or enter a custom User Agent string:

**Test Cases**:

```
Chrome 119 (unsupported):
Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36

Firefox 119 (unsupported):
Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:119.0) Gecko/20100101 Firefox/119.0

Safari 16 (unsupported):
Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15

Chrome 120 (supported):
Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36

Firefox 120 (supported):
Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0

Safari 17 (supported):
Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15
```

5. Refresh the page after changing the User Agent
6. Verify the warning appears/disappears as expected

## Verification Checklist

- [ ] Warning appears on Chrome < 120
- [ ] Warning appears on Firefox < 120
- [ ] Warning appears on Safari < 17
- [ ] Warning does NOT appear on Chrome >= 120
- [ ] Warning does NOT appear on Firefox >= 120
- [ ] Warning does NOT appear on Safari >= 17
- [ ] Warning can be dismissed
- [ ] Dismissed warning persists during session
- [ ] Dismissed warning reappears after browser restart
- [ ] Warning displays correct browser name and version
- [ ] Warning displays correct minimum version requirement
- [ ] Download links work correctly
- [ ] Warning is responsive on mobile devices
- [ ] Warning has proper accessibility (ARIA labels)

## Requirements Coverage

This implementation satisfies the following requirements:

- **13.1**: Function correctly on Google Chrome version 120 or later
- **13.2**: Function correctly on Mozilla Firefox version 120 or later
- **13.3**: Function correctly on Safari version 17 or later
- **13.4**: Utilize HTML5 Canvas API for rendering operations (checked)
- **13.5**: Display a browser compatibility warning for unsupported browsers

## Notes

- The warning uses `sessionStorage` to remember dismissal during the current session
- Edge (Chromium-based) is treated as Chrome and uses the same version requirements
- The component checks both browser version AND Canvas API support
- The warning is positioned fixed at the top with high z-index (10000) to ensure visibility
