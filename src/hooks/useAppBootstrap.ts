import { useEffect } from 'react';
import { apiClient } from '../api/apiClient';
import { initializeSqliteDatabase } from '../database/sqlite';
import { getStoredToken } from '../offline/tokenStorage';
import { useAppStateStore } from '../store/useAppStateStore';
import { useAuthStore } from '../store/useAuthStore';
import { useBusinessProfileStore } from '../store/useBusinessProfileStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { startSyncEngine, stopSyncEngine } from '../sync/syncEngine';

export function useAppBootstrap() {
  const loadSettings = useSettingsStore((state) => state.loadSettings);
  const companyId = useAuthStore((state) => state.companyId);

  useEffect(() => {
    apiClient.setTokenProvider(getStoredToken);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      const appState = useAppStateStore.getState();
      try {
        appState.setBootstrapping(true);
        await initializeSqliteDatabase();
        await loadSettings();
        await useAuthStore.getState().hydrate();
        await useBusinessProfileStore.getState().loadProfile(useAuthStore.getState().companyId);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'App initialization failed.';
        useAppStateStore.getState().setError(message);
      } finally {
        if (mounted) useAppStateStore.getState().setBootstrapping(false);
      }
    }
    void bootstrap();
    return () => {
      mounted = false;
    };
  }, [loadSettings]);

  useEffect(() => {
    if (companyId) {
      void useBusinessProfileStore.getState().loadProfile(companyId);
      void useSettingsStore.getState().loadSettings();
      return startSyncEngine(companyId);
    }
    stopSyncEngine();
    return () => {
      stopSyncEngine();
    };
  }, [companyId]);
}
