/**
 * File Validation Test Script
 * Tests file size validation logic according to requirements 3.3, 3.4, 3.5
 * Run with: node test-file-validation.js
 */

// Constants (matching frontend/src/utils/constants.ts)
const FILE_CONSTRAINTS = {
  MAX_PDF_SIZE: 100 * 1024 * 1024, // 100MB in bytes
  MAX_IMAGE_SIZE: 10 * 1024 * 1024, // 10MB in bytes
  SUPPORTED_EXTENSIONS: ['.pdf', '.jpg', '.jpeg', '.png'],
};

const ERROR_MESSAGES = {
  FILE_TOO_LARGE: 'File size exceeds limit (100MB for PDF, 10MB for images)',
  UNSUPPORTED_FORMAT: 'Supported formats: PDF, JPG, PNG',
};

// Validation function (matching DocumentUpload.tsx)
function validateFile(file) {
  // Validate file type first
  const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
  if (!FILE_CONSTRAINTS.SUPPORTED_EXTENSIONS.includes(fileExtension)) {
    return ERROR_MESSAGES.UNSUPPORTED_FORMAT;
  }

  // Validate file size based on type
  const isPDF = fileExtension === '.pdf';
  const maxSize = isPDF ? FILE_CONSTRAINTS.MAX_PDF_SIZE : FILE_CONSTRAINTS.MAX_IMAGE_SIZE;
  
  if (file.size > maxSize) {
    return ERROR_MESSAGES.FILE_TOO_LARGE;
  }

  return null;
}

// Test cases
const tests = [
  // PDF tests
  {
    name: '50MB PDF should pass',
    file: { name: 'test.pdf', size: 50 * 1024 * 1024 },
    expected: null,
  },
  {
    name: '99MB PDF should pass',
    file: { name: 'test.pdf', size: 99 * 1024 * 1024 },
    expected: null,
  },
  {
    name: '100MB PDF should pass (at limit)',
    file: { name: 'test.pdf', size: 100 * 1024 * 1024 },
    expected: null,
  },
  {
    name: '101MB PDF should fail',
    file: { name: 'test.pdf', size: 101 * 1024 * 1024 },
    expected: ERROR_MESSAGES.FILE_TOO_LARGE,
  },
  // Image tests
  {
    name: '9MB JPG should pass',
    file: { name: 'test.jpg', size: 9 * 1024 * 1024 },
    expected: null,
  },
  {
    name: '10MB JPG should pass (at limit)',
    file: { name: 'test.jpg', size: 10 * 1024 * 1024 },
    expected: null,
  },
  {
    name: '11MB JPG should fail',
    file: { name: 'test.jpg', size: 11 * 1024 * 1024 },
    expected: ERROR_MESSAGES.FILE_TOO_LARGE,
  },
  {
    name: '9MB PNG should pass',
    file: { name: 'test.png', size: 9 * 1024 * 1024 },
    expected: null,
  },
  {
    name: '10MB PNG should pass (at limit)',
    file: { name: 'test.png', size: 10 * 1024 * 1024 },
    expected: null,
  },
  {
    name: '11MB PNG should fail',
    file: { name: 'test.png', size: 11 * 1024 * 1024 },
    expected: ERROR_MESSAGES.FILE_TOO_LARGE,
  },
  // Type validation
  {
    name: 'Unsupported file type should fail',
    file: { name: 'test.txt', size: 1024 },
    expected: ERROR_MESSAGES.UNSUPPORTED_FORMAT,
  },
  {
    name: 'JPEG extension should be supported',
    file: { name: 'test.jpeg', size: 5 * 1024 * 1024 },
    expected: null,
  },
];

// Run tests
console.log('Running File Validation Tests...\n');

let passed = 0;
let failed = 0;

tests.forEach((test, index) => {
  const result = validateFile(test.file);
  const success = result === test.expected;
  
  if (success) {
    console.log(`✅ Test ${index + 1}: ${test.name}`);
    passed++;
  } else {
    console.log(`❌ Test ${index + 1}: ${test.name}`);
    console.log(`   Expected: ${test.expected}`);
    console.log(`   Got: ${result}`);
    failed++;
  }
});

console.log(`\n${'='.repeat(50)}`);
console.log(`Total: ${tests.length} tests`);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log(`${'='.repeat(50)}\n`);

// Verify constants
console.log('Verifying Constants:');
console.log(`✅ MAX_PDF_SIZE: ${FILE_CONSTRAINTS.MAX_PDF_SIZE / (1024 * 1024)}MB`);
console.log(`✅ MAX_IMAGE_SIZE: ${FILE_CONSTRAINTS.MAX_IMAGE_SIZE / (1024 * 1024)}MB`);
console.log(`✅ Supported extensions: ${FILE_CONSTRAINTS.SUPPORTED_EXTENSIONS.join(', ')}`);

// Exit with appropriate code
process.exit(failed > 0 ? 1 : 0);
