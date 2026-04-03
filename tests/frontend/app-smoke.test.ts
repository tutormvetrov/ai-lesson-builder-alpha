import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeAuthStore } from "../../backend/src/services/auth.ts";
import { closeLessonHistoryStore } from "../../backend/src/services/lesson-history.ts";
import { startServer } from "../../backend/src/server.ts";

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(undefined);
    });
  });
}

function getCookie(headers) {
  const setCookie = headers.get("set-cookie");
  return setCookie ? setCookie.split(";")[0] : "";
}

test("live app flow serves the app and protected endpoints after teacher login", async (t) => {
  const tempDir = await mkdtemp(join(tmpdir(), "lesson-builder-app-"));
  const historyDatabasePath = join(tempDir, "history.sqlite");
  const { server, port } = await startServer({
    port: 0,
    env: {
      ...process.env,
      PORT: "0",
      LESSON_GENERATION_MODE: "stub",
      OLLAMA_BASE_URL: "http://localhost:11434",
      OLLAMA_MODEL: "qwen2.5:3b",
      OLLAMA_TIMEOUT_MS: "30000"
    },
    historyDatabasePath
  });
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await closeServer(server);
    await closeAuthStore(historyDatabasePath);
    await closeLessonHistoryStore(historyDatabasePath);
    await rm(tempDir, { recursive: true, force: true });
  });

  const pageResponse = await fetch(baseUrl);
  const pageHtml = await pageResponse.text();
  assert.equal(pageResponse.status, 200);
  assert.match(pageHtml, /auth-form/);
  assert.match(pageHtml, /lesson-form/);
  assert.match(pageHtml, /delete-history-button/);
  assert.match(pageHtml, /save-lesson-button/);

  const bootstrapSessionResponse = await fetch(`${baseUrl}/api/auth/session`);
  const bootstrapSession = await bootstrapSessionResponse.json();
  assert.equal(bootstrapSession.authenticated, false);
  assert.equal(bootstrapSession.bootstrapRequired, true);

  const registerResponse = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: "teacher@example.com",
      password: "Secret123!",
      displayName: "Teacher One"
    })
  });
  const registerPayload = await registerResponse.json();
  const cookie = getCookie(registerResponse.headers);

  assert.equal(registerResponse.status, 201);
  assert.equal(registerPayload.authenticated, true);
  assert.ok(cookie.includes("lesson_builder_session="));

  const lessonResponse = await fetch(`${baseUrl}/api/lessons`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie
    },
    body: JSON.stringify({
      topic: "Food",
      level: "B2",
      goal: "practise follow-up questions"
    })
  });
  const lesson = await lessonResponse.json();
  assert.equal(lessonResponse.status, 200);
  assert.equal(typeof lesson.historyId, "string");
  assert.equal(typeof lesson.meta.durationMs, "number");
  assert.equal(lesson.meta.providerUsed, "deterministic-builder");

  const saveResponse = await fetch(`${baseUrl}/api/history/save`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie
    },
    body: JSON.stringify({
      historyId: lesson.historyId,
      request: {
        topic: "Food",
        level: "B2",
        goal: "practise follow-up questions"
      },
      lesson: {
        ...lesson,
        title: "Edited Food Lesson"
      }
    })
  });
  const savedEntry = await saveResponse.json();
  assert.equal(saveResponse.status, 200);
  assert.equal(savedEntry.entry.lesson.title, "Edited Food Lesson");
  assert.equal(typeof savedEntry.entry.editedAt, "string");

  const regenerateResponse = await fetch(`${baseUrl}/api/lessons/regenerate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie
    },
    body: JSON.stringify({
      topic: "Food",
      level: "B2",
      goal: "practise follow-up questions"
    })
  });
  const regeneratedLesson = await regenerateResponse.json();
  assert.equal(regenerateResponse.status, 200);
  assert.equal(typeof regeneratedLesson.historyId, "string");

  const exerciseResponse = await fetch(`${baseUrl}/api/exercises/regenerate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie
    },
    body: JSON.stringify({
      request: {
        topic: "Food",
        level: "B2",
        goal: "practise follow-up questions"
      },
      lesson: {
        title: lesson.title,
        outline: lesson.outline,
        exercises: lesson.exercises,
        audioScript: lesson.audioScript
      }
    })
  });
  const exercisePayload = await exerciseResponse.json();
  assert.equal(exerciseResponse.status, 200);
  assert.equal(typeof exercisePayload.exercise.title, "string");
  assert.equal(typeof exercisePayload.meta.durationMs, "number");

  const historyResponse = await fetch(
    `${baseUrl}/api/history?topic=Food&sort=date_desc`,
    {
      headers: {
        Cookie: cookie
      }
    }
  );
  const history = await historyResponse.json();
  assert.equal(historyResponse.status, 200);
  assert.ok(history.total >= 2);
  assert.equal(history.items.some((item) => item.lesson.title === "Edited Food Lesson"), true);

  const deleteHistoryResponse = await fetch(`${baseUrl}/api/history/delete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie
    },
    body: JSON.stringify({
      ids: [history.items[0].id]
    })
  });
  const deleteHistoryPayload = await deleteHistoryResponse.json();
  assert.equal(deleteHistoryResponse.status, 200);
  assert.equal(deleteHistoryPayload.deletedCount, 1);

  const historyAfterDeleteResponse = await fetch(`${baseUrl}/api/history`, {
    headers: {
      Cookie: cookie
    }
  });
  const historyAfterDelete = await historyAfterDeleteResponse.json();
  assert.equal(historyAfterDeleteResponse.status, 200);
  assert.equal(historyAfterDelete.total, history.total - 1);

  if (process.platform === "win32") {
    const voicesResponse = await fetch(`${baseUrl}/api/audio/voices`, {
      headers: {
        Cookie: cookie
      }
    });
    const voices = await voicesResponse.json();
    assert.equal(voicesResponse.status, 200);
    assert.ok(Array.isArray(voices));

    const audioResponse = await fetch(`${baseUrl}/api/audio`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie
      },
      body: JSON.stringify({
        text: lesson.audioScript,
        historyId: lesson.historyId
      })
    });
    const audio = await audioResponse.json();
    assert.equal(audioResponse.status, 200);
    assert.equal(typeof audio.audioUrl, "string");
    assert.equal(audio.meta.providerUsed, "windows-sapi");
  }
});
