import type { AIHealthResponse } from "../../../shared/types/lesson.ts";
import {
  getLessonGenerationConfig,
  type LessonGenerationConfig
} from "../config/lesson-generation.ts";
import {
  checkOllamaAvailability,
  ensureOllamaModelPresent
} from "./ollama-client.ts";

export async function getAIHealth(
  config: LessonGenerationConfig = getLessonGenerationConfig()
): Promise<AIHealthResponse> {
  if (config.mode === "stub") {
    return {
      provider: "ollama",
      mode: config.mode,
      status: "disabled",
      model: config.ollamaModel,
      fallbackEnabled: false,
      detail: "Stub mode is enabled. The app will use the deterministic lesson builder."
    };
  }

  try {
    await checkOllamaAvailability(config);
    await ensureOllamaModelPresent(config);

    return {
      provider: "ollama",
      mode: config.mode,
      status: "available",
      model: config.ollamaModel,
      fallbackEnabled: config.mode === "auto",
      detail: `Live Ollama is available and ready with model ${config.ollamaModel}.`
    };
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown Ollama failure.";

    if (config.mode === "ollama") {
      return {
        provider: "ollama",
        mode: config.mode,
        status: "unavailable",
        model: config.ollamaModel,
        fallbackEnabled: false,
        detail: `Ollama is required but unavailable. ${reason}`
      };
    }

    return {
      provider: "ollama",
      mode: config.mode,
      status: "fallback",
      model: config.ollamaModel,
      fallbackEnabled: true,
      detail: `Ollama is unavailable, so auto mode will use fallback lesson drafts. ${reason}`
    };
  }
}
