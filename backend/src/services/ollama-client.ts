import type {
  ExerciseItem,
  LessonDraft,
  LessonRequest
} from "../../../shared/types/lesson.ts";
import type { LessonGenerationConfig } from "../config/lesson-generation.ts";
import { buildExerciseDraft, buildLessonDraft } from "./lesson-builder.ts";
import {
  buildExerciseRegenerationPrompt,
  buildLessonPrompt
} from "./lesson-prompt.ts";
import {
  parseExerciseResponse,
  parseLessonResponse
} from "./lesson-response.ts";

interface OllamaGenerateResponse {
  response?: string;
}

interface OllamaTagsResponse {
  models?: Array<{
    name?: string;
  }>;
}

function buildOllamaRequestError(
  error: unknown,
  config: LessonGenerationConfig
): Error {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return new Error(
      `Ollama timed out after ${config.ollamaTimeoutMs}ms for model ${config.ollamaModel}.`
    );
  }

  if (error instanceof Error) {
    return new Error(
      `Could not reach Ollama at ${config.ollamaBaseUrl}: ${error.message}`
    );
  }

  return new Error(`Could not reach Ollama at ${config.ollamaBaseUrl}.`);
}

function shouldRetry(error: Error): boolean {
  return /timed out|empty lesson response|status 5\d\d|Could not reach Ollama/i.test(
    error.message
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function requestOllamaOnce(
  prompt: string,
  config: LessonGenerationConfig,
  temperature = 0.4
): Promise<string> {
  let response: Response;

  try {
    response = await fetch(`${config.ollamaBaseUrl}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: config.ollamaModel,
        prompt,
        stream: false,
        format: "json",
        keep_alive: config.ollamaKeepAlive,
        options: {
          temperature
        }
      }),
      signal: AbortSignal.timeout(config.ollamaTimeoutMs)
    });
  } catch (error) {
    throw buildOllamaRequestError(error, config);
  }

  if (!response.ok) {
    throw new Error(`Ollama request failed with status ${response.status}.`);
  }

  const data = (await response.json()) as OllamaGenerateResponse;
  const raw = typeof data.response === "string" ? data.response : "";

  if (!raw.trim()) {
    throw new Error("Ollama returned an empty lesson response.");
  }

  return raw;
}

async function requestOllamaWithRetries(
  prompt: string,
  config: LessonGenerationConfig,
  temperature = 0.4
): Promise<string> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= config.ollamaRetryCount; attempt += 1) {
    try {
      return await requestOllamaOnce(prompt, config, temperature);
    } catch (error) {
      const normalizedError =
        error instanceof Error ? error : new Error("Unknown Ollama error.");
      lastError = normalizedError;

      if (
        attempt >= config.ollamaRetryCount ||
        !shouldRetry(normalizedError)
      ) {
        throw normalizedError;
      }

      await sleep(config.ollamaRetryDelayMs);
    }
  }

  throw lastError || new Error("Unknown Ollama error.");
}

export async function generateLessonWithOllama(
  input: LessonRequest,
  config: LessonGenerationConfig,
  options: { regenerate?: boolean } = {}
): Promise<LessonDraft> {
  const fallback = buildLessonDraft(input, {
    variant: options.regenerate ? "refresh" : "default"
  });
  const prompt = await buildLessonPrompt({
    ...input,
    regenerate: options.regenerate
  });
  const raw = await requestOllamaWithRetries(
    prompt,
    config,
    options.regenerate ? 0.7 : 0.4
  );
  return parseLessonResponse(raw, fallback);
}

export async function generateExerciseWithOllama(
  input: LessonRequest,
  lesson: LessonDraft,
  config: LessonGenerationConfig
): Promise<ExerciseItem> {
  const fallback = buildExerciseDraft(input, { variant: "refresh" });
  const prompt = await buildExerciseRegenerationPrompt({
    ...input,
    lesson
  });
  const raw = await requestOllamaWithRetries(prompt, config, 0.7);
  return parseExerciseResponse(raw, fallback);
}

export async function getOllamaTags(
  config: LessonGenerationConfig
): Promise<OllamaTagsResponse> {
  let response: Response;

  try {
    response = await fetch(`${config.ollamaBaseUrl}/api/tags`, {
      signal: AbortSignal.timeout(config.ollamaTimeoutMs)
    });
  } catch (error) {
    throw buildOllamaRequestError(error, config);
  }

  if (!response.ok) {
    throw new Error(`Ollama health check failed with status ${response.status}.`);
  }

  return (await response.json()) as OllamaTagsResponse;
}

export async function checkOllamaAvailability(
  config: LessonGenerationConfig
): Promise<void> {
  await getOllamaTags(config);
}

export async function ensureOllamaModelPresent(
  config: LessonGenerationConfig
): Promise<void> {
  const tags = await getOllamaTags(config);
  const modelNames = Array.isArray(tags.models)
    ? tags.models
        .map((model) => model.name || "")
        .filter(Boolean)
    : [];

  if (!modelNames.includes(config.ollamaModel)) {
    throw new Error(
      `Ollama model ${config.ollamaModel} is not installed. Available models: ${modelNames.join(", ") || "none"}.`
    );
  }
}
