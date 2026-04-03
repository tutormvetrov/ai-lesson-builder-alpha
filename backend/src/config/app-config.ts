export interface AppConfig {
  authSessionDays: number;
  retentionDays: number;
  generalRateLimitWindowMs: number;
  generalRateLimitMaxRequests: number;
  lessonRateLimitWindowMs: number;
  lessonRateLimitMaxRequests: number;
  authRateLimitWindowMs: number;
  authRateLimitMaxRequests: number;
  cookieName: string;
}

function parsePositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    authSessionDays: parsePositiveInteger(env.AUTH_SESSION_DAYS, 7),
    retentionDays: parsePositiveInteger(env.RETENTION_DAYS, 30),
    generalRateLimitWindowMs: parsePositiveInteger(
      env.GENERAL_RATE_LIMIT_WINDOW_MS,
      60_000
    ),
    generalRateLimitMaxRequests: parsePositiveInteger(
      env.GENERAL_RATE_LIMIT_MAX_REQUESTS,
      80
    ),
    lessonRateLimitWindowMs: parsePositiveInteger(
      env.LESSON_RATE_LIMIT_WINDOW_MS,
      300_000
    ),
    lessonRateLimitMaxRequests: parsePositiveInteger(
      env.LESSON_RATE_LIMIT_MAX_REQUESTS,
      20
    ),
    authRateLimitWindowMs: parsePositiveInteger(
      env.AUTH_RATE_LIMIT_WINDOW_MS,
      900_000
    ),
    authRateLimitMaxRequests: parsePositiveInteger(
      env.AUTH_RATE_LIMIT_MAX_REQUESTS,
      12
    ),
    cookieName: env.AUTH_COOKIE_NAME || "lesson_builder_session"
  };
}
