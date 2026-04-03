import test from "node:test";
import assert from "node:assert/strict";
import { validateLessonRequest } from "../../backend/src/api/lessons.ts";

test("validateLessonRequest trims topic and goal", () => {
  const result = validateLessonRequest({
    topic: "  Food  ",
    level: "B1",
    goal: "  practise restaurant small talk  "
  });

  assert.equal(result.ok, true);

  if (result.ok) {
    assert.equal(result.value.topic, "Food");
    assert.equal(result.value.goal, "practise restaurant small talk");
  }
});

test("validateLessonRequest rejects unsupported levels", () => {
  const result = validateLessonRequest({
    topic: "Food",
    level: "Z9"
  });

  assert.equal(result.ok, false);

  if (!result.ok) {
    assert.match(result.error, /CEFR/i);
  }
});
