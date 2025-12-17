// Core document and page data models

export interface Document {
  id: string;
  sessionId: string;
  filename: string;
  pageCount: number;
  pages: Page[];
  uploadedAt: Date;
}

export interface Page {
  pageNumber: number;
  imageUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  eraseMask?: EraseMask;
  textElements: TextElement[];
  isModified: boolean;
  isScanned?: boolean;
}

export interface EraseMask {
  strokes: Stroke[];
  maskImageData?: string; // base64
}

export interface Stroke {
  id: string;
  points: number[]; // [x1, y1, x2, y2, ...]
  brushSize: number;
  timestamp: number;
}

export interface TextElement {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  color: string;
  rotation: number;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  align?: 'left' | 'center' | 'right';
  opacity?: number;
  blurRadius?: number;
  realisticMode?: boolean;
  grainIntensity?: number; // V3.0: Controls the "rubber stamp" grain effect (0-1)
}
