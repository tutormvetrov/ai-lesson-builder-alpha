import type { AudioRequest } from "../../../shared/types/lesson.ts";

type ValidationResult =
  | { ok: true; value: AudioRequest }
  | { ok: false; error: string };

export function validateAudioRequest(payload: unknown): ValidationResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const input = payload as Record<string, unknown>;
  const text = typeof input.text === "string" ? input.text.trim() : "";
  const voice = typeof input.voice === "string" ? input.voice.trim() : "";
  const rate = typeof input.rate === "number" ? input.rate : 0;
  const historyId =
    typeof input.historyId === "string" ? input.historyId.trim() : "";

  if (!text) {
    return { ok: false, error: "Audio text is required." };
  }

  if (text.length > 3000) {
    return { ok: false, error: "Audio text is too long for the MVP audio endpoint." };
  }

  if (!Number.isFinite(rate) || rate < -5 || rate > 5) {
    return { ok: false, error: "Audio rate must be between -5 and 5." };
  }

  return {
    ok: true,
    value: {
      text,
      voice: voice || undefined,
      rate,
      historyId: historyId || undefined
    }
  };
}
