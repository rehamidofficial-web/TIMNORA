import { getToken, notifyUnauthorized } from './token';

const DEFAULT_TIMEOUT_MS = 8000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export class NetworkUnavailableError extends Error {
  /** true bila gagal karena batas waktu terlampaui (server ada tetapi lambat membalas). */
  readonly timedOut: boolean;

  constructor(message = 'Backend tidak dapat dihubungi', timedOut = false) {
    super(message);
    this.name = 'NetworkUnavailableError';
    this.timedOut = timedOut;
  }
}

export function getApiBaseUrl(): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const procEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env?.VITE_API_BASE_URL;
  const raw = procEnv !== undefined ? procEnv : env?.VITE_API_BASE_URL;
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

export function isMockForcedByUrl(): boolean {
  try {
    if (typeof window === 'undefined' || !window.location?.search) {
      return false;
    }
    const params = new URLSearchParams(window.location.search);
    return params.get('mock') === '1';
  } catch {
    return false;
  }
}

export function isMockMode(): boolean {
  return isMockForcedByUrl() || getApiBaseUrl() === '';
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export async function requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetchFn(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new NetworkUnavailableError(`Permintaan ke server timeout setelah ${timeoutMs}ms`, true);
    }
    throw new NetworkUnavailableError('Gagal terhubung ke server');
  }

  clearTimeout(timer);

  if (response.status === 204) {
    return undefined as T;
  }

  let parsedBody: unknown = null;
  try {
    const text = await response.text();
    parsedBody = text ? JSON.parse(text) : null;
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorized();
    }

    const bodyObj =
      parsedBody && typeof parsedBody === 'object'
        ? (parsedBody as Record<string, unknown>)
        : null;
    const rawMsg = bodyObj?.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join(', ')
      : typeof rawMsg === 'string' && rawMsg.trim()
        ? rawMsg
        : `Permintaan gagal dengan status ${response.status}`;
    const code = typeof bodyObj?.code === 'string' ? bodyObj.code : `HTTP_${response.status}`;
    throw new ApiError(response.status, message, code);
  }

  return parsedBody as T;
}
