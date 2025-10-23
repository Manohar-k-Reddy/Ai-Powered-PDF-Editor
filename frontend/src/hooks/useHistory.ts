import { useState, useCallback } from 'react';
import { HistoryEntry, HistoryActionType } from '../types/editor';
import { Stroke, TextElement } from '../types/document';

const MAX_HISTORY_SIZE = 20;

export interface EditorSnapshot {
  strokes: Stroke[];
  textElements: TextElement[];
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
    setHistory((prevHistory) => {
      // Remove any "future" history if we're not at the end
      const newHistory = prevHistory.slice(0, historyIndex + 1);
      
      // Add new entry
      const entry: HistoryEntry = {
        type,
        data,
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
    
    // Store current state snapshot
    setSnapshots((prevSnapshots) => {
      const newSnapshots = prevSnapshots.slice(0, historyIndex + 2);
      newSnapshots.push(data.snapshot);
      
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
    
    const newIndex = historyIndex - 1;
    setHistoryIndex(newIndex);
    
    // Return the snapshot before the current action
    return snapshots[newIndex + 1] || snapshots[0];
  }, [canUndo, historyIndex, snapshots]);

  /**
   * Redo the previously undone action
   * Returns the next state snapshot or null if can't redo
   */
  const redo = useCallback((): EditorSnapshot | null => {
    if (!canRedo) return null;
    
    const newIndex = historyIndex + 1;
    setHistoryIndex(newIndex);
    
    // Return the snapshot after the redo
    return snapshots[newIndex + 1];
  }, [canRedo, historyIndex, snapshots]);

  /**
   * Clear all history (used when switching pages)
   */
  const clearHistory = useCallback(() => {
    setHistory([]);
    setHistoryIndex(-1);
    setSnapshots([]);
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
  };
};
