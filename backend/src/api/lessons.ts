import {
  isCEFRLevel,
  type LessonRequest
} from "../../../shared/types/lesson.ts";

type ValidationResult =
  | { ok: true; value: LessonRequest }
  | { ok: false; error: string };

export function validateLessonRequest(payload: unknown): ValidationResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const input = payload as Record<string, unknown>;
  const topic = typeof input.topic === "string" ? input.topic.trim() : "";
  const level = typeof input.level === "string" ? input.level : "";
  const goal = typeof input.goal === "string" ? input.goal.trim() : "";

  if (!topic) {
    return { ok: false, error: "Topic is required." };
  }

  if (!isCEFRLevel(level)) {
    return {
      ok: false,
      error: "Level must be one of the supported CEFR values."
    };
  }

  return {
    ok: true,
    value: {
      topic,
      level,
      goal: goal || undefined
    }
  };
}
