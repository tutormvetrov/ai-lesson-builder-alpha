import test from "node:test";
import assert from "node:assert/strict";
import { buildLessonDraft } from "../../backend/src/services/lesson-builder.ts";

test("buildLessonDraft creates a teacher-friendly draft for independent users", () => {
  const draft = buildLessonDraft({
    topic: "Food",
    level: "B2",
    goal: "Teach users some unusual and rare culinary terms"
  });

  assert.equal(draft.title, "Food: Some unusual and rare culinary terms (B2)");
  assert.equal(draft.outline.length, 4);
  assert.equal(draft.exercises.length, 1);
  assert.match(draft.exercises[0].content, /culinary terms/i);
  assert.doesNotMatch(draft.exercises[0].content, /Teach users/i);
  assert.match(draft.audioScript, /culinary terms/i);
});

test("buildLessonDraft adapts the flow for basic levels", () => {
  const draft = buildLessonDraft({
    topic: "Travel",
    level: "A1"
  });

  assert.match(draft.outline[0], /simple questions/i);
  assert.match(draft.exercises[0].type, /structured-speaking/i);
});
