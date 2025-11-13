# Frontend Performance Testing Guide

This guide provides comprehensive instructions for testing the performance of the ScanScribe frontend application.

## Requirements

- **Requirement 6.1**: Application should load within 2 seconds on 3G connection, maintain 30 FPS during interactions
- **Requirement 6.4**: Initial bundle size should be under 500KB, with code splitting and minification enabled

## Automated Tests

### 1. Bundle Size and Code Splitting Tests

Run the automated performance test script:

```bash
cd frontend
npm run build
node performance-tests.js
```

This script tests:
- ✓ Initial bundle size is under 500KB
- ✓ Lazy loading is properly configured for heavy components
- ✓ Service worker files are generated
- ✓ Gzip and Brotli compression are applied

**Expected Results:**
- Initial load size: < 500KB (uncompressed)
- CanvasEditor, DocumentUpload, ExportOptionsModal are code-split
- Vendor chunks (react, konva, axios) are separated
- Compression ratio: 60-70% reduction with gzip/brotli

### 2. Build Analysis

Analyze the bundle composition:

```bash
npm run build:analyze
```

This opens an interactive visualization showing:
- Size of each chunk
- Dependencies included in each chunk
- Opportunities for optimization

## Manual Tests

### 3. Lighthouse Audit

**Desktop Audit:**

1. Build and serve the application:
   ```bash
   npm run build
   npm run preview
   ```

2. Open Chrome and navigate to `http://localhost:4173`

3. Open Chrome DevTools (F12)

4. Go to the **Lighthouse** tab

5. Configure the audit:
   - Mode: Navigation
   - Device: Desktop
   - Categories: Performance, Accessibility, Best Practices, SEO

6. Click **Analyze page load**

**Expected Results:**
- Performance: > 90
- Accessibility: > 90
- Best Practices: > 90
- SEO: > 90

**Key Metrics to Check:**
- First Contentful Paint (FCP): < 1.8s
- Largest Contentful Paint (LCP): < 2.5s
- Total Blocking Time (TBT): < 300ms
- Cumulative Layout Shift (CLS): < 0.1
- Speed Index: < 3.4s

**Mobile Audit:**

Repeat the above steps with Device: Mobile to test 3G performance.

**Expected Results:**
- Performance: > 85 (mobile is typically lower)
- Load time on 3G: < 2 seconds

### 4. Service Worker Caching Tests

**Test Service Worker Registration:**

1. Build and serve the application:
   ```bash
   npm run build
   npm run preview
   ```

2. Open Chrome DevTools → **Application** tab

3. Navigate to **Service Workers** section

4. Verify:
   - ✓ Service worker is registered
   - ✓ Status shows "activated and is running"
   - ✓ Source shows `sw.js`

**Test Cache Storage:**

1. In DevTools → Application → **Cache Storage**

2. Verify caches exist:
   - ✓ `workbox-precache-v2-...` (or similar)
   - ✓ Contains JS, CSS, HTML files

3. Check cached files:
   - ✓ index.html
   - ✓ All JS chunks (index, react-vendor, konva-vendor, etc.)
   - ✓ All CSS files
   - ✓ manifest.webmanifest

**Test Offline Functionality:**

1. With the app loaded, check **Offline** in DevTools → Network tab

2. Refresh the page

3. Verify:
   - ✓ Page loads from cache
   - ✓ Static assets are available
   - ✓ UI is functional (though API calls will fail)

4. Uncheck **Offline** to restore connectivity

### 5. Mobile Responsiveness Tests

**Device Emulation in Chrome:**

1. Open Chrome DevTools (F12)

2. Click the **Toggle device toolbar** icon (or Ctrl+Shift+M)

3. Test on these devices:
   - iPhone SE (375x667)
   - iPhone 12 Pro (390x844)
   - iPad (768x1024)
   - Samsung Galaxy S20 Ultra (412x915)

**What to Test:**

✓ **Layout:**
- Toolbar collapses to bottom sheet on mobile (< 768px)
- Page thumbnails display horizontally at top
- Canvas takes full screen width
- No horizontal scrolling

✓ **Touch Targets:**
- All buttons are at least 52px (WCAG AAA)
- Toolbar toggle button is easily tappable
- Thumbnail navigation works smoothly
- Slider controls are large enough

✓ **Interactions:**
- Toolbar opens/closes smoothly
- Page switching works correctly
- Canvas pan and zoom are responsive
- Text tool works on touch devices
- Erase tool works with touch

✓ **Performance:**
- Smooth scrolling (no jank)
- Canvas maintains 30+ FPS during pan/zoom
- Transitions are smooth (no lag)

**Real Device Testing:**

For best results, test on actual devices:

1. Build the app: `npm run build`

2. Serve on local network:
   ```bash
   npm run preview -- --host
   ```

3. Note the network URL (e.g., `http://192.168.1.100:4173`)

4. Open on mobile device browser

5. Test all interactions listed above

### 6. Network Performance Tests

**Test with Throttling:**

1. Open Chrome DevTools → **Network** tab

2. Set throttling to **Slow 3G**

3. Hard refresh (Ctrl+Shift+R)

4. Measure:
   - ✓ Time to First Contentful Paint
   - ✓ Time to Interactive
   - ✓ Total load time

**Expected Results:**
- FCP: < 2 seconds
- TTI: < 3 seconds
- Total load: < 5 seconds

**Test Lazy Loading:**

1. Open DevTools → Network tab

2. Load the application

3. Verify initial load only includes:
   - ✓ index.html
   - ✓ index-*.js (main bundle)
   - ✓ react-vendor-*.js
   - ✓ index-*.css

4. Upload a PDF document

5. Verify lazy chunks load:
   - ✓ DocumentUpload-*.js loads on upload
   - ✓ CanvasEditor-*.js loads when entering editor
   - ✓ konva-vendor-*.js loads with CanvasEditor

6. Click Export button

7. Verify:
   - ✓ ExportOptionsModal-*.js loads on demand

### 7. Web Vitals Monitoring

**Check Console Logs:**

1. Open the application in production mode

2. Open DevTools → Console

3. Interact with the application (upload, edit, export)

4. Look for Web Vitals logs:
   ```
   CLS: 0.05
   FID: 12ms
   FCP: 1.2s
   LCP: 1.8s
   TTFB: 0.3s
   ```

**Expected Values:**
- CLS (Cumulative Layout Shift): < 0.1
- FID (First Input Delay): < 100ms
- FCP (First Contentful Paint): < 1.8s
- LCP (Largest Contentful Paint): < 2.5s
- TTFB (Time to First Byte): < 0.6s

## Performance Optimization Checklist

- [x] Code splitting implemented (React.lazy)
- [x] Vendor chunks separated (react, konva, axios)
- [x] Minification enabled (Terser)
- [x] Tree-shaking enabled (Vite default)
- [x] Gzip compression configured
- [x] Brotli compression configured
- [x] Service worker with caching
- [x] PWA manifest
- [x] Image lazy loading
- [x] Console logs removed in production
- [x] Source maps disabled in production
- [x] Mobile-first responsive design
- [x] Touch-optimized controls

## Troubleshooting

### Bundle Size Too Large

If initial bundle exceeds 500KB:

1. Run `npm run build:analyze` to identify large dependencies
2. Check for duplicate dependencies in package.json
3. Consider dynamic imports for more components
4. Review and remove unused dependencies

### Poor Lighthouse Score

If Performance score < 90:

1. Check for render-blocking resources
2. Verify images are optimized
3. Check for excessive JavaScript execution time
4. Review network waterfall for optimization opportunities

### Service Worker Not Working

If service worker fails to register:

1. Ensure HTTPS or localhost
2. Check browser console for errors
3. Verify `sw.js` is accessible
4. Clear browser cache and try again

### Mobile Performance Issues

If mobile performance is poor:

1. Test on real device (emulation may not show real performance)
2. Check for excessive re-renders (React DevTools Profiler)
3. Verify touch events are properly optimized
4. Consider reducing canvas resolution on mobile

## Continuous Monitoring

For production monitoring:

1. Set up Vercel Analytics (automatic with Vercel deployment)
2. Monitor Web Vitals in production
3. Set up alerts for performance degradation
4. Review performance metrics weekly

## References

- [Web Vitals](https://web.dev/vitals/)
- [Lighthouse Documentation](https://developers.google.com/web/tools/lighthouse)
- [Vite Performance Guide](https://vitejs.dev/guide/performance.html)
- [React Performance Optimization](https://react.dev/learn/render-and-commit)
