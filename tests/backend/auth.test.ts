import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  authenticateTeacher,
  closeAuthStore,
  createTeacherSession,
  getSessionFromToken,
  hasTeacherAccounts,
  initializeAuthStore,
  registerTeacherAccount
} from "../../backend/src/services/auth.ts";

test("registerTeacherAccount bootstraps the first teacher and creates sessions", async (t) => {
  const tempDir = await mkdtemp(join(tmpdir(), "auth-store-"));
  const databasePath = join(tempDir, "auth.sqlite");

  t.after(async () => {
    await closeAuthStore(databasePath);
    await rm(tempDir, { recursive: true, force: true });
  });

  await initializeAuthStore(databasePath);
  assert.equal(await hasTeacherAccounts(databasePath), false);

  const teacher = await registerTeacherAccount(
    {
      email: "teacher@example.com",
      password: "Secret123!",
      displayName: "Teacher One"
    },
    {
      databasePath
    }
  );

  assert.equal(teacher.email, "teacher@example.com");
  assert.equal(await hasTeacherAccounts(databasePath), true);

  const authenticatedTeacher = await authenticateTeacher(
    "teacher@example.com",
    "Secret123!",
    databasePath
  );
  assert.equal(authenticatedTeacher?.id, teacher.id);

  const session = await createTeacherSession(teacher.id, databasePath, 7);
  const sessionInfo = await getSessionFromToken(session.token, databasePath);
  assert.equal(sessionInfo.authenticated, true);
  assert.equal(sessionInfo.teacher?.email, teacher.email);
});
