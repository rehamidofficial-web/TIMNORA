import { ApiError, isMockMode } from '../api';
import { NetworkUnavailableError } from '../api/http';

export function validateLoginInput(email: string, password: string): string | null {
  if (!email.trim()) {
    return 'Email wajib diisi.';
  }
  if (!password) {
    return 'Kata sandi wajib diisi.';
  }
  return null;
}

export function validateRegisterInput(
  name: string,
  email: string,
  password: string,
): string | null {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return 'Nama wajib diisi.';
  }
  if (trimmedName.length > 80) {
    return 'Nama maksimal 80 karakter.';
  }
  if (!email.trim()) {
    return 'Email wajib diisi.';
  }
  if (password.length < 10) {
    return 'Kata sandi minimal 10 karakter.';
  }
  return null;
}

export function validateWorkspaceName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'Nama workspace wajib diisi.';
  }
  if (trimmed.length > 100) {
    return 'Nama workspace maksimal 100 karakter.';
  }
  return null;
}

const MSG_UNREACHABLE = 'Server tidak dapat dihubungi.';
const MSG_SLOW = 'Server lambat merespons, coba lagi.';

export function mapAuthError(err: unknown): string {
  if (
    err instanceof NetworkUnavailableError ||
    (err instanceof Error && err.name === 'NetworkUnavailableError')
  ) {
    return (err as { timedOut?: unknown }).timedOut === true ? MSG_SLOW : MSG_UNREACHABLE;
  }
  if (
    err instanceof ApiError ||
    (err instanceof Error && err.name === 'ApiError' && typeof (err as { status?: unknown }).status === 'number')
  ) {
    const apiErr = err as ApiError;
    if (apiErr.code === 'REQUEST_TIMEOUT') {
      return MSG_SLOW;
    }
    if (apiErr.status === 0 || apiErr.code === 'NETWORK_UNAVAILABLE') {
      return MSG_UNREACHABLE;
    }
    if (apiErr.status === 400) {
      return 'Data tidak valid. Periksa kembali isian Anda.';
    }
    if (apiErr.status === 401) {
      return 'Email atau kata sandi salah.';
    }
    if (apiErr.status === 409) {
      return 'Email sudah terdaftar.';
    }
    return 'Terjadi kesalahan pada server. Silakan coba lagi.';
  }
  return 'Terjadi kesalahan. Silakan coba lagi.';
}

export function isAuthMockActive(): boolean {
  return isMockMode();
}
