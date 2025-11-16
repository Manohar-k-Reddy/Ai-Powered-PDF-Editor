# Product Overview

ScanScribe is an AI-powered web-based editor for erasing unwanted content from scanned PDF documents and adding new text with handwritten-style fonts.

## Core Features

- Upload PDF, JPG, or PNG documents
- AI-powered content removal using LaMa inpainting model
- Add text with handwritten-style fonts
- Multi-page document support
- Zoom and pan canvas manipulation
- Undo/redo functionality
- Export edited documents as PDF

## Target Use Case

Editing scanned documents by removing unwanted content and adding new text that blends naturally with the original document style.

## Deployment Architecture

- **Frontend**: Vercel (static hosting with CDN)
- **Backend**: Azure Container Apps (containerized FastAPI service)
- **Storage**: Azure Files for session storage
- **Monitoring**: Azure Monitor for logs and metrics
