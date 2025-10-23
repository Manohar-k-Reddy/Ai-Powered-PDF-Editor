// Editor state and history types

export type ToolType = 'erase' | 'text' | 'select';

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
