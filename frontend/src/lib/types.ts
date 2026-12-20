// Tipe TypeScript yang mencerminkan skema Pydantic backend (backend/app/schemas).

export type PlanType = 'free' | 'pro';

export interface User {
  id: string;
  email: string;
  name: string;
  plan_type: PlanType;
  daily_upload_count: number;
  last_upload_date: string | null;
  created_at: string;
}

export interface KeyTakeaway {
  /** Poin inti atau konsep penting yang wajib dipahami. */
  point: string;
  /** Nomor slide rujukan utama. */
  slide_ref: number;
}

export interface SummaryPayload {
  title: string;
  overview: string;
  summary_markdown: string;
  key_takeaways: KeyTakeaway[];
}

export interface Material {
  id: string;
  user_id: string;
  title: string;
  file_url: string;
  slide_count: number;
  summary_payload: SummaryPayload | null;
  created_at: string;
}

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  material_id: string;
  role: ChatRole;
  content: string;
  created_at: string;
}

/** Respons endpoint /api/auth/login & /api/auth/register (token hanya di cookie). */
export interface SessionResponse {
  token_type: 'cookie';
  user: User;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest extends LoginRequest {
  name: string;
}

export interface ApiError {
  detail: string;
}

/** Respons GET /api/config: batas kuota publik, bukan rahasia. */
export interface PublicConfig {
  free_tutor_messages: number;
  free_daily_uploads: number;
  free_max_slides: number;
  max_slides: number;
  max_upload_mb: number;
}
