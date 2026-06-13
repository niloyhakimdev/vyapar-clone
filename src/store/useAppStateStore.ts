import { create } from 'zustand';

export type ToastKind = 'success' | 'error' | 'info';

type ToastState = {
  kind: ToastKind;
  message: string;
} | null;

type AppStateStore = {
  isBootstrapping: boolean;
  globalLoading: boolean;
  lastError: string | null;
  toast: ToastState;
  setBootstrapping: (value: boolean) => void;
  setGlobalLoading: (value: boolean) => void;
  setError: (message: string | null) => void;
  showToast: (kind: ToastKind, message: string) => void;
  clearToast: () => void;
};

export const useAppStateStore = create<AppStateStore>((set) => ({
  isBootstrapping: true,
  globalLoading: false,
  lastError: null,
  toast: null,
  setBootstrapping: (value) => set({ isBootstrapping: value }),
  setGlobalLoading: (value) => set({ globalLoading: value }),
  setError: (message) => set({ lastError: message }),
  showToast: (kind, message) => set({ toast: { kind, message } }),
  clearToast: () => set({ toast: null }),
}));
