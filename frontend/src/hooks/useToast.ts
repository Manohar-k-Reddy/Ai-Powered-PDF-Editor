import { useState, useCallback } from 'react';
import { ToastMessage } from '../components/ToastContainer';
import { ToastType } from '../components/Toast';

let toastIdCounter = 0;

export const useToast = () => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (
      message: string,
      type: ToastType = 'info',
      autoDismiss: boolean = true,
      autoDismissDelay: number = 5000
    ) => {
      const id = `toast-${++toastIdCounter}`;
      const newToast: ToastMessage = {
        id,
        message,
        type,
        autoDismiss,
        autoDismissDelay,
      };

      setToasts((prev) => [...prev, newToast]);
      return id;
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const showError = useCallback(
    (message: string, autoDismiss: boolean = true) => {
      return showToast(message, 'error', autoDismiss, 5000);
    },
    [showToast]
  );

  const showSuccess = useCallback(
    (message: string, autoDismiss: boolean = true) => {
      return showToast(message, 'success', autoDismiss, 3000);
    },
    [showToast]
  );

  const showWarning = useCallback(
    (message: string, autoDismiss: boolean = true) => {
      return showToast(message, 'warning', autoDismiss, 4000);
    },
    [showToast]
  );

  const showInfo = useCallback(
    (message: string, autoDismiss: boolean = true) => {
      return showToast(message, 'info', autoDismiss, 3000);
    },
    [showToast]
  );

  const clearAllToasts = useCallback(() => {
    setToasts([]);
  }, []);

  return {
    toasts,
    showToast,
    showError,
    showSuccess,
    showWarning,
    showInfo,
    dismissToast,
    clearAllToasts,
  };
};
