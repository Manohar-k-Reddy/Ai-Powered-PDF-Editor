// Editor state and history types

export type ToolType = 'hand' | 'erase' | 'text' | 'select';

export interface EditorState {
  currentTool: ToolType;
  brushSize: number;
  zoom: number;
  panOffset: { x: number; y: number };
  history: HistoryEntry[];
  historyIndex: number;
  selectedTextId?: string;
  textFormatting: TextFormatting;
}

export interface TextFormatting {
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  align?: 'left' | 'center' | 'right';
  opacity?: number;
  blurRadius?: number;
  realisticMode?: boolean;
}

export type HistoryActionType = 'erase' | 'text' | 'delete' | 'move' | 'format';

export interface HistoryEntry {
  type: HistoryActionType;
  data: any;
  timestamp: number;
}

export interface ErrorState {
  type: 'upload' | 'network' | 'processing' | 'validation';
  message: string;
  dismissible: boolean;
  retryable: boolean;
}

export interface InpaintingOperation {
  id: string;
  timestamp: number;
  originalImageUrl: string;
  resultImageUrl: string;
  maskData: string;
}

export interface InpaintedPatch {
  id: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  timestamp: number;
}

export interface PageState {
  pageNumber: number;
  imageUrl: string;
  textElements: any[]; // Will use TextElement from document types
  strokes: any[]; // Will use Stroke from document types
  inpaintingHistory: InpaintingOperation[];
  inpaintedPatches?: InpaintedPatch[]; // New: patch-based rendering
  patchImages?: Array<{ id: string; url: string }>; // New: serializable patch images
  historyStack: HistoryEntry[];
  historyIndex: number;
}
