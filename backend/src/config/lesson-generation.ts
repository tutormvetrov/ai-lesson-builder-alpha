import type { LessonGenerationMode } from "../../../shared/types/lesson.ts";

export interface LessonGenerationConfig {
  mode: LessonGenerationMode;
  ollamaBaseUrl: string;
  ollamaKeepAlive: string;
  ollamaModel: string;
  ollamaTimeoutMs: number;
  ollamaRetryCount: number;
  ollamaRetryDelayMs: number;
}

function isLessonGenerationMode(value: string): value is LessonGenerationMode {
  return value === "auto" || value === "stub" || value === "ollama";
}

export function getLessonGenerationConfig(
  env: NodeJS.ProcessEnv = process.env
): LessonGenerationConfig {
  const mode = isLessonGenerationMode(env.LESSON_GENERATION_MODE || "")
    ? env.LESSON_GENERATION_MODE
    : "auto";

  const timeoutMs = Number(env.OLLAMA_TIMEOUT_MS || 30000);
  const retryCount = Number(env.OLLAMA_RETRY_COUNT || 1);
  const retryDelayMs = Number(env.OLLAMA_RETRY_DELAY_MS || 1200);

  return {
    mode,
    ollamaBaseUrl: (env.OLLAMA_BASE_URL || "http://localhost:11434").replace(
      /\/$/,
      ""
    ),
    ollamaKeepAlive: env.OLLAMA_KEEP_ALIVE || "10m",
    ollamaModel: env.OLLAMA_MODEL || "qwen2.5:3b",
    ollamaTimeoutMs:
      Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 30000,
    ollamaRetryCount:
      Number.isFinite(retryCount) && retryCount >= 0 ? retryCount : 1,
    ollamaRetryDelayMs:
      Number.isFinite(retryDelayMs) && retryDelayMs >= 0 ? retryDelayMs : 1200
  };
}
