import type {
  ChatMessage,
  LoginRequest,
  Material,
  PublicConfig,
  RegisterRequest,
  SessionResponse,
  SummaryPayload,
  User,
} from './types';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  // Production: same-origin (''), request via Next rewrite proxy.
  // Local dev: talk to uvicorn directly.
  (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:8000');

/**
 * Sesi disimpan backend dalam cookie httpOnly: JavaScript TIDAK pernah
 * menyimpan atau membaca JWT. Semua request cukup mengirim cookie tersebut
 * (`credentials: 'include'`).
 */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(body?.detail ?? `Request gagal: ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  /** Unggah file PPT dan dapatkan material beserta ringkasan. */
  uploadMaterial(file: File): Promise<Material> {
    const form = new FormData();
    form.append('file', file);
    return request<Material>('/api/materials', { method: 'POST', body: form });
  },

  listMaterials(): Promise<Material[]> {
    return request<Material[]>('/api/materials');
  },

  getMaterial(id: string): Promise<Material> {
    return request<Material>(`/api/materials/${id}`);
  },

  /** Ringkasan tersimpan (cache JSONB, tanpa memanggil LLM ulang). */
  getSummary(id: string): Promise<SummaryPayload> {
    return request<SummaryPayload>(`/api/materials/${id}/summary`);
  },

  /** Coba buat ulang ringkasan yang gagal diproses LLM saat upload. */
  retrySummary(id: string): Promise<Material> {
    return request<Material>(`/api/materials/${id}/summary/retry`, {
      method: 'POST',
    });
  },

  listChat(materialId: string): Promise<ChatMessage[]> {
    return request<ChatMessage[]>(`/api/materials/${materialId}/chat`);
  },

  sendChat(materialId: string, content: string): Promise<ChatMessage> {
    return request<ChatMessage>(`/api/materials/${materialId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  login(payload: LoginRequest): Promise<SessionResponse> {
    return request<SessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  register(payload: RegisterRequest): Promise<SessionResponse> {
    return request<SessionResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /** Hapus cookie sesi di server, lalu localStorage lama (jika ada). */
  async logout(): Promise<void> {
    try {
      await request<void>('/api/auth/logout', { method: 'POST' });
    } finally {
      clearLegacySession();
    }
  },

  me(): Promise<User> {
    return request<User>('/api/auth/me');
  },

  /** Batas kuota publik dari backend (sumber kebenaran tunggal). */
  getConfig(): Promise<PublicConfig> {
    return request<PublicConfig>('/api/config');
  },
};

const LEGACY_TOKEN_KEY = 'token';
const LEGACY_USER_KEY = 'user';

/** Hapus sisa sesi dari versi lama yang menyimpan JWT di localStorage. */
export function clearLegacySession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(LEGACY_TOKEN_KEY);
  window.localStorage.removeItem(LEGACY_USER_KEY);
}
