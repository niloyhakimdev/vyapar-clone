import { create } from 'zustand';

export type SyncRuntimeState = 'idle' | 'syncing' | 'synced' | 'failed' | 'offline';

type SyncStore = {
  state: SyncRuntimeState;
  pendingCount: number;
  lastSyncAt: string | null;
  lastError: string | null;
  setSyncState: (patch: Partial<Omit<SyncStore, 'setSyncState'>>) => void;
};

export const useSyncStore = create<SyncStore>((set) => ({
  state: 'idle',
  pendingCount: 0,
  lastSyncAt: null,
  lastError: null,
  setSyncState: (patch) => set(patch),
}));
