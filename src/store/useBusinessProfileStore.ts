import { create } from 'zustand';
import { getStoredSession } from '../offline/tokenStorage';
import {
  BusinessProfile,
  BusinessProfileDraft,
  BusinessProfileFallback,
  loadBusinessProfile,
  saveBusinessProfile,
} from '../services/BusinessProfileService';
import { useSettingsStore } from './useSettingsStore';
import { useAuthStore } from './useAuthStore';

type BusinessProfileState = {
  profile: BusinessProfile | null;
  hydrated: boolean;
  saving: boolean;
  error: string | null;
  loadProfile: (companyId?: string | null, fallback?: BusinessProfileFallback) => Promise<void>;
  saveProfile: (draft: BusinessProfileDraft) => Promise<BusinessProfile>;
  updateLogo: (logo: string) => Promise<void>;
  removeLogo: () => Promise<void>;
};

export const useBusinessProfileStore = create<BusinessProfileState>((set, get) => ({
  profile: null,
  hydrated: false,
  saving: false,
  error: null,

  loadProfile: async (companyIdInput, fallbackInput = {}) => {
    const session = await getStoredSession();
    const companyId = companyIdInput || session?.companyId || useAuthStore.getState().companyId;
    if (!companyId) {
      set({ hydrated: true });
      return;
    }
    const company = useSettingsStore.getState().settings.company;
    const fallback: BusinessProfileFallback = {
      businessName: session?.businessName || company.companyName,
      ownerName: company.ownerName || session?.businessName,
      email: company.email,
      phone: company.phoneNumber || session?.phoneNumber,
      logo: company.logoUri,
      address: company.address,
      businessType: company.businessType,
      ...fallbackInput,
    };
    const profile = await loadBusinessProfile(companyId, fallback);
    set({ profile, hydrated: true, error: null });
  },

  saveProfile: async (draft) => {
    const session = await getStoredSession();
    const companyId = session?.companyId || useAuthStore.getState().companyId;
    if (!companyId) throw new Error('No active company session found.');
    set({ saving: true, error: null });
    try {
      const profile = await saveBusinessProfile(companyId, draft);
      set({ profile, saving: false, hydrated: true });
      await useSettingsStore.getState().updateCompany({
        companyName: profile.businessName,
        ownerName: profile.ownerName,
        email: profile.email,
        phoneNumber: profile.phone1,
        address: profile.address,
        businessType: profile.businessType,
        logoUri: profile.logo,
      });
      return profile;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Business profile save failed.';
      set({ saving: false, error: message });
      throw error;
    }
  },

  updateLogo: async (logo) => {
    const profile = get().profile;
    if (!profile) return;
    await get().saveProfile({ ...profile, logo });
  },

  removeLogo: async () => {
    const profile = get().profile;
    if (!profile) return;
    await get().saveProfile({ ...profile, logo: '' });
  },
}));
