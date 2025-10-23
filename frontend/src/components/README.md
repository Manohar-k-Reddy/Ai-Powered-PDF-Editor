# DocumentUpload Component

## Overview
The DocumentUpload component provides a user-friendly interface for uploading PDF, JPG, and PNG files to the ScanScribe editor.

## Features
- **Drag-and-Drop Support**: Users can drag files directly onto the upload zone
- **File Browser**: Click to browse and select files from the file system
- **Client-Side Validation**: 
  - File type validation (PDF, JPG, PNG only)
  - File size validation (10MB per page limit)
- **Upload Progress**: Real-time progress indicator during file upload
- **Error Display**: Clear error messages for validation failures and upload errors
- **Confirmation Messages**: Success notification displayed within 2 seconds of upload completion

## Requirements Satisfied
- **1.1**: Accept PDF files up to 10MB per page
- **1.2**: Accept JPG files up to 10MB
- **1.3**: Accept PNG files up to 10MB
- **1.4**: Convert PDF pages to PNG at 300 DPI (handled by backend)
- **1.5**: Display confirmation within 2 seconds
- **14.1**: Display error messages for upload failures
- **14.2**: Display file size limit messages
- **14.4**: Display unsupported format messages

## Usage

```tsx
import DocumentUpload from './components/DocumentUpload';

function App() {
  const handleUploadComplete = (sessionId, documentId, pages) => {
    console.log('Upload complete:', { sessionId, documentId, pages });
  };

  const handleError = (error) => {
    console.error('Upload error:', error);
  };

  return (
    <DocumentUpload 
      onUploadComplete={handleUploadComplete}
      onError={handleError}
    />
  );
}
```

## Props

### `onUploadComplete`
- **Type**: `(sessionId: string, documentId: string, pages: PageInfo[]) => void`
- **Description**: Callback function called when file upload and processing completes successfully

### `onError`
- **Type**: `(error: string) => void`
- **Description**: Callback function called when an error occurs during validation or upload

## Implementation Details

### File Validation
The component validates files on the client side before uploading:
1. Checks file extension against allowed types (.pdf, .jpg, .jpeg, .png)
2. Verifies file size doesn't exceed 10MB limit
3. Displays appropriate error messages for validation failures

### Upload Process
1. User selects or drops a file
2. Client-side validation runs
3. If valid, file is uploaded via XMLHttpRequest to `/api/upload`
4. Progress is tracked and displayed
5. On success, `onUploadComplete` callback is invoked with response data
6. On error, `onError` callback is invoked with error message

### API Integration
The component sends a POST request to `/api/upload` with:
- **Content-Type**: `multipart/form-data`
- **Body**: FormData containing the file

Expected response format:
```json
{
  "session_id": "uuid",
  "document_id": "uuid",
  "pages": [
    {
      "pageNumber": 1,
      "imageUrl": "/api/pages/{document_id}/1",
      "thumbnailUrl": "/api/thumbnails/{document_id}/1",
      "width": 2480,
      "height": 3508
    }
  ]
}
```

## Styling
The component uses CSS modules defined in `DocumentUpload.css` with:
- Responsive design
- Smooth animations and transitions
- Visual feedback for drag-and-drop states
- Accessible color contrast
- Loading spinner animation

## Future Enhancements
- Support for multiple file uploads
- Drag-and-drop file preview before upload
- Resume interrupted uploads
- Compress large files before upload
