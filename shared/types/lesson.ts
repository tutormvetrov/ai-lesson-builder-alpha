export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export type CEFRLevel = (typeof CEFR_LEVELS)[number];

export type LessonGenerationMode = "auto" | "stub" | "ollama";

export type LessonGenerationSource = "ollama" | "fallback" | "stub";

export type ProviderUsed =
  | "ollama"
  | "deterministic-builder"
  | "windows-sapi";

export type AIHealthStatus =
  | "available"
  | "fallback"
  | "disabled"
  | "unavailable";

export type HistorySort =
  | "date_desc"
  | "date_asc"
  | "topic_asc"
  | "topic_desc"
  | "level_asc"
  | "source_asc";

export function isCEFRLevel(value: string): value is CEFRLevel {
  return CEFR_LEVELS.includes(value as CEFRLevel);
}

export interface LessonRequest {
  topic: string;
  level: CEFRLevel;
  goal?: string;
}

export interface ExerciseItem {
  type: string;
  title: string;
  content: string;
}

export interface LessonDraft {
  title: string;
  outline: string[];
  exercises: ExerciseItem[];
  audioScript: string;
}

export interface LessonGenerationInfo {
  source: LessonGenerationSource;
  detail: string;
  durationMs?: number;
  generationMode?: LessonGenerationMode;
  providerUsed?: ProviderUsed;
  fallbackReason?: string;
}

export interface ResponseMeta {
  generationMode?: LessonGenerationMode;
  providerUsed: ProviderUsed;
  fallbackReason?: string;
  durationMs: number;
}

export interface LessonEvaluation {
  relevance: number;
  cefrFit: number;
  teacherUsefulness: number;
  exerciseQuality: number;
  audioClarity: number;
  summary: string;
}

export interface LessonResponse extends LessonDraft {
  generation: LessonGenerationInfo;
  meta: ResponseMeta;
  evaluation: LessonEvaluation;
  historyId?: string;
}

export interface AIHealthResponse {
  provider: "ollama";
  mode: LessonGenerationMode;
  status: AIHealthStatus;
  model: string;
  fallbackEnabled: boolean;
  detail: string;
}

export interface AudioVoice {
  id: string;
  name: string;
}

export interface AudioRequest {
  text: string;
  voice?: string;
  rate?: number;
  historyId?: string;
}

export interface AudioResponse {
  provider: "windows-sapi";
  audioUrl: string;
  mimeType: "audio/wav";
  fileName: string;
  generatedAt: string;
  voice?: string;
  durationMs?: number;
  historyId?: string;
  meta: ResponseMeta;
}

export interface LessonHistoryAudioMetadata {
  audioUrl: string;
  fileName: string;
  generatedAt: string;
  voice?: string;
  durationMs?: number;
}

export interface LessonHistoryEntry {
  id: string;
  teacherId?: string;
  createdAt: string;
  updatedAt: string;
  editedAt?: string | null;
  request: LessonRequest;
  lesson: LessonResponse;
  generationSource: LessonGenerationSource;
  audio?: LessonHistoryAudioMetadata | null;
}

export interface LessonHistoryQuery {
  teacherId?: string;
  topic?: string;
  level?: CEFRLevel;
  source?: LessonGenerationSource;
  sort?: HistorySort;
}

export interface LessonHistoryListResponse {
  items: LessonHistoryEntry[];
  total: number;
}

export interface DeleteHistoryRequest {
  ids: string[];
}

export interface DeleteHistoryResponse {
  deletedCount: number;
}

export interface SaveHistoryRequest {
  historyId?: string;
  request: LessonRequest;
  lesson: LessonResponse;
}

export interface SaveHistoryResponse {
  entry: LessonHistoryEntry;
}

export interface ExerciseRegenerationRequest {
  request: LessonRequest;
  lesson?: LessonDraft;
}

export interface ExerciseRegenerationResponse {
  exercise: ExerciseItem;
  generation: LessonGenerationInfo;
  meta: ResponseMeta;
  evaluation: LessonEvaluation;
}

export interface TeacherAccount {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  bootstrapRequired: boolean;
  teacher?: TeacherAccount;
  sessionExpiresAt?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterTeacherRequest extends LoginRequest {
  displayName?: string;
}

export interface PrivacyPolicyResponse {
  localOnly: boolean;
  retentionDays: number;
  lessonsStoredIn: string;
  audioStoredIn: string;
  summary: string;
}

export interface ApiErrorResponse {
  error: string;
}
