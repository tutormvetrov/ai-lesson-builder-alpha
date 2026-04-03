import { getLessonGenerationConfig } from "./lesson-generation.ts";
import { getAppConfig } from "./app-config.ts";

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

export function validateEnvironment(env: NodeJS.ProcessEnv = process.env): string[] {
  const errors: string[] = [];
  const rawPort = env.PORT ?? "3000";
  const port = Number(rawPort);
  const config = getLessonGenerationConfig(env);
  const appConfig = getAppConfig(env);

  if (!isNonNegativeInteger(port)) {
    errors.push("PORT must be a non-negative integer.");
  }

  if (
    env.LESSON_GENERATION_MODE &&
    !["auto", "stub", "ollama"].includes(env.LESSON_GENERATION_MODE)
  ) {
    errors.push("LESSON_GENERATION_MODE must be auto, stub, or ollama.");
  }

  if (!config.ollamaModel.trim()) {
    errors.push("OLLAMA_MODEL must not be empty.");
  }

  if (!isNonNegativeInteger(config.ollamaTimeoutMs) || config.ollamaTimeoutMs === 0) {
    errors.push("OLLAMA_TIMEOUT_MS must be a positive integer.");
  }

  if (!isNonNegativeInteger(config.ollamaRetryCount)) {
    errors.push("OLLAMA_RETRY_COUNT must be zero or a positive integer.");
  }

  if (!isNonNegativeInteger(config.ollamaRetryDelayMs)) {
    errors.push("OLLAMA_RETRY_DELAY_MS must be zero or a positive integer.");
  }

  if (config.mode !== "stub") {
    try {
      new URL(config.ollamaBaseUrl);
    } catch {
      errors.push("OLLAMA_BASE_URL must be a valid URL when Ollama is enabled.");
    }
  }

  if (appConfig.authSessionDays < 1) {
    errors.push("AUTH_SESSION_DAYS must be a positive integer.");
  }

  if (appConfig.retentionDays < 1) {
    errors.push("RETENTION_DAYS must be a positive integer.");
  }

  if (appConfig.generalRateLimitMaxRequests < 1) {
    errors.push("GENERAL_RATE_LIMIT_MAX_REQUESTS must be a positive integer.");
  }

  if (appConfig.lessonRateLimitMaxRequests < 1) {
    errors.push("LESSON_RATE_LIMIT_MAX_REQUESTS must be a positive integer.");
  }

  if (appConfig.authRateLimitMaxRequests < 1) {
    errors.push("AUTH_RATE_LIMIT_MAX_REQUESTS must be a positive integer.");
  }

  return errors;
}

export function validateEnvironmentOrThrow(
  env: NodeJS.ProcessEnv = process.env
): void {
  const errors = validateEnvironment(env);

  if (errors.length === 0) {
    return;
  }

  throw new Error(`Environment validation failed: ${errors.join(" ")}`);
}
