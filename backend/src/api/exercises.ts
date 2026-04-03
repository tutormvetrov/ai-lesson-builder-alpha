import type {
  ExerciseRegenerationRequest
} from "../../../shared/types/lesson.ts";
import { validateLessonRequest } from "./lessons.ts";

type ValidationResult =
  | { ok: true; value: ExerciseRegenerationRequest }
  | { ok: false; error: string };

export function validateExerciseRegenerationRequest(
  payload: unknown
): ValidationResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const input = payload as Record<string, unknown>;
  const requestResult = validateLessonRequest(input.request);

  if (!requestResult.ok) {
    return requestResult;
  }

  const lesson = input.lesson;

  if (!lesson || typeof lesson !== "object") {
    return { ok: false, error: "Lesson context is required for exercise regeneration." };
  }

  const record = lesson as Record<string, unknown>;
  const title = typeof record.title === "string" ? record.title.trim() : "";
  const outline = Array.isArray(record.outline)
    ? record.outline.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  const exercises = Array.isArray(record.exercises)
    ? record.exercises
        .map((item) => {
          if (!item || typeof item !== "object") {
            return undefined;
          }

          const exercise = item as Record<string, unknown>;
          const type = typeof exercise.type === "string" ? exercise.type.trim() : "";
          const exerciseTitle =
            typeof exercise.title === "string" ? exercise.title.trim() : "";
          const content =
            typeof exercise.content === "string" ? exercise.content.trim() : "";

          if (!type || !exerciseTitle || !content) {
            return undefined;
          }

          return {
            type,
            title: exerciseTitle,
            content
          };
        })
        .filter(Boolean)
    : [];
  const audioScript =
    typeof record.audioScript === "string" ? record.audioScript.trim() : "";

  if (!title || outline.length === 0 || exercises.length === 0 || !audioScript) {
    return {
      ok: false,
      error: "Lesson context must include title, outline, at least one exercise, and audioScript."
    };
  }

  return {
    ok: true,
    value: {
      request: requestResult.value,
      lesson: {
        title,
        outline,
        exercises,
        audioScript
      }
    }
  };
}
