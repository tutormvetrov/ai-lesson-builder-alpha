import test from "node:test";
import assert from "node:assert/strict";
import { validateAudioRequest } from "../../backend/src/api/audio.ts";

test("validateAudioRequest trims text and allows default rate", () => {
  const result = validateAudioRequest({
    text: "  Hello class.  "
  });

  assert.equal(result.ok, true);

  if (result.ok) {
    assert.equal(result.value.text, "Hello class.");
    assert.equal(result.value.rate, 0);
  }
});

test("validateAudioRequest rejects very long text", () => {
  const result = validateAudioRequest({
    text: "a".repeat(4000)
  });

  assert.equal(result.ok, false);
});
