import test from "node:test";
import assert from "node:assert/strict";
import { getAIHealth } from "../../backend/src/services/ai-health.ts";

test("getAIHealth reports stub mode as disabled", async () => {
  const health = await getAIHealth({
    mode: "stub",
    ollamaBaseUrl: "http://localhost:11434",
    ollamaKeepAlive: "10m",
    ollamaModel: "qwen2.5:3b",
    ollamaTimeoutMs: 30000
  });

  assert.equal(health.status, "disabled");
  assert.equal(health.fallbackEnabled, false);
});

test("getAIHealth reports fallback when auto mode cannot reach ollama", async () => {
  const health = await getAIHealth({
    mode: "auto",
    ollamaBaseUrl: "http://127.0.0.1:1",
    ollamaKeepAlive: "10m",
    ollamaModel: "qwen2.5:3b",
    ollamaTimeoutMs: 50
  });

  assert.equal(health.status, "fallback");
  assert.equal(health.fallbackEnabled, true);
});
