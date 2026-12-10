const TOKEN_STORAGE_KEY = 'timnora_access_token';

let memoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function getToken(): string | null {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const stored = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (stored !== null) {
        memoryToken = stored;
        return stored;
      }
    }
  } catch {
    // Fallback ke memori jika sessionStorage tidak tersedia atau diblokir
  }
  return memoryToken;
}

export function setToken(token: string): void {
  memoryToken = token;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Abaikan kegagalan storage; token tetap tersimpan di memori
  }
}

export function clearToken(): void {
  memoryToken = null;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Abaikan kegagalan storage
  }
}

export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function notifyUnauthorized(): void {
  clearToken();
  if (unauthorizedHandler) {
    unauthorizedHandler();
  }
}
