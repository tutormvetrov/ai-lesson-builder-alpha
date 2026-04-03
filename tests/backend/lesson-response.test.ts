import test from "node:test";
import assert from "node:assert/strict";
import { parseLessonResponse } from "../../backend/src/services/lesson-response.ts";

test("parseLessonResponse extracts lesson JSON from fenced output", () => {
  const fallback = {
    title: "Fallback",
    outline: ["Fallback outline"],
    exercises: [
      {
        type: "fallback",
        title: "Fallback exercise",
        content: "Fallback content"
      }
    ],
    audioScript: "Fallback audio"
  };

  const result = parseLessonResponse(
    '```json\n{"title":"Food Lesson","outline":["Lead-in","Language focus"],"exercises":[{"type":"discussion","title":"Mini debate","content":"Students compare food habits."}],"audioScript":"Welcome to the food lesson."}\n```',
    fallback
  );

  assert.equal(result.title, "Food Lesson");
  assert.deepEqual(result.outline, ["Lead-in", "Language focus"]);
  assert.equal(result.exercises[0].title, "Mini debate");
  assert.equal(result.audioScript, "Welcome to the food lesson.");
});

test("parseLessonResponse falls back when AI fields are missing", () => {
  const fallback = {
    title: "Fallback",
    outline: ["Fallback outline"],
    exercises: [
      {
        type: "fallback",
        title: "Fallback exercise",
        content: "Fallback content"
      }
    ],
    audioScript: "Fallback audio"
  };

  const result = parseLessonResponse('{"title":"Custom title"}', fallback);

  assert.equal(result.title, "Custom title");
  assert.deepEqual(result.outline, fallback.outline);
  assert.deepEqual(result.exercises, fallback.exercises);
  assert.equal(result.audioScript, fallback.audioScript);
});
