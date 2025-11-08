# Export Options Modal UI Test

This document describes manual tests for verifying the Export Options Modal displays correctly.

**Requirements:** 4.1, 4.4, 4.5

## Test Setup

1. Start the backend server:
   ```bash
   cd backend
   .\venv\Scripts\activate
   python start.py
   ```

2. Start the frontend development server:
   ```bash
   cd frontend
   npm run dev
   ```

3. Open the application in a browser (typically http://localhost:5173)

## Test Cases

### Test 1: Modal Opens on Export Button Click

**Steps:**
1. Upload a PDF document
2. Click the "Export" button in the toolbar

**Expected Result:**
- Export Options Modal should appear
- Modal should have a semi-transparent overlay
- Modal should be centered on the screen
- Modal should display the title "Export Options"

**Status:** ☐ Pass ☐ Fail

---

### Test 2: Modal Displays Two Export Options

**Steps:**
1. Open the Export Options Modal (see Test 1)
2. Verify the modal content

**Expected Result:**
- Modal should display two buttons:
  1. "Download Normal" with description "Original quality, larger file size"
  2. "Download Compressed" with description "Reduced file size (~40-60% smaller), good quality"
- Both buttons should have appropriate icons
- Both buttons should be clearly visible and styled

**Status:** ☐ Pass ☐ Fail

---

### Test 3: Modal Close Functionality

**Steps:**
1. Open the Export Options Modal
2. Click the "×" close button in the top-right corner

**Expected Result:**
- Modal should close
- User should return to the editor view

**Alternative Test:**
1. Open the Export Options Modal
2. Click outside the modal (on the overlay)

**Expected Result:**
- Modal should close
- User should return to the editor view

**Status:** ☐ Pass ☐ Fail

---

### Test 4: Normal Export Button Functionality

**Steps:**
1. Open the Export Options Modal
2. Click "Download Normal" button

**Expected Result:**
- Modal should close
- Loading spinner should appear with "Exporting PDF..." message
- PDF should download with original quality
- Success toast should appear showing file size
- Filename should be `[original_name]_edited.pdf`

**Status:** ☐ Pass ☐ Fail

---

### Test 5: Compressed Export Button Functionality

**Steps:**
1. Open the Export Options Modal
2. Click "Download Compressed" button

**Expected Result:**
- Modal should close
- Loading spinner should appear with "Exporting PDF..." message
- PDF should download with compressed quality
- Success toast should appear showing file size with "(compressed)" indicator
- Filename should be `[original_name]_edited_compressed.pdf`
- File size should be noticeably smaller than normal export

**Status:** ☐ Pass ☐ Fail

---

### Test 6: Loading State During Export

**Steps:**
1. Open the Export Options Modal
2. Click either export button
3. Observe the UI during export

**Expected Result:**
- Modal should close immediately
- Loading spinner overlay should appear
- "Exporting PDF..." message should be visible
- User should not be able to interact with the editor during export
- Loading state should disappear when export completes

**Status:** ☐ Pass ☐ Fail

---

### Test 7: Buttons Disabled During Export

**Steps:**
1. Open the Export Options Modal
2. Start an export (click either button)
3. Quickly try to click the other button before export completes

**Expected Result:**
- Buttons should be disabled during export
- User should not be able to trigger multiple exports simultaneously

**Status:** ☐ Pass ☐ Fail

---

### Test 8: File Size Display

**Steps:**
1. Export a document using "Download Normal"
2. Note the file size shown in the success toast
3. Export the same document using "Download Compressed"
4. Note the file size shown in the success toast

**Expected Result:**
- Both exports should display file size in MB (e.g., "File size: 2.45 MB")
- Compressed export should show "(compressed)" in the message
- Compressed file size should be at least 40% smaller than normal export
- File sizes should be accurate (verify by checking actual downloaded files)

**Status:** ☐ Pass ☐ Fail

---

### Test 9: Modal Responsiveness

**Steps:**
1. Open the Export Options Modal on desktop
2. Resize browser window to tablet size
3. Resize browser window to mobile size

**Expected Result:**
- Modal should remain centered and readable at all screen sizes
- Buttons should remain accessible and clickable
- Text should not overflow or become unreadable
- Modal should adapt to smaller screens appropriately

**Status:** ☐ Pass ☐ Fail

---

### Test 10: Keyboard Accessibility

**Steps:**
1. Open the Export Options Modal
2. Press Tab key to navigate through elements
3. Press Enter on focused buttons
4. Press Escape key

**Expected Result:**
- Tab key should cycle through: close button, normal export button, compressed export button
- Enter key should activate the focused button
- Escape key should close the modal
- Focus should be visible on all interactive elements

**Status:** ☐ Pass ☐ Fail

---

## Visual Quality Verification

After exporting with both options, manually verify:

1. **Normal Export:**
   - Open the PDF in a PDF viewer
   - Zoom in on text areas
   - Verify text is crisp and clear
   - Check that images/graphics are high quality

2. **Compressed Export:**
   - Open the PDF in a PDF viewer
   - Zoom in on text areas
   - Verify text is still readable and acceptably clear
   - Check that images/graphics maintain good quality
   - Compare side-by-side with normal export
   - Confirm quality is acceptable for typical use cases

**Visual Quality Status:** ☐ Pass ☐ Fail

---

## Test Summary

**Total Tests:** 10 + Visual Quality Check

**Passed:** _____ / 11

**Failed:** _____ / 11

**Notes:**
_Add any additional observations or issues here_

---

## Automated Test Coverage

The following aspects are covered by automated backend tests in `test_export_feature.py`:

- ✅ Export API accepts compression parameter
- ✅ Compression achieves minimum 40% file size reduction
- ✅ Visual quality metrics (PSNR > 30 dB, SSIM > 0.90)
- ✅ ExportRequest model handles compress parameter correctly
- ✅ File size information is available

The manual tests above focus on UI/UX aspects that cannot be easily automated.
