import { ENV, assertApiConfigured } from '../config/env';

type TokenProvider = () => Promise<string | null> | string | null;

export type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly responseBody?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

class ApiClient {
  private tokenProvider: TokenProvider | null = null;

  setTokenProvider(provider: TokenProvider) {
    this.tokenProvider = provider;
  }

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    assertApiConfigured();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? ENV.apiTimeoutMs);
    const token = this.tokenProvider ? await this.tokenProvider() : null;
    const url = `${ENV.apiBaseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;

    try {
      const response = await fetch(url, {
        method: options.method ?? 'GET',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options.headers,
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
      const text = await response.text();
      const payload = text ? tryParseJson(text) : null;
      if (!response.ok) {
        throw new ApiError(`API request failed with status ${response.status}.`, response.status, payload);
      }
      return payload as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const message = error instanceof Error ? error.message : 'Network request failed.';
      throw new ApiError(message);
    } finally {
      clearTimeout(timeout);
    }
  }
}

function tryParseJson(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export const apiClient = new ApiClient();
