import test from "node:test";
import assert from "node:assert/strict";
import { validateEnvironment } from "../../backend/src/config/env-validation.ts";

test("validateEnvironment returns no errors for a valid local setup", () => {
  const errors = validateEnvironment({
    PORT: "3000",
    LESSON_GENERATION_MODE: "auto",
    OLLAMA_BASE_URL: "http://localhost:11434",
    OLLAMA_MODEL: "qwen2.5:3b",
    OLLAMA_TIMEOUT_MS: "30000"
  });

  assert.deepEqual(errors, []);
});

test("validateEnvironment rejects invalid port and generation mode", () => {
  const errors = validateEnvironment({
    PORT: "-1",
    LESSON_GENERATION_MODE: "bad-mode",
    OLLAMA_BASE_URL: "not-a-url",
    OLLAMA_MODEL: "",
    OLLAMA_TIMEOUT_MS: "0"
  });

  assert.ok(errors.length >= 3);
});
