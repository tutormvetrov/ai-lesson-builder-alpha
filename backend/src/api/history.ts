import {
  isCEFRLevel,
  type DeleteHistoryRequest,
  type LessonGenerationMode,
  type LessonGenerationSource,
  type ProviderUsed,
  type SaveHistoryRequest
} from "../../../shared/types/lesson.ts";

type ValidationResult =
  | { ok: true; value: DeleteHistoryRequest }
  | { ok: false; error: string };

export function validateDeleteHistoryRequest(
  payload: unknown
): ValidationResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const input = payload as Record<string, unknown>;

  if (!Array.isArray(input.ids)) {
    return { ok: false, error: "History delete request must include an ids array." };
  }

  const ids = input.ids
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);

  if (ids.length === 0) {
    return { ok: false, error: "Select at least one lesson to delete." };
  }

  return {
    ok: true,
    value: {
      ids: Array.from(new Set(ids))
    }
  };
}

type SaveValidationResult =
  | { ok: true; value: SaveHistoryRequest }
  | { ok: false; error: string };

const generationSources: LessonGenerationSource[] = [
  "ollama",
  "fallback",
  "stub"
];
const generationModes: LessonGenerationMode[] = ["auto", "stub", "ollama"];
const providerValues: ProviderUsed[] = [
  "ollama",
  "deterministic-builder",
  "windows-sapi"
];

function normalizeStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const items = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);

  return items.length > 0 ? items : null;
}

export function validateSaveHistoryRequest(
  payload: unknown
): SaveValidationResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const input = payload as Record<string, unknown>;
  const request = input.request;
  const lesson = input.lesson;

  if (!request || typeof request !== "object") {
    return { ok: false, error: "Saved history must include a request object." };
  }

  if (!lesson || typeof lesson !== "object") {
    return { ok: false, error: "Saved history must include a lesson object." };
  }

  const requestInput = request as Record<string, unknown>;
  const lessonInput = lesson as Record<string, unknown>;
  const topic =
    typeof requestInput.topic === "string" ? requestInput.topic.trim() : "";
  const goal =
    typeof requestInput.goal === "string" ? requestInput.goal.trim() : undefined;

  if (!topic) {
    return { ok: false, error: "Topic is required to save a lesson." };
  }

  if (
    typeof requestInput.level !== "string" ||
    !isCEFRLevel(requestInput.level)
  ) {
    return { ok: false, error: "Saved lesson must include a valid CEFR level." };
  }

  const title =
    typeof lessonInput.title === "string" ? lessonInput.title.trim() : "";
  const outline = normalizeStringArray(lessonInput.outline);
  const audioScript =
    typeof lessonInput.audioScript === "string"
      ? lessonInput.audioScript.trim()
      : "";

  if (!title) {
    return { ok: false, error: "Lesson title is required." };
  }

  if (!outline) {
    return { ok: false, error: "Lesson outline must include at least one step." };
  }

  if (!audioScript) {
    return { ok: false, error: "Audio script is required." };
  }

  if (!Array.isArray(lessonInput.exercises) || lessonInput.exercises.length === 0) {
    return {
      ok: false,
      error: "Lesson must include at least one exercise before saving."
    };
  }

  const exercises = lessonInput.exercises
    .map((exercise) => {
      if (!exercise || typeof exercise !== "object") {
        return null;
      }

      const inputExercise = exercise as Record<string, unknown>;
      const type =
        typeof inputExercise.type === "string" ? inputExercise.type.trim() : "";
      const exerciseTitle =
        typeof inputExercise.title === "string"
          ? inputExercise.title.trim()
          : "";
      const content =
        typeof inputExercise.content === "string"
          ? inputExercise.content.trim()
          : "";

      if (!type || !exerciseTitle || !content) {
        return null;
      }

      return {
        type,
        title: exerciseTitle,
        content
      };
    })
    .filter(Boolean);

  if (exercises.length !== lessonInput.exercises.length) {
    return {
      ok: false,
      error: "Every exercise must include type, title, and content."
    };
  }

  const generation =
    lessonInput.generation && typeof lessonInput.generation === "object"
      ? (lessonInput.generation as Record<string, unknown>)
      : null;
  const meta =
    lessonInput.meta && typeof lessonInput.meta === "object"
      ? (lessonInput.meta as Record<string, unknown>)
      : null;
  const evaluation =
    lessonInput.evaluation && typeof lessonInput.evaluation === "object"
      ? (lessonInput.evaluation as Record<string, unknown>)
      : null;

  if (!generation || !meta || !evaluation) {
    return {
      ok: false,
      error: "Saved lesson must preserve generation, meta, and evaluation data."
    };
  }

  if (
    typeof generation.source !== "string" ||
    !generationSources.includes(generation.source as LessonGenerationSource)
  ) {
    return { ok: false, error: "Saved lesson has an invalid generation source." };
  }

  if (typeof generation.detail !== "string" || !generation.detail.trim()) {
    return {
      ok: false,
      error: "Saved lesson must include generation detail text."
    };
  }

  if (
    typeof meta.providerUsed !== "string" ||
    !providerValues.includes(meta.providerUsed as ProviderUsed)
  ) {
    return { ok: false, error: "Saved lesson has an invalid provider value." };
  }

  if (
    meta.generationMode !== undefined &&
    (typeof meta.generationMode !== "string" ||
      !generationModes.includes(meta.generationMode as LessonGenerationMode))
  ) {
    return { ok: false, error: "Saved lesson has an invalid generation mode." };
  }

  if (typeof meta.durationMs !== "number" || Number.isNaN(meta.durationMs)) {
    return {
      ok: false,
      error: "Saved lesson must include a numeric generation duration."
    };
  }

  const evaluationKeys = [
    "relevance",
    "cefrFit",
    "teacherUsefulness",
    "exerciseQuality",
    "audioClarity"
  ] as const;

  for (const key of evaluationKeys) {
    if (
      typeof evaluation[key] !== "number" ||
      Number.isNaN(evaluation[key] as number)
    ) {
      return { ok: false, error: `Saved lesson evaluation is missing ${key}.` };
    }
  }

  if (typeof evaluation.summary !== "string" || !evaluation.summary.trim()) {
    return {
      ok: false,
      error: "Saved lesson must include an evaluation summary."
    };
  }

  return {
    ok: true,
    value: {
      historyId:
        typeof input.historyId === "string" && input.historyId.trim()
          ? input.historyId.trim()
          : undefined,
      request: {
        topic,
        level: requestInput.level,
        goal: goal || undefined
      },
      lesson: {
        title,
        outline,
        exercises,
        audioScript,
        generation: {
          source: generation.source,
          detail: generation.detail.trim(),
          durationMs:
            typeof generation.durationMs === "number"
              ? generation.durationMs
              : undefined,
          generationMode:
            typeof generation.generationMode === "string"
              ? generation.generationMode
              : undefined,
          providerUsed:
            typeof generation.providerUsed === "string"
              ? generation.providerUsed
              : undefined,
          fallbackReason:
            typeof generation.fallbackReason === "string" &&
            generation.fallbackReason.trim()
              ? generation.fallbackReason.trim()
              : undefined
        },
        meta: {
          generationMode:
            typeof meta.generationMode === "string"
              ? meta.generationMode
              : undefined,
          providerUsed: meta.providerUsed,
          fallbackReason:
            typeof meta.fallbackReason === "string" && meta.fallbackReason.trim()
              ? meta.fallbackReason.trim()
              : undefined,
          durationMs: meta.durationMs
        },
        evaluation: {
          relevance: evaluation.relevance,
          cefrFit: evaluation.cefrFit,
          teacherUsefulness: evaluation.teacherUsefulness,
          exerciseQuality: evaluation.exerciseQuality,
          audioClarity: evaluation.audioClarity,
          summary: evaluation.summary.trim()
        }
      }
    }
  };
}
