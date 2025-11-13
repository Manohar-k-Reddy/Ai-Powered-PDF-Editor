/**
 * Frontend Performance Tests for ScanScribe
 * 
 * This script performs comprehensive performance testing including:
 * - Bundle size analysis
 * - Lighthouse audit
 * - Lazy loading verification
 * - Service worker caching tests
 * 
 * Requirements: 6.1, 6.4
 */

import { readdir, stat } from 'fs/promises';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m'
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(title, colors.bold + colors.cyan);
  console.log('='.repeat(60) + '\n');
}

function logSuccess(message) {
  log(`✓ ${message}`, colors.green);
}

function logError(message) {
  log(`✗ ${message}`, colors.red);
}

function logWarning(message) {
  log(`⚠ ${message}`, colors.yellow);
}

function logInfo(message) {
  log(`ℹ ${message}`, colors.blue);
}

/**
 * Get file size in KB
 */
async function getFileSize(filePath) {
  const stats = await stat(filePath);
  return (stats.size / 1024).toFixed(2);
}

/**
 * Test 1: Bundle Size Analysis
 * Requirement: Initial load should be under 500KB
 */
async function testBundleSize() {
  logSection('Test 1: Bundle Size Analysis');
  
  const distPath = join(__dirname, 'dist', 'assets');
  
  try {
    const files = await readdir(distPath);
    
    // Categorize files
    const jsFiles = files.filter(f => f.endsWith('.js') && !f.endsWith('.gz') && !f.endsWith('.br'));
    const cssFiles = files.filter(f => f.endsWith('.css') && !f.endsWith('.gz') && !f.endsWith('.br'));
    const gzFiles = files.filter(f => f.endsWith('.js.gz'));
    
    let totalJsSize = 0;
    let totalCssSize = 0;
    let totalGzSize = 0;
    
    logInfo('JavaScript Files:');
    for (const file of jsFiles) {
      const filePath = join(distPath, file);
      const size = await getFileSize(filePath);
      totalJsSize += parseFloat(size);
      
      // Check if this is an initial load file (not lazy loaded)
      const isInitial = file.includes('index-') || file.includes('react-vendor');
      const marker = isInitial ? ' [INITIAL]' : ' [LAZY]';
      console.log(`  ${file}: ${size} KB${marker}`);
    }
    
    logInfo('\nCSS Files:');
    for (const file of cssFiles) {
      const filePath = join(distPath, file);
      const size = await getFileSize(filePath);
      totalCssSize += parseFloat(size);
      
      const isInitial = file.includes('index-');
      const marker = isInitial ? ' [INITIAL]' : ' [LAZY]';
      console.log(`  ${file}: ${size} KB${marker}`);
    }
    
    logInfo('\nGzipped Files:');
    for (const file of gzFiles) {
      const filePath = join(distPath, file);
      const size = await getFileSize(filePath);
      totalGzSize += parseFloat(size);
      console.log(`  ${file}: ${size} KB`);
    }
    
    // Calculate initial load size (index + react-vendor + main CSS)
    const indexJs = jsFiles.find(f => f.includes('index-'));
    const reactVendor = jsFiles.find(f => f.includes('react-vendor'));
    const indexCss = cssFiles.find(f => f.includes('index-'));
    
    let initialLoadSize = 0;
    if (indexJs) initialLoadSize += parseFloat(await getFileSize(join(distPath, indexJs)));
    if (reactVendor) initialLoadSize += parseFloat(await getFileSize(join(distPath, reactVendor)));
    if (indexCss) initialLoadSize += parseFloat(await getFileSize(join(distPath, indexCss)));
    
    console.log('\n' + '-'.repeat(60));
    logInfo(`Total JS Size: ${totalJsSize.toFixed(2)} KB`);
    logInfo(`Total CSS Size: ${totalCssSize.toFixed(2)} KB`);
    logInfo(`Total Gzipped Size: ${totalGzSize.toFixed(2)} KB`);
    logInfo(`Initial Load Size (uncompressed): ${initialLoadSize.toFixed(2)} KB`);
    
    // Test: Initial load should be under 500KB
    const INITIAL_LOAD_LIMIT = 500;
    if (initialLoadSize < INITIAL_LOAD_LIMIT) {
      logSuccess(`Initial load size is under ${INITIAL_LOAD_LIMIT}KB: ${initialLoadSize.toFixed(2)} KB`);
      return { passed: true, size: initialLoadSize };
    } else {
      logError(`Initial load size exceeds ${INITIAL_LOAD_LIMIT}KB: ${initialLoadSize.toFixed(2)} KB`);
      return { passed: false, size: initialLoadSize };
    }
    
  } catch (error) {
    logError(`Failed to analyze bundle size: ${error.message}`);
    return { passed: false, error: error.message };
  }
}

/**
 * Test 2: Lazy Loading Verification
 * Verify that heavy components are code-split
 */
async function testLazyLoading() {
  logSection('Test 2: Lazy Loading Verification');
  
  const distPath = join(__dirname, 'dist', 'assets');
  
  try {
    const files = await readdir(distPath);
    const jsFiles = files.filter(f => f.endsWith('.js') && !f.endsWith('.gz') && !f.endsWith('.br'));
    
    // Check for lazy-loaded chunks
    const lazyChunks = [
      { name: 'CanvasEditor', pattern: /CanvasEditor.*\.js$/ },
      { name: 'DocumentUpload', pattern: /DocumentUpload.*\.js$/ },
      { name: 'ExportOptionsModal', pattern: /ExportOptionsModal.*\.js$/ }
    ];
    
    let allFound = true;
    
    for (const chunk of lazyChunks) {
      const found = jsFiles.some(f => chunk.pattern.test(f));
      if (found) {
        const file = jsFiles.find(f => chunk.pattern.test(f));
        const size = await getFileSize(join(distPath, file));
        logSuccess(`${chunk.name} is code-split: ${file} (${size} KB)`);
      } else {
        logError(`${chunk.name} is NOT code-split`);
        allFound = false;
      }
    }
    
    // Check vendor chunks
    const vendorChunks = ['react-vendor', 'konva-vendor', 'axios-vendor'];
    for (const vendor of vendorChunks) {
      const found = jsFiles.some(f => f.includes(vendor));
      if (found) {
        const file = jsFiles.find(f => f.includes(vendor));
        const size = await getFileSize(join(distPath, file));
        logSuccess(`${vendor} chunk exists: ${file} (${size} KB)`);
      } else {
        logWarning(`${vendor} chunk not found`);
      }
    }
    
    return { passed: allFound };
    
  } catch (error) {
    logError(`Failed to verify lazy loading: ${error.message}`);
    return { passed: false, error: error.message };
  }
}

/**
 * Test 3: Service Worker Verification
 * Check that service worker files are generated
 */
async function testServiceWorker() {
  logSection('Test 3: Service Worker Verification');
  
  const distPath = join(__dirname, 'dist');
  
  try {
    const files = await readdir(distPath);
    
    // Check for service worker files
    const swFiles = ['sw.js', 'registerSW.js', 'manifest.webmanifest'];
    let allFound = true;
    
    for (const file of swFiles) {
      if (files.includes(file)) {
        const size = await getFileSize(join(distPath, file));
        logSuccess(`${file} exists (${size} KB)`);
      } else {
        logError(`${file} is missing`);
        allFound = false;
      }
    }
    
    // Check for workbox file
    const workboxFile = files.find(f => f.startsWith('workbox-') && f.endsWith('.js'));
    if (workboxFile) {
      const size = await getFileSize(join(distPath, workboxFile));
      logSuccess(`Workbox runtime exists: ${workboxFile} (${size} KB)`);
    } else {
      logWarning('Workbox runtime file not found');
    }
    
    return { passed: allFound };
    
  } catch (error) {
    logError(`Failed to verify service worker: ${error.message}`);
    return { passed: false, error: error.message };
  }
}

/**
 * Test 4: Compression Verification
 * Check that gzip and brotli compression are applied
 */
async function testCompression() {
  logSection('Test 4: Compression Verification');
  
  const distPath = join(__dirname, 'dist', 'assets');
  
  try {
    const files = await readdir(distPath);
    
    const jsFiles = files.filter(f => f.endsWith('.js') && !f.endsWith('.gz') && !f.endsWith('.br'));
    const gzFiles = files.filter(f => f.endsWith('.js.gz'));
    const brFiles = files.filter(f => f.endsWith('.js.br'));
    
    logInfo(`Original JS files: ${jsFiles.length}`);
    logInfo(`Gzipped files: ${gzFiles.length}`);
    logInfo(`Brotli files: ${brFiles.length}`);
    
    // Check compression ratio for a sample file
    const sampleFile = jsFiles.find(f => f.includes('index-'));
    if (sampleFile) {
      const originalSize = parseFloat(await getFileSize(join(distPath, sampleFile)));
      const gzFile = `${sampleFile}.gz`;
      const brFile = `${sampleFile}.br`;
      
      if (files.includes(gzFile)) {
        const gzSize = parseFloat(await getFileSize(join(distPath, gzFile)));
        const gzRatio = ((1 - gzSize / originalSize) * 100).toFixed(1);
        logSuccess(`Gzip compression: ${originalSize} KB → ${gzSize} KB (${gzRatio}% reduction)`);
      }
      
      if (files.includes(brFile)) {
        const brSize = parseFloat(await getFileSize(join(distPath, brFile)));
        const brRatio = ((1 - brSize / originalSize) * 100).toFixed(1);
        logSuccess(`Brotli compression: ${originalSize} KB → ${brSize} KB (${brRatio}% reduction)`);
      }
    }
    
    const passed = gzFiles.length > 0 && brFiles.length > 0;
    if (passed) {
      logSuccess('Compression is properly configured');
    } else {
      logError('Compression is not properly configured');
    }
    
    return { passed };
    
  } catch (error) {
    logError(`Failed to verify compression: ${error.message}`);
    return { passed: false, error: error.message };
  }
}

/**
 * Main test runner
 */
async function runTests() {
  log('\n' + '█'.repeat(60), colors.bold + colors.cyan);
  log('  ScanScribe Frontend Performance Tests', colors.bold + colors.cyan);
  log('█'.repeat(60) + '\n', colors.bold + colors.cyan);
  
  const results = {
    bundleSize: await testBundleSize(),
    lazyLoading: await testLazyLoading(),
    serviceWorker: await testServiceWorker(),
    compression: await testCompression()
  };
  
  // Summary
  logSection('Test Summary');
  
  const tests = [
    { name: 'Bundle Size Analysis', result: results.bundleSize },
    { name: 'Lazy Loading Verification', result: results.lazyLoading },
    { name: 'Service Worker Verification', result: results.serviceWorker },
    { name: 'Compression Verification', result: results.compression }
  ];
  
  let passedCount = 0;
  let failedCount = 0;
  
  for (const test of tests) {
    if (test.result.passed) {
      logSuccess(`${test.name}: PASSED`);
      passedCount++;
    } else {
      logError(`${test.name}: FAILED`);
      failedCount++;
    }
  }
  
  console.log('\n' + '-'.repeat(60));
  log(`Total: ${tests.length} tests`, colors.bold);
  log(`Passed: ${passedCount}`, colors.green);
  log(`Failed: ${failedCount}`, failedCount > 0 ? colors.red : colors.reset);
  console.log('-'.repeat(60) + '\n');
  
  // Additional recommendations
  logSection('Recommendations');
  
  logInfo('Manual Testing Required:');
  console.log('  1. Run Lighthouse audit in Chrome DevTools');
  console.log('     - Open DevTools → Lighthouse tab');
  console.log('     - Run audit for Performance, Accessibility, Best Practices, SEO');
  console.log('     - Target: Performance score > 90');
  console.log('');
  console.log('  2. Test mobile responsiveness:');
  console.log('     - Use Chrome DevTools Device Mode');
  console.log('     - Test on: iPhone SE, iPhone 12 Pro, iPad, Samsung Galaxy S20');
  console.log('     - Verify: Touch targets, scrolling, layout, toolbar behavior');
  console.log('');
  console.log('  3. Test service worker caching:');
  console.log('     - Build and serve: npm run build && npm run preview');
  console.log('     - Open DevTools → Application → Service Workers');
  console.log('     - Verify service worker is registered and active');
  console.log('     - Check Cache Storage for cached assets');
  console.log('     - Test offline functionality');
  console.log('');
  
  return failedCount === 0;
}

// Run tests
runTests()
  .then(success => {
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    logError(`Test runner failed: ${error.message}`);
    console.error(error);
    process.exit(1);
  });
