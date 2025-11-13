# Quick Start: Running Performance Tests

## Automated Tests (5 minutes)

Run all automated performance tests:

```bash
cd frontend
npm run test:performance
```

**What it tests:**
- ✓ Bundle size < 500KB
- ✓ Code splitting configured
- ✓ Service worker files present
- ✓ Compression enabled

**Expected output:** All 4 tests should PASS

---

## Lighthouse Audit (10 minutes)

### Desktop Test

1. Build and serve:
   ```bash
   npm run build
   npm run preview
   ```

2. Open Chrome → `http://localhost:4173`

3. Open DevTools (F12) → Lighthouse tab

4. Select:
   - ☑ Performance
   - ☑ Accessibility
   - ☑ Best Practices
   - ☑ SEO
   - Device: Desktop

5. Click "Analyze page load"

**Target:** All scores > 90

### Mobile Test

Repeat above with Device: Mobile

**Target:** Performance > 85

---

## Mobile Responsiveness (15 minutes)

1. Build and serve:
   ```bash
   npm run build
   npm run preview
   ```

2. Open Chrome → `http://localhost:4173`

3. Open DevTools (F12) → Toggle Device Toolbar (Ctrl+Shift+M)

4. Test these devices:
   - iPhone SE (375x667)
   - iPhone 12 Pro (390x844)
   - iPad (768x1024)
   - Samsung Galaxy S20 Ultra (412x915)

5. Verify:
   - ✓ Toolbar collapses on mobile
   - ✓ Touch targets ≥ 52px
   - ✓ Smooth scrolling
   - ✓ No horizontal scroll

---

## Service Worker Test (5 minutes)

1. Build and serve:
   ```bash
   npm run build
   npm run preview
   ```

2. Open Chrome → `http://localhost:4173`

3. Open DevTools (F12) → Application tab

4. Check Service Workers:
   - ✓ Status: "activated and is running"

5. Check Cache Storage:
   - ✓ workbox-precache exists
   - ✓ Contains JS/CSS files

6. Test offline:
   - Network tab → Check "Offline"
   - Refresh page
   - ✓ Page loads from cache

---

## Bundle Analysis (5 minutes)

Visualize bundle composition:

```bash
npm run build:analyze
```

Opens interactive chart showing:
- Size of each chunk
- Dependencies in each chunk
- Optimization opportunities

---

## Results

After running tests, check:

- **TEST_RESULTS_SUMMARY.md** - Full results
- **PERFORMANCE_TESTING.md** - Detailed guide
- **mobile-responsiveness-test.md** - Mobile checklist

---

## Troubleshooting

### Tests fail to run
```bash
# Ensure build exists
npm run build

# Clear cache and rebuild
rm -rf dist node_modules/.vite
npm run build
```

### Lighthouse score low
- Check Network tab for slow resources
- Verify compression is enabled
- Check for render-blocking resources

### Service worker not working
- Must use HTTPS or localhost
- Clear browser cache
- Check console for errors

---

## Quick Commands

```bash
# Run automated tests
npm run test:performance

# Build and analyze
npm run build:analyze

# Build and preview
npm run build && npm run preview

# Development mode
npm run dev
```

---

## Expected Results Summary

| Test | Target | Current |
|------|--------|---------|
| Bundle Size | < 500 KB | 184.90 KB ✓ |
| Lighthouse (Desktop) | > 90 | Manual test |
| Lighthouse (Mobile) | > 85 | Manual test |
| Code Splitting | Yes | ✓ Configured |
| Service Worker | Yes | ✓ Active |
| Compression | Yes | ✓ 65-69% |

**Status:** All automated tests PASSED ✓

For detailed results, see **TEST_RESULTS_SUMMARY.md**
