import test from "node:test";
import assert from "node:assert/strict";
import { evaluateLessonDraft } from "../../backend/src/services/lesson-evaluation.ts";

test("evaluateLessonDraft returns a complete score matrix", () => {
  const evaluation = evaluateLessonDraft(
    {
      topic: "Food",
      level: "B2",
      goal: "practise follow-up questions"
    },
    {
      title: "Food Lesson",
      outline: [
        "Discuss food habits",
        "Teach language for follow-up questions",
        "Students practise in pairs",
        "Students finish with a discussion task"
      ],
      exercises: [
        {
          type: "discussion",
          title: "Pair Task",
          content: "Students ask follow-up questions in pairs while discussing food choices."
        }
      ],
      audioScript:
        "Welcome to this food lesson. Students will practise useful language and finish with a speaking task."
    }
  );

  assert.ok(evaluation.relevance >= 1 && evaluation.relevance <= 5);
  assert.ok(evaluation.cefrFit >= 1 && evaluation.cefrFit <= 5);
  assert.ok(evaluation.teacherUsefulness >= 1 && evaluation.teacherUsefulness <= 5);
  assert.ok(evaluation.exerciseQuality >= 1 && evaluation.exerciseQuality <= 5);
  assert.ok(evaluation.audioClarity >= 1 && evaluation.audioClarity <= 5);
  assert.match(evaluation.summary, /teacher usefulness/i);
});
