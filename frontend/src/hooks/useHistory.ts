import { useState, useCallback } from 'react';
import { HistoryEntry, HistoryActionType, InpaintedPatch } from '../types/editor';
import { Stroke, TextElement } from '../types/document';

const MAX_HISTORY_SIZE = 20;

export interface EditorSnapshot {
  strokes: Stroke[];
  textElements: TextElement[];
  patches?: InpaintedPatch[]; // Optional: inpainted patches for cumulative inpainting
}

export interface UseHistoryReturn {
  history: HistoryEntry[];
  historyIndex: number;
  canUndo: boolean;
  canRedo: boolean;
  addHistoryEntry: (type: HistoryActionType, data: any) => void;
  undo: () => EditorSnapshot | null;
  redo: () => EditorSnapshot | null;
  clearHistory: () => void;
  setInitialState: (snapshot: EditorSnapshot) => void;
  restoreHistory: (historyStack: HistoryEntry[], index: number, snapshotData: EditorSnapshot[]) => void;
}

/**
 * Custom hook for managing editor history with undo/redo functionality
 * Maintains a stack of up to 20 actions and tracks current position
 */
export const useHistory = (): UseHistoryReturn => {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [snapshots, setSnapshots] = useState<EditorSnapshot[]>([]);

  const canUndo = historyIndex >= 0;
  const canRedo = historyIndex < history.length - 1;

  /**
   * Set the initial state (used when page loads)
   */
  const setInitialState = useCallback((snapshot: EditorSnapshot) => {
    setSnapshots([snapshot]);
    setHistory([]);
    setHistoryIndex(-1);
  }, []);

  /**
   * Add a new history entry and snapshot
   * Truncates future history if we're not at the end
   * Maintains maximum history size of 20 entries
   */
  const addHistoryEntry = useCallback((type: HistoryActionType, data: any) => {
    // Validate snapshot data before adding to history
    if (!data.snapshot) {
      console.error('Invalid history entry: missing snapshot', { type, data });
      return;
    }
    
    if (!Array.isArray(data.snapshot.strokes)) {
      console.error('Invalid history entry: snapshot.strokes must be an array', { type, data });
      return;
    }
    
    if (!Array.isArray(data.snapshot.textElements)) {
      console.error('Invalid history entry: snapshot.textElements must be an array', { type, data });
      return;
    }
    
    // Deep clone snapshot data to prevent reference issues
    const clonedSnapshot: EditorSnapshot = {
      strokes: JSON.parse(JSON.stringify(data.snapshot.strokes)),
      textElements: JSON.parse(JSON.stringify(data.snapshot.textElements)),
      patches: data.snapshot.patches ? JSON.parse(JSON.stringify(data.snapshot.patches)) : undefined,
    };
    
    setHistory((prevHistory) => {
      // Remove any "future" history if we're not at the end
      const newHistory = prevHistory.slice(0, historyIndex + 1);
      
      // Add new entry with cloned data
      const entry: HistoryEntry = {
        type,
        data: {
          ...data,
          snapshot: clonedSnapshot,
        },
        timestamp: Date.now(),
      };
      
      newHistory.push(entry);
      
      // Maintain max size
      if (newHistory.length > MAX_HISTORY_SIZE) {
        newHistory.shift();
        // Also remove oldest snapshot
        setSnapshots((prev) => prev.slice(1));
        return newHistory;
      }
      
      return newHistory;
    });
    
    setHistoryIndex((prev) => {
      const newIndex = prev + 1;
      return newIndex >= MAX_HISTORY_SIZE ? MAX_HISTORY_SIZE - 1 : newIndex;
    });
    
    // Store current state snapshot (already cloned)
    setSnapshots((prevSnapshots) => {
      const newSnapshots = prevSnapshots.slice(0, historyIndex + 2);
      newSnapshots.push(clonedSnapshot);
      
      // Maintain max size
      if (newSnapshots.length > MAX_HISTORY_SIZE + 1) {
        newSnapshots.shift();
      }
      
      return newSnapshots;
    });
  }, [historyIndex]);

  /**
   * Undo the last action
   * Returns the previous state snapshot or null if can't undo
   */
  const undo = useCallback((): EditorSnapshot | null => {
    if (!canUndo) return null;
    
    // Handle edge case: empty history
    if (history.length === 0 || snapshots.length === 0) {
      return null;
    }
    
    const newIndex = historyIndex - 1;
    setHistoryIndex(newIndex);
    
    // Return the snapshot at the new index position
    // If newIndex is -1 (before first action), return initial state (snapshot[0])
    // Otherwise return the snapshot after the action at newIndex
    const snapshotIndex = newIndex + 1;
    
    if (snapshotIndex < 0 || snapshotIndex >= snapshots.length) {
      // Edge case: return first snapshot if out of bounds
      return snapshots[0] || null;
    }
    
    // Deep clone to prevent reference issues
    return JSON.parse(JSON.stringify(snapshots[snapshotIndex]));
  }, [canUndo, historyIndex, snapshots, history.length]);

  /**
   * Redo the previously undone action
   * Returns the next state snapshot or null if can't redo
   */
  const redo = useCallback((): EditorSnapshot | null => {
    if (!canRedo) return null;
    
    // Handle edge case: at end of history
    if (historyIndex >= history.length - 1) {
      return null;
    }
    
    const newIndex = historyIndex + 1;
    setHistoryIndex(newIndex);
    
    // Return the snapshot after the action at newIndex
    const snapshotIndex = newIndex + 1;
    
    if (snapshotIndex < 0 || snapshotIndex >= snapshots.length) {
      // Edge case: return last snapshot if out of bounds
      return snapshots[snapshots.length - 1] || null;
    }
    
    // Deep clone to prevent reference issues
    return JSON.parse(JSON.stringify(snapshots[snapshotIndex]));
  }, [canRedo, historyIndex, snapshots, history.length]);

  /**
   * Clear all history (used when switching pages)
   */
  const clearHistory = useCallback(() => {
    setHistory([]);
    setHistoryIndex(-1);
    setSnapshots([]);
  }, []);

  /**
   * Restore history from saved state (used when returning to a page)
   */
  const restoreHistory = useCallback((historyStack: HistoryEntry[], index: number, snapshotData: EditorSnapshot[]) => {
    setHistory(historyStack);
    setHistoryIndex(index);
    setSnapshots(snapshotData);
  }, []);

  return {
    history,
    historyIndex,
    canUndo,
    canRedo,
    addHistoryEntry,
    undo,
    redo,
    clearHistory,
    setInitialState,
    restoreHistory,
  };
};
