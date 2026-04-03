import type {
  ExerciseItem,
  LessonDraft
} from "../../../shared/types/lesson.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned || undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => normalizeText(item))
    .filter((item): item is string => Boolean(item));
}

function normalizeExercise(value: unknown): ExerciseItem | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const type = normalizeText(value.type);
  const title = normalizeText(value.title);
  const content = normalizeText(value.content);

  if (!type || !title || !content) {
    return undefined;
  }

  return { type, title, content };
}

function normalizeExercises(value: unknown): ExerciseItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => normalizeExercise(item))
    .filter((item): item is ExerciseItem => Boolean(item));
}

function extractJsonPayload(raw: string): string {
  const fencedMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);

  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }

  const firstBrace = raw.indexOf("{");
  const lastBrace = raw.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) {
    throw new Error("AI response did not contain JSON.");
  }

  return raw.slice(firstBrace, lastBrace + 1);
}

export function parseLessonResponse(
  raw: string,
  fallback: LessonDraft
): LessonDraft {
  const parsed = JSON.parse(extractJsonPayload(raw));

  if (!isRecord(parsed)) {
    throw new Error("AI response must be a JSON object.");
  }

  const title = normalizeText(parsed.title) || fallback.title;
  const outline = normalizeStringArray(parsed.outline);
  const exercises = normalizeExercises(parsed.exercises);
  const audioScript = normalizeText(parsed.audioScript) || fallback.audioScript;

  return {
    title,
    outline: outline.length > 0 ? outline : fallback.outline,
    exercises: exercises.length > 0 ? exercises : fallback.exercises,
    audioScript
  };
}

export function parseExerciseResponse(
  raw: string,
  fallback: ExerciseItem
): ExerciseItem {
  const parsed = JSON.parse(extractJsonPayload(raw));
  return normalizeExercise(parsed) || fallback;
}
