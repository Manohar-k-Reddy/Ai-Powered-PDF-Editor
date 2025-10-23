import React, { createContext, useContext, useState, ReactNode } from 'react';
import { Document } from '../types';
import { useToast } from '../hooks/useToast';
import ToastContainer from '../components/ToastContainer';

interface AppContextType {
  document: Document | null;
  setDocument: (document: Document | null) => void;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  showConfirmation: (message: string) => void;
  showError: (message: string) => void;
  showWarning: (message: string) => void;
  showInfo: (message: string) => void;
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;
  loadingMessage: string;
  setLoadingMessage: (message: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
};

interface AppProviderProps {
  children: ReactNode;
}

export const AppProvider: React.FC<AppProviderProps> = ({ children }) => {
  const [document, setDocument] = useState<Document | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  
  const { toasts, showError: showErrorToast, showSuccess, showWarning: showWarningToast, showInfo: showInfoToast, dismissToast } = useToast();

  const showConfirmation = (message: string) => {
    showSuccess(message);
  };

  const showError = (message: string) => {
    showErrorToast(message);
  };

  const showWarning = (message: string) => {
    showWarningToast(message);
  };

  const showInfo = (message: string) => {
    showInfoToast(message);
  };

  return (
    <AppContext.Provider
      value={{
        document,
        setDocument,
        currentPage,
        setCurrentPage,
        showConfirmation,
        showError,
        showWarning,
        showInfo,
        isLoading,
        setIsLoading,
        loadingMessage,
        setLoadingMessage,
      }}
    >
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </AppContext.Provider>
  );
};
