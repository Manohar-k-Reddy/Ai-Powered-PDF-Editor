# Large File Upload Testing Guide

This guide provides instructions for testing the direct file upload feature with large files according to requirements 3.3, 3.4, and 3.5.

## Prerequisites

1. Backend deployed to Azure Container Apps
2. Frontend deployed to Vercel with `VITE_API_URL` environment variable set
3. Backend CORS configured to allow frontend origin

## Test Cases

### Test Case 1: 50MB PDF Upload (Should Succeed)

**Expected Result:** ✅ File uploads successfully

**Steps:**
1. Create a 50MB PDF file:
   ```bash
   # On Linux/Mac
   dd if=/dev/zero of=test-50mb.pdf bs=1M count=50
   
   # On Windows (PowerShell)
   fsutil file createnew test-50mb.pdf 52428800
   ```
2. Open the application in browser
3. Upload the 50MB PDF file
4. Verify:
   - Upload progress bar shows
   - Upload completes successfully
   - Document pages are displayed
   - No errors in browser console

### Test Case 2: 99MB PDF Upload (Should Succeed)

**Expected Result:** ✅ File uploads successfully

**Steps:**
1. Create a 99MB PDF file:
   ```bash
   # On Linux/Mac
   dd if=/dev/zero of=test-99mb.pdf bs=1M count=99
   
   # On Windows (PowerShell)
   fsutil file createnew test-99mb.pdf 103809024
   ```
2. Upload the 99MB PDF file
3. Verify successful upload and processing

### Test Case 3: 101MB PDF Upload (Should Fail with HTTP 413)

**Expected Result:** ❌ Upload rejected with error message

**Steps:**
1. Create a 101MB PDF file:
   ```bash
   # On Linux/Mac
   dd if=/dev/zero of=test-101mb.pdf bs=1M count=101
   
   # On Windows (PowerShell)
   fsutil file createnew test-101mb.pdf 105906176
   ```
2. Attempt to upload the 101MB PDF file
3. Verify:
   - Frontend validation catches the error immediately
   - Error message: "File size exceeds limit (100MB for PDF, 10MB for images)"
   - No network request is made (check Network tab)

### Test Case 4: 9MB Image Upload (Should Succeed)

**Expected Result:** ✅ File uploads successfully

**Steps:**
1. Create a 9MB JPG file:
   ```bash
   # On Linux/Mac
   dd if=/dev/zero of=test-9mb.jpg bs=1M count=9
   
   # On Windows (PowerShell)
   fsutil file createnew test-9mb.jpg 9437184
   ```
2. Upload the 9MB JPG file
3. Verify successful upload and processing

### Test Case 5: 11MB Image Upload (Should Fail with HTTP 413)

**Expected Result:** ❌ Upload rejected with error message

**Steps:**
1. Create an 11MB JPG file:
   ```bash
   # On Linux/Mac
   dd if=/dev/zero of=test-11mb.jpg bs=1M count=11
   
   # On Windows (PowerShell)
   fsutil file createnew test-11mb.jpg 11534336
   ```
2. Attempt to upload the 11MB JPG file
3. Verify:
   - Frontend validation catches the error immediately
   - Error message: "File size exceeds limit (100MB for PDF, 10MB for images)"
   - No network request is made

## Automated Tests

Run the automated validation tests:

```bash
cd frontend
npm test -- fileValidation.test.ts
```

## Backend Validation

The backend should also validate file sizes and return appropriate HTTP status codes:

- **HTTP 413 (Payload Too Large):** File exceeds size limit
- **HTTP 415 (Unsupported Media Type):** Invalid file type or MIME mismatch

## Network Inspection

Use browser DevTools to verify:

1. **Request URL:** Should go directly to backend (e.g., `https://scanscribe-container.gentlehill-d5a78030.southindia.azurecontainerapps.io/api/upload`)
2. **Request Method:** POST
3. **Content-Type:** multipart/form-data
4. **No Vercel Proxy:** URL should NOT contain `/api/upload` on Vercel domain

## Troubleshooting

### Upload Fails with CORS Error

**Solution:** Verify backend CORS configuration includes frontend origin:
```python
allowed_origins = ['https://scanscribe.vercel.app', 'https://scanscribe.app']
```

### Upload Fails with 404 Error

**Solution:** Verify `VITE_API_URL` environment variable is set correctly in Vercel dashboard.

### Large Files Timeout

**Solution:** 
- Check backend timeout settings (should be > 120 seconds)
- Verify Azure Container Apps has sufficient resources
- Check network connection speed

## Success Criteria

All test cases pass with expected results:
- ✅ 50MB PDF uploads successfully
- ✅ 99MB PDF uploads successfully
- ❌ 101MB PDF rejected with clear error
- ✅ 9MB image uploads successfully
- ❌ 11MB image rejected with clear error
- ✅ Requests go directly to backend (no Vercel proxy)
- ✅ No CORS errors in browser console
