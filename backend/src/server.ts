import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse
} from "node:http";
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateAudioRequest } from "./api/audio.ts";
import {
  validateLoginRequest,
  validateRegisterTeacherRequest
} from "./api/auth.ts";
import {
  validateDeleteHistoryRequest,
  validateSaveHistoryRequest
} from "./api/history.ts";
import { validateExerciseRegenerationRequest } from "./api/exercises.ts";
import { ping } from "./api/health.ts";
import { validateLessonRequest } from "./api/lessons.ts";
import { getAppConfig } from "./config/app-config.ts";
import { loadEnvironmentFiles } from "./config/env-loader.ts";
import { validateEnvironmentOrThrow } from "./config/env-validation.ts";
import { getLessonGenerationConfig } from "./config/lesson-generation.ts";
import { getAIHealth } from "./services/ai-health.ts";
import {
  authenticateTeacher,
  cleanupExpiredAuthSessions,
  closeAuthStore,
  createTeacherSession,
  deleteTeacherSession,
  getSessionFromToken,
  hasTeacherAccounts,
  initializeAuthStore,
  registerTeacherAccount
} from "./services/auth.ts";
import {
  generateAudioClip,
  listAudioVoices
} from "./services/audio-generator.ts";
import {
  generateLessonDraft,
  regenerateLessonExercise
} from "./services/lesson-generator.ts";
import {
  claimLegacyHistoryForTeacher,
  cleanupExpiredHistoryAndAudio,
  closeLessonHistoryStore,
  deleteLessonHistoryEntries,
  initializeLessonHistoryStore,
  listLessonHistory,
  saveEditedLessonHistory,
  saveLessonHistory,
  updateLessonHistoryAudio
} from "./services/lesson-history.ts";
import { createLogger, type Logger } from "./services/logger.ts";
import {
  checkOllamaAvailability,
  ensureOllamaModelPresent
} from "./services/ollama-client.ts";
import { getPrivacyPolicy } from "./services/privacy.ts";
import { checkRateLimit } from "./services/rate-limit.ts";

const __filename = fileURLToPath(import.meta.url);
const projectRoot = resolve(__filename, "../../..");
const frontendRoot = resolve(projectRoot, "frontend");
const generatedAudioRoot = resolve(projectRoot, "backend", "generated-audio");

const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".wav": "audio/wav"
};

export interface StartServerOptions {
  env?: NodeJS.ProcessEnv;
  port?: number;
  historyDatabasePath?: string;
  legacyHistoryPath?: string;
  logger?: Logger;
}

interface AuthContext {
  authenticated: boolean;
  bootstrapRequired: boolean;
  teacher?: {
    id: string;
    email: string;
    displayName: string;
    createdAt: string;
    lastLoginAt?: string | null;
  };
  sessionExpiresAt?: string;
}

function sendJson(
  response: ServerResponse,
  statusCode: number,
  body: unknown,
  headers: Record<string, string> = {}
) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    ...headers
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Uint8Array[] = [];

  for await (const chunk of request) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }

  const rawBody = Buffer.concat(chunks).toString("utf8");

  if (!rawBody) {
    return {};
  }

  return JSON.parse(rawBody);
}

function parseCookies(headerValue: string | undefined): Record<string, string> {
  if (!headerValue) {
    return {};
  }

  return headerValue.split(";").reduce<Record<string, string>>((cookies, part) => {
    const separatorIndex = part.indexOf("=");

    if (separatorIndex === -1) {
      return cookies;
    }

    const key = part.slice(0, separatorIndex).trim();
    const value = part.slice(separatorIndex + 1).trim();

    if (key) {
      cookies[key] = decodeURIComponent(value);
    }

    return cookies;
  }, {});
}

function createSessionCookie(
  cookieName: string,
  token: string,
  sessionDays: number
): string {
  return [
    `${cookieName}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${sessionDays * 24 * 60 * 60}`
  ].join("; ");
}

function clearSessionCookie(cookieName: string): string {
  return [
    `${cookieName}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0"
  ].join("; ");
}

function getClientAddress(request: IncomingMessage): string {
  return request.socket.remoteAddress || "unknown";
}

function isProtectedApi(pathname: string): boolean {
  if (!pathname.startsWith("/api/")) {
    return false;
  }

  return ![
    "/api/health",
    "/api/privacy",
    "/api/auth/session",
    "/api/auth/login",
    "/api/auth/register"
  ].includes(pathname);
}

function applyRateLimit(
  request: IncomingMessage,
  response: ServerResponse,
  keyPrefix: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const rateLimit = checkRateLimit(
    `${keyPrefix}:${getClientAddress(request)}`,
    maxRequests,
    windowMs
  );

  response.setHeader("X-RateLimit-Remaining", String(rateLimit.remaining));
  response.setHeader("Retry-After", String(rateLimit.retryAfterSeconds));

  if (rateLimit.allowed) {
    return true;
  }

  sendJson(response, 429, {
    error: "Rate limit exceeded. Please wait before trying again."
  });
  return false;
}

async function serveFileFromRoot(
  response: ServerResponse,
  rootDirectory: string,
  pathname: string,
  fallbackFileName?: string
) {
  const relativePath =
    pathname === "/" && fallbackFileName
      ? fallbackFileName
      : pathname.replace(/^\/+/, "");
  const filePath = resolve(rootDirectory, relativePath);

  if (!filePath.startsWith(rootDirectory)) {
    response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Forbidden");
    return;
  }

  try {
    const file = await readFile(filePath);
    const extension = extname(filePath);
    const contentType = contentTypes[extension] || "application/octet-stream";

    response.writeHead(200, { "Content-Type": contentType });
    response.end(file);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

function logRouteCompletion(
  logger: Logger,
  event: string,
  data: Record<string, unknown>
) {
  logger.info(event, data);
}

async function getAuthContext(
  request: IncomingMessage,
  cookieName: string,
  databasePath?: string
): Promise<AuthContext> {
  const cookies = parseCookies(request.headers.cookie);
  const token = cookies[cookieName];

  if (!token) {
    return {
      authenticated: false,
      bootstrapRequired: !(await hasTeacherAccounts(databasePath))
    };
  }

  return getSessionFromToken(token, databasePath);
}

async function runStartupChecks(
  env: NodeJS.ProcessEnv,
  logger: Logger,
  historyDatabasePath?: string,
  legacyHistoryPath?: string
): Promise<void> {
  const appConfig = getAppConfig(env);
  const generationConfig = getLessonGenerationConfig(env);

  await initializeLessonHistoryStore(historyDatabasePath, legacyHistoryPath);
  await initializeAuthStore(historyDatabasePath);
  await cleanupExpiredAuthSessions(historyDatabasePath);
  const cleanedEntries = await cleanupExpiredHistoryAndAudio(
    appConfig.retentionDays,
    historyDatabasePath,
    legacyHistoryPath
  );

  if (cleanedEntries > 0) {
    logger.info("retention.cleanup", {
      removedHistoryEntries: cleanedEntries,
      retentionDays: appConfig.retentionDays
    });
  }

  if (generationConfig.mode === "stub") {
    return;
  }

  try {
    await checkOllamaAvailability(generationConfig);
    await ensureOllamaModelPresent(generationConfig);
    logger.info("ollama.startup.ready", {
      model: generationConfig.ollamaModel,
      baseUrl: generationConfig.ollamaBaseUrl
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown Ollama startup failure.";

    if (generationConfig.mode === "ollama") {
      throw new Error(`Ollama startup check failed. ${message}`);
    }

    logger.warn("ollama.startup.degraded", {
      model: generationConfig.ollamaModel,
      baseUrl: generationConfig.ollamaBaseUrl,
      error: message
    });
  }
}

export function createApp(options: StartServerOptions = {}): Server {
  const env = options.env ?? process.env;
  const logger = options.logger ?? createLogger();
  const historyDatabasePath = options.historyDatabasePath;
  const legacyHistoryPath = options.legacyHistoryPath;
  const generationConfig = getLessonGenerationConfig(env);
  const appConfig = getAppConfig(env);

  return createServer(async (request, response) => {
    const url = new URL(
      request.url || "/",
      `http://${request.headers.host || "localhost"}`
    );

    if (url.pathname.startsWith("/api/")) {
      if (
        !applyRateLimit(
          request,
          response,
          "general",
          appConfig.generalRateLimitMaxRequests,
          appConfig.generalRateLimitWindowMs
        )
      ) {
        return;
      }
    }

    if (request.method === "GET" && url.pathname === "/api/health") {
      sendJson(response, 200, ping());
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/privacy") {
      sendJson(response, 200, getPrivacyPolicy(appConfig.retentionDays));
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/auth/session") {
      sendJson(
        response,
        200,
        await getAuthContext(request, appConfig.cookieName, historyDatabasePath)
      );
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/login") {
      if (
        !applyRateLimit(
          request,
          response,
          "auth-login",
          appConfig.authRateLimitMaxRequests,
          appConfig.authRateLimitWindowMs
        )
      ) {
        return;
      }

      let payload: unknown;

      try {
        payload = await readJsonBody(request);
      } catch {
        sendJson(response, 400, { error: "Request body must be valid JSON." });
        return;
      }

      const result = validateLoginRequest(payload);

      if (!result.ok) {
        sendJson(response, 400, { error: result.error });
        return;
      }

      const teacher = await authenticateTeacher(
        result.value.email,
        result.value.password,
        historyDatabasePath
      );

      if (!teacher) {
        sendJson(response, 401, { error: "Invalid email or password." });
        return;
      }

      const session = await createTeacherSession(
        teacher.id,
        historyDatabasePath,
        appConfig.authSessionDays
      );

      sendJson(
        response,
        200,
        {
          authenticated: true,
          bootstrapRequired: false,
          teacher,
          sessionExpiresAt: session.expiresAt
        },
        {
          "Set-Cookie": createSessionCookie(
            appConfig.cookieName,
            session.token,
            appConfig.authSessionDays
          )
        }
      );
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/register") {
      if (
        !applyRateLimit(
          request,
          response,
          "auth-register",
          appConfig.authRateLimitMaxRequests,
          appConfig.authRateLimitWindowMs
        )
      ) {
        return;
      }

      let payload: unknown;

      try {
        payload = await readJsonBody(request);
      } catch {
        sendJson(response, 400, { error: "Request body must be valid JSON." });
        return;
      }

      const result = validateRegisterTeacherRequest(payload);

      if (!result.ok) {
        sendJson(response, 400, { error: result.error });
        return;
      }

      const authContext = await getAuthContext(
        request,
        appConfig.cookieName,
        historyDatabasePath
      );
      const hadAccounts = await hasTeacherAccounts(historyDatabasePath);

      try {
        const teacher = await registerTeacherAccount(result.value, {
          databasePath: historyDatabasePath,
          allowWhenAccountsExist: authContext.authenticated
        });

        if (!hadAccounts) {
          await claimLegacyHistoryForTeacher(
            teacher.id,
            historyDatabasePath,
            legacyHistoryPath
          );
        }

        const session = await createTeacherSession(
          teacher.id,
          historyDatabasePath,
          appConfig.authSessionDays
        );

        sendJson(
          response,
          201,
          {
            authenticated: true,
            bootstrapRequired: false,
            teacher,
            sessionExpiresAt: session.expiresAt
          },
          {
            "Set-Cookie": createSessionCookie(
              appConfig.cookieName,
              session.token,
              appConfig.authSessionDays
            )
          }
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unable to register teacher.";
        sendJson(response, 400, { error: message });
      }

      return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/logout") {
      const cookies = parseCookies(request.headers.cookie);
      const token = cookies[appConfig.cookieName];

      if (token) {
        await deleteTeacherSession(token, historyDatabasePath);
      }

      sendJson(
        response,
        200,
        {
          authenticated: false,
          bootstrapRequired: !(await hasTeacherAccounts(historyDatabasePath))
        },
        {
          "Set-Cookie": clearSessionCookie(appConfig.cookieName)
        }
      );
      return;
    }

    if (isProtectedApi(url.pathname)) {
      const authContext = await getAuthContext(
        request,
        appConfig.cookieName,
        historyDatabasePath
      );

      if (!authContext.authenticated || !authContext.teacher) {
        sendJson(response, 401, {
          error: "Authentication required.",
          authRequired: true,
          bootstrapRequired: authContext.bootstrapRequired
        });
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/ai-health") {
        sendJson(response, 200, await getAIHealth(generationConfig));
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/audio/voices") {
        try {
          sendJson(response, 200, await listAudioVoices());
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Unable to list voices.";
          sendJson(response, 502, { error: message });
        }

        return;
      }

      if (request.method === "GET" && url.pathname === "/api/history") {
        const level = url.searchParams.get("level") || undefined;
        const source = url.searchParams.get("source") || undefined;
        const topic = url.searchParams.get("topic") || undefined;
        const sort = url.searchParams.get("sort") || undefined;

        sendJson(
          response,
          200,
          await listLessonHistory(
            {
              teacherId: authContext.teacher.id,
              topic,
              level:
                level && ["A1", "A2", "B1", "B2", "C1", "C2"].includes(level)
                  ? (level as never)
                  : undefined,
              source:
                source && ["ollama", "fallback", "stub"].includes(source)
                  ? (source as never)
                  : undefined,
              sort: sort as never
            },
            historyDatabasePath,
            legacyHistoryPath
          )
        );
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/history/save") {
        if (
          !applyRateLimit(
            request,
            response,
            `teacher-heavy:${authContext.teacher.id}`,
            appConfig.lessonRateLimitMaxRequests,
            appConfig.lessonRateLimitWindowMs
          )
        ) {
          return;
        }

        const startedAt = performance.now();
        let payload: unknown;

        try {
          payload = await readJsonBody(request);
        } catch {
          sendJson(response, 400, { error: "Request body must be valid JSON." });
          return;
        }

        const result = validateSaveHistoryRequest(payload);

        if (!result.ok) {
          sendJson(response, 400, { error: result.error });
          return;
        }

        try {
          const entry = await saveEditedLessonHistory(
            result.value,
            authContext.teacher.id,
            historyDatabasePath,
            legacyHistoryPath
          );

          logRouteCompletion(logger, "history.save", {
            route: "/api/history/save",
            teacherId: authContext.teacher.id,
            historyId: entry.id,
            editedAt: entry.editedAt,
            durationMs: Math.round(performance.now() - startedAt)
          });
          sendJson(response, 200, { entry });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Unable to save lesson edits.";
          sendJson(response, 404, { error: message });
        }
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/history/delete") {
        if (
          !applyRateLimit(
            request,
            response,
            `teacher-heavy:${authContext.teacher.id}`,
            appConfig.lessonRateLimitMaxRequests,
            appConfig.lessonRateLimitWindowMs
          )
        ) {
          return;
        }

        const startedAt = performance.now();
        let payload: unknown;

        try {
          payload = await readJsonBody(request);
        } catch {
          sendJson(response, 400, { error: "Request body must be valid JSON." });
          return;
        }

        const result = validateDeleteHistoryRequest(payload);

        if (!result.ok) {
          sendJson(response, 400, { error: result.error });
          return;
        }

        const deletedCount = await deleteLessonHistoryEntries(
          result.value.ids,
          authContext.teacher.id,
          historyDatabasePath,
          legacyHistoryPath
        );

        logRouteCompletion(logger, "history.delete", {
          route: "/api/history/delete",
          teacherId: authContext.teacher.id,
          deletedCount,
          durationMs: Math.round(performance.now() - startedAt)
        });
        sendJson(response, 200, { deletedCount });
        return;
      }

      if (
        request.method === "POST" &&
        [
          "/api/lessons",
          "/api/lessons/regenerate",
          "/api/exercises/regenerate",
          "/api/audio",
          "/api/history/save",
          "/api/history/delete"
        ].includes(url.pathname)
      ) {
        if (
          !applyRateLimit(
            request,
            response,
            `teacher-heavy:${authContext.teacher.id}`,
            appConfig.lessonRateLimitMaxRequests,
            appConfig.lessonRateLimitWindowMs
          )
        ) {
          return;
        }
      }

      if (request.method === "POST" && url.pathname === "/api/lessons") {
        const startedAt = performance.now();
        let payload: unknown;

        try {
          payload = await readJsonBody(request);
        } catch {
          sendJson(response, 400, { error: "Request body must be valid JSON." });
          return;
        }

        const result = validateLessonRequest(payload);

        if (!result.ok) {
          sendJson(response, 400, { error: result.error });
          return;
        }

        try {
          const lesson = await generateLessonDraft(result.value, {
            config: generationConfig
          });
          const entry = await saveLessonHistory(
            result.value,
            lesson,
            authContext.teacher.id,
            historyDatabasePath,
            legacyHistoryPath
          );
          lesson.historyId = entry.id;
          logRouteCompletion(logger, "lesson.generate", {
            route: "/api/lessons",
            teacherId: authContext.teacher.id,
            topic: result.value.topic,
            level: result.value.level,
            providerUsed: lesson.meta.providerUsed,
            generationMode: lesson.meta.generationMode,
            fallbackReason: lesson.meta.fallbackReason,
            durationMs: Math.round(performance.now() - startedAt),
            generationDurationMs: lesson.meta.durationMs,
            historyId: entry.id
          });
          sendJson(response, 200, lesson);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Lesson generation failed.";
          logger.error("lesson.generate.failed", {
            route: "/api/lessons",
            teacherId: authContext.teacher.id,
            durationMs: Math.round(performance.now() - startedAt),
            error: message
          });
          sendJson(response, 502, { error: message });
        }

        return;
      }

      if (
        request.method === "POST" &&
        url.pathname === "/api/lessons/regenerate"
      ) {
        const startedAt = performance.now();
        let payload: unknown;

        try {
          payload = await readJsonBody(request);
        } catch {
          sendJson(response, 400, { error: "Request body must be valid JSON." });
          return;
        }

        const result = validateLessonRequest(payload);

        if (!result.ok) {
          sendJson(response, 400, { error: result.error });
          return;
        }

        try {
          const lesson = await generateLessonDraft(result.value, {
            regenerate: true,
            config: generationConfig
          });
          const entry = await saveLessonHistory(
            result.value,
            lesson,
            authContext.teacher.id,
            historyDatabasePath,
            legacyHistoryPath
          );
          lesson.historyId = entry.id;
          logRouteCompletion(logger, "lesson.regenerate", {
            route: "/api/lessons/regenerate",
            teacherId: authContext.teacher.id,
            topic: result.value.topic,
            level: result.value.level,
            providerUsed: lesson.meta.providerUsed,
            generationMode: lesson.meta.generationMode,
            fallbackReason: lesson.meta.fallbackReason,
            durationMs: Math.round(performance.now() - startedAt),
            generationDurationMs: lesson.meta.durationMs,
            historyId: entry.id
          });
          sendJson(response, 200, lesson);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Lesson regeneration failed.";
          logger.error("lesson.regenerate.failed", {
            route: "/api/lessons/regenerate",
            teacherId: authContext.teacher.id,
            durationMs: Math.round(performance.now() - startedAt),
            error: message
          });
          sendJson(response, 502, { error: message });
        }

        return;
      }

      if (
        request.method === "POST" &&
        url.pathname === "/api/exercises/regenerate"
      ) {
        let payload: unknown;

        try {
          payload = await readJsonBody(request);
        } catch {
          sendJson(response, 400, { error: "Request body must be valid JSON." });
          return;
        }

        const result = validateExerciseRegenerationRequest(payload);

        if (!result.ok) {
          sendJson(response, 400, { error: result.error });
          return;
        }

        try {
          const exercise = await regenerateLessonExercise(result.value, {
            config: generationConfig
          });
          sendJson(response, 200, exercise);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Exercise regeneration failed.";
          sendJson(response, 502, { error: message });
        }

        return;
      }

      if (request.method === "POST" && url.pathname === "/api/audio") {
        const startedAt = performance.now();
        let payload: unknown;

        try {
          payload = await readJsonBody(request);
        } catch {
          sendJson(response, 400, { error: "Request body must be valid JSON." });
          return;
        }

        const result = validateAudioRequest(payload);

        if (!result.ok) {
          sendJson(response, 400, { error: result.error });
          return;
        }

        try {
          const audio = await generateAudioClip(result.value);

          if (result.value.historyId) {
            await updateLessonHistoryAudio(
              result.value.historyId,
              {
                audioUrl: audio.audioUrl,
                fileName: audio.fileName,
                generatedAt: audio.generatedAt,
                voice: audio.voice,
                durationMs: audio.durationMs
              },
              authContext.teacher.id,
              historyDatabasePath,
              legacyHistoryPath
            );
          }

          logRouteCompletion(logger, "audio.generate", {
            route: "/api/audio",
            teacherId: authContext.teacher.id,
            historyId: result.value.historyId,
            providerUsed: audio.meta.providerUsed,
            durationMs: Math.round(performance.now() - startedAt),
            audioDurationMs: audio.meta.durationMs
          });
          sendJson(response, 200, audio);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Audio generation failed.";
          logger.error("audio.generate.failed", {
            route: "/api/audio",
            teacherId: authContext.teacher.id,
            durationMs: Math.round(performance.now() - startedAt),
            error: message
          });
          sendJson(response, 502, { error: message });
        }

        return;
      }
    }

    if (
      request.method === "GET" &&
      url.pathname.startsWith("/generated-audio/")
    ) {
      await serveFileFromRoot(
        response,
        generatedAudioRoot,
        url.pathname.replace("/generated-audio/", "")
      );
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      sendJson(response, 404, { error: "Not found." });
      return;
    }

    if (request.method === "GET") {
      await serveFileFromRoot(response, frontendRoot, url.pathname, "index.html");
      return;
    }

    sendJson(response, 404, { error: "Not found." });
  });
}

export async function startServer(
  options: StartServerOptions = {}
): Promise<{ server: Server; port: number }> {
  const env = options.env ?? loadEnvironmentFiles(projectRoot, process.env);
  const logger = options.logger ?? createLogger();
  const port = options.port ?? Number(env.PORT || 3000);

  validateEnvironmentOrThrow(env);
  await runStartupChecks(
    env,
    logger,
    options.historyDatabasePath,
    options.legacyHistoryPath
  );

  const server = createApp({
    ...options,
    env,
    port,
    logger
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, () => {
      const address = server.address();
      const resolvedPort =
        typeof address === "object" && address ? address.port : port;
      logger.info("server.started", {
        port: resolvedPort,
        historyDatabasePath: options.historyDatabasePath || "default"
      });
      resolve({ server, port: resolvedPort });
    });
  });
}

async function stopOnSignal(
  server: Server,
  historyDatabasePath?: string
): Promise<void> {
  await closeAuthStore(historyDatabasePath);
  await closeLessonHistoryStore(historyDatabasePath);

  return new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

const entryFile = process.argv[1] ? resolve(process.argv[1]) : "";

if (entryFile === __filename) {
  startServer()
    .then(({ server, port }) => {
      console.log(`AI Lesson Builder running at http://localhost:${port}`);

      for (const signal of ["SIGINT", "SIGTERM"] as const) {
        process.once(signal, async () => {
          await stopOnSignal(server);
          process.exit(0);
        });
      }
    })
    .catch((error) => {
      const message =
        error instanceof Error ? error.message : "Server startup failed.";
      console.error(message);
      process.exit(1);
    });
}
