import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  closeLessonHistoryStore,
  deleteLessonHistoryEntries,
  initializeLessonHistoryStore,
  listLessonHistory,
  saveEditedLessonHistory,
  saveLessonHistory
} from "../../backend/src/services/lesson-history.ts";

test("saveLessonHistory stores entries in SQLite and supports sorting", async (t) => {
  const tempDir = await mkdtemp(join(tmpdir(), "lesson-history-"));
  const databasePath = join(tempDir, "history.sqlite");

  t.after(async () => {
    await closeLessonHistoryStore(databasePath);
    await rm(tempDir, { recursive: true, force: true });
  });

  await initializeLessonHistoryStore(databasePath);

  await saveLessonHistory(
    {
      topic: "Food",
      level: "B2"
    },
    {
      title: "Food Lesson",
      outline: ["One"],
      exercises: [
        {
          type: "discussion",
          title: "Task",
          content: "Talk."
        }
      ],
      audioScript: "Hello",
      generation: {
        source: "ollama",
        detail: "Live"
      },
      meta: {
        generationMode: "auto",
        providerUsed: "ollama",
        durationMs: 1000
      },
      evaluation: {
        relevance: 5,
        cefrFit: 4,
        teacherUsefulness: 4,
        exerciseQuality: 4,
        audioClarity: 4,
        summary: "Strong"
      }
    },
    "teacher-1",
    databasePath
  );

  await saveLessonHistory(
    {
      topic: "Travel",
      level: "A2"
    },
    {
      title: "Travel Lesson",
      outline: ["One"],
      exercises: [
        {
          type: "discussion",
          title: "Task",
          content: "Talk."
        }
      ],
      audioScript: "Hello",
      generation: {
        source: "fallback",
        detail: "Fallback"
      },
      meta: {
        generationMode: "auto",
        providerUsed: "deterministic-builder",
        fallbackReason: "Ollama unavailable",
        durationMs: 1200
      },
      evaluation: {
        relevance: 4,
        cefrFit: 4,
        teacherUsefulness: 3,
        exerciseQuality: 3,
        audioClarity: 4,
        summary: "Solid"
      }
    },
    "teacher-1",
    databasePath
  );

  const dateSorted = await listLessonHistory({ teacherId: "teacher-1" }, databasePath);
  const topicSorted = await listLessonHistory(
    {
      teacherId: "teacher-1",
      sort: "topic_asc"
    },
    databasePath
  );

  assert.equal(dateSorted.total, 2);
  assert.equal(dateSorted.items[0].request.topic, "Travel");
  assert.equal(topicSorted.items[0].request.topic, "Food");
});

test("initializeLessonHistoryStore migrates legacy JSON into SQLite", async (t) => {
  const tempDir = await mkdtemp(join(tmpdir(), "lesson-history-migrate-"));
  const databasePath = join(tempDir, "history.sqlite");
  const legacyPath = join(tempDir, "history.json");

  t.after(async () => {
    await closeLessonHistoryStore(databasePath);
    await rm(tempDir, { recursive: true, force: true });
  });

  await writeFile(
    legacyPath,
    JSON.stringify([
      {
        id: "legacy-1",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        request: {
          topic: "Work",
          level: "B1"
        },
        lesson: {
          title: "Work Lesson",
          outline: ["Lead in"],
          exercises: [
            {
              type: "discussion",
              title: "Task",
              content: "Talk."
            }
          ],
          audioScript: "Welcome.",
          generation: {
            source: "fallback",
            detail: "Fallback"
          },
          meta: {
            generationMode: "auto",
            providerUsed: "deterministic-builder",
            fallbackReason: "Legacy fallback",
            durationMs: 900
          },
          evaluation: {
            relevance: 4,
            cefrFit: 4,
            teacherUsefulness: 4,
            exerciseQuality: 4,
            audioClarity: 4,
            summary: "Good"
          }
        },
        generationSource: "fallback",
        audio: null
      }
    ]),
    "utf8"
  );

  await initializeLessonHistoryStore(databasePath, legacyPath);
  const history = await listLessonHistory({}, databasePath, legacyPath);

  assert.equal(history.total, 1);
  assert.equal(history.items[0].id, "legacy-1");
  assert.equal(history.items[0].request.topic, "Work");
});

test("deleteLessonHistoryEntries removes only the selected teacher entries", async (t) => {
  const tempDir = await mkdtemp(join(tmpdir(), "lesson-history-delete-"));
  const databasePath = join(tempDir, "history.sqlite");

  t.after(async () => {
    await closeLessonHistoryStore(databasePath);
    await rm(tempDir, { recursive: true, force: true });
  });

  await initializeLessonHistoryStore(databasePath);

  const first = await saveLessonHistory(
    {
      topic: "Food",
      level: "B1"
    },
    {
      title: "Food Lesson",
      outline: ["One"],
      exercises: [{ type: "discussion", title: "Task", content: "Talk." }],
      audioScript: "Hello",
      generation: {
        source: "stub",
        detail: "Stub"
      },
      meta: {
        generationMode: "stub",
        providerUsed: "deterministic-builder",
        durationMs: 10
      },
      evaluation: {
        relevance: 4,
        cefrFit: 4,
        teacherUsefulness: 4,
        exerciseQuality: 4,
        audioClarity: 4,
        summary: "Good"
      }
    },
    "teacher-a",
    databasePath
  );

  await saveLessonHistory(
    {
      topic: "Travel",
      level: "B2"
    },
    {
      title: "Travel Lesson",
      outline: ["One"],
      exercises: [{ type: "discussion", title: "Task", content: "Talk." }],
      audioScript: "Hello",
      generation: {
        source: "stub",
        detail: "Stub"
      },
      meta: {
        generationMode: "stub",
        providerUsed: "deterministic-builder",
        durationMs: 11
      },
      evaluation: {
        relevance: 4,
        cefrFit: 4,
        teacherUsefulness: 4,
        exerciseQuality: 4,
        audioClarity: 4,
        summary: "Good"
      }
    },
    "teacher-b",
    databasePath
  );

  const deletedCount = await deleteLessonHistoryEntries(
    [first.id],
    "teacher-a",
    databasePath
  );
  const remainingA = await listLessonHistory({ teacherId: "teacher-a" }, databasePath);
  const remainingB = await listLessonHistory({ teacherId: "teacher-b" }, databasePath);

  assert.equal(deletedCount, 1);
  assert.equal(remainingA.total, 0);
  assert.equal(remainingB.total, 1);
});

test("saveEditedLessonHistory updates a saved draft and records editedAt", async (t) => {
  const tempDir = await mkdtemp(join(tmpdir(), "lesson-history-edit-"));
  const databasePath = join(tempDir, "history.sqlite");

  t.after(async () => {
    await closeLessonHistoryStore(databasePath);
    await rm(tempDir, { recursive: true, force: true });
  });

  await initializeLessonHistoryStore(databasePath);

  const original = await saveLessonHistory(
    {
      topic: "Travel",
      level: "B1",
      goal: "handle airport problems"
    },
    {
      title: "Travel Lesson",
      outline: ["Warm-up"],
      exercises: [{ type: "discussion", title: "Task", content: "Talk." }],
      audioScript: "Welcome",
      generation: {
        source: "fallback",
        detail: "Fallback"
      },
      meta: {
        generationMode: "auto",
        providerUsed: "deterministic-builder",
        durationMs: 25
      },
      evaluation: {
        relevance: 4,
        cefrFit: 4,
        teacherUsefulness: 4,
        exerciseQuality: 4,
        audioClarity: 4,
        summary: "Good"
      }
    },
    "teacher-save",
    databasePath
  );

  const saved = await saveEditedLessonHistory(
    {
      historyId: original.id,
      request: {
        topic: "Travel",
        level: "B1",
        goal: "handle airport problems"
      },
      lesson: {
        ...original.lesson,
        title: "Edited Travel Lesson",
        outline: ["Warm-up", "Problem-solving roleplay"],
        exercises: [
          {
            type: "roleplay",
            title: "Airport help desk",
            content: "Students resolve a missed-connection problem."
          }
        ],
        audioScript: "Welcome to the updated travel lesson."
      }
    },
    "teacher-save",
    databasePath
  );

  const history = await listLessonHistory({ teacherId: "teacher-save" }, databasePath);

  assert.equal(saved.id, original.id);
  assert.equal(saved.lesson.title, "Edited Travel Lesson");
  assert.equal(saved.editedAt !== null, true);
  assert.equal(history.total, 1);
  assert.equal(history.items[0].lesson.title, "Edited Travel Lesson");
  assert.equal(history.items[0].editedAt !== null, true);
});
