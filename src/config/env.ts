type AppEnvironment = 'development' | 'staging' | 'production';

const runtimeEnv = ((globalThis as any).process?.env ?? {}) as Record<string, string | undefined>;

export const ENV = {
  appEnv: (runtimeEnv.EXPO_PUBLIC_APP_ENV as AppEnvironment | undefined) ?? 'development',
  apiBaseUrl: runtimeEnv.EXPO_PUBLIC_API_URL ?? '',
  apiTimeoutMs: Number(runtimeEnv.EXPO_PUBLIC_API_TIMEOUT_MS ?? 30000),
  syncBatchSize: Number(runtimeEnv.EXPO_PUBLIC_SYNC_BATCH_SIZE ?? 50),
  syncIntervalMs: Number(runtimeEnv.EXPO_PUBLIC_SYNC_INTERVAL_MS ?? 60000),
  databaseName: runtimeEnv.EXPO_PUBLIC_DATABASE_NAME ?? 'hisabghor_erp.db',
};

export function assertApiConfigured() {
  if (!ENV.apiBaseUrl.trim()) {
    throw new Error('EXPO_PUBLIC_API_URL is not configured.');
  }
}

export function isApiConfigured() {
  return Boolean(ENV.apiBaseUrl.trim());
}
