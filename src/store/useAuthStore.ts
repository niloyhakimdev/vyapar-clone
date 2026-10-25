import { create } from 'zustand';
import { loginWithGoogle, loginWithPin, logoutSession, registerLocalBusiness, restoreAuthSession, GoogleUserInput } from '../services/AuthService';
import { useAppStateStore } from './useAppStateStore';
import { useSettingsStore } from './useSettingsStore';

interface AuthState {
  isLoggedIn: boolean;
  isLoading: boolean;
  error: string | null;
  userId: string | null;
  companyId: string | null;
  roleId: string | null;
  businessName: string | null;
  phoneNumber: string | null;
  hydrate: () => Promise<void>;
  login: (pin: string, phone?: string) => Promise<void>;
  loginGoogle: (input: GoogleUserInput) => Promise<void>;
  register: (name: string, phone: string, pin: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  isLoggedIn: false,
  isLoading: false,
  error: null,
  userId: null,
  companyId: null,
  roleId: null,
  businessName: null,
  phoneNumber: null,

  hydrate: async () => {
    const session = await restoreAuthSession();
    if (!session) return;
    set({
      isLoggedIn: true,
      userId: session.userId,
      companyId: session.companyId,
      roleId: session.roleId,
      businessName: session.businessName,
      phoneNumber: session.phoneNumber,
      error: null,
    });
    await useSettingsStore.getState().loadSettings();
  },

  login: async (pin: string, phone?: string) => {
    set({ isLoading: true, error: null });
    try {
      const session = await loginWithPin(pin, phone);
      set({
        isLoggedIn: true,
        isLoading: false,
        userId: session.userId,
        companyId: session.companyId,
        roleId: session.roleId,
        businessName: session.businessName,
        phoneNumber: session.phoneNumber,
      });
      await useSettingsStore.getState().loadSettings();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed.';
      set({ isLoading: false, error: message });
      useAppStateStore.getState().showToast('error', message);
    }
  },

  loginGoogle: async (input: GoogleUserInput) => {
    set({ isLoading: true, error: null });
    try {
      const session = await loginWithGoogle(input);
      set({
        isLoggedIn: true,
        isLoading: false,
        userId: session.userId,
        companyId: session.companyId,
        roleId: session.roleId,
        businessName: session.businessName,
        phoneNumber: session.phoneNumber,
      });
      await useSettingsStore.getState().loadSettings();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Google login failed.';
      set({ isLoading: false, error: message });
      useAppStateStore.getState().showToast('error', message);
    }
  },

  register: async (name: string, phone: string, pin: string) => {
    set({ isLoading: true, error: null });
    try {
      const session = await registerLocalBusiness({ businessName: name, phone, pin });
      set({
        isLoggedIn: true,
        isLoading: false,
        userId: session.userId,
        companyId: session.companyId,
        roleId: session.roleId,
        businessName: session.businessName,
        phoneNumber: session.phoneNumber,
      });
      await useSettingsStore.getState().loadSettings();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Registration failed.';
      set({ isLoading: false, error: message });
      useAppStateStore.getState().showToast('error', message);
    }
  },

  logout: async () => {
    await logoutSession();
    set({
      isLoggedIn: false,
      userId: null,
      companyId: null,
      roleId: null,
      businessName: null,
      phoneNumber: null,
      error: null,
    });
  },
}));
