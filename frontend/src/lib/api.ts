import type {
  AuthResponse,
  ChatMessage,
  LoginRequest,
  Material,
  RegisterRequest,
  SummaryPayload,
  User,
} from './types';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';

export const TOKEN_STORAGE_KEY = 'token';
export const USER_STORAGE_KEY = 'user';

/** Ambil JWT dari localStorage (hanya di browser). */
export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

/** Simpan sesi login: token JWT + profil user (dipakai untuk plan_type). */
export function storeSession(auth: AuthResponse): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, auth.access_token);
  if (auth.user) {
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user));
  }
}

/** Baca profil user tersimpan; null jika belum login atau JSON rusak. */
export function getStoredUser(): User | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(USER_STORAGE_KEY);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(body?.detail ?? `Request gagal: ${res.status}`);
  }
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

  listChat(materialId: string): Promise<ChatMessage[]> {
    return request<ChatMessage[]>(`/api/materials/${materialId}/chat`);
  },

  sendChat(materialId: string, content: string): Promise<ChatMessage> {
    return request<ChatMessage>(`/api/materials/${materialId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  login(payload: LoginRequest): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  register(payload: RegisterRequest): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me(): Promise<User> {
    return request<User>('/api/auth/me');
  },
};
