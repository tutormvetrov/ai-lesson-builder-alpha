import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import type {
  AuthSessionResponse,
  RegisterTeacherRequest,
  TeacherAccount
} from "../../../shared/types/lesson.ts";
import { getAppConfig } from "../config/app-config.ts";

const defaultDatabasePath = fileURLToPath(
  new URL("../../data/lesson-history.sqlite", import.meta.url)
);

interface TeacherRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  password_salt: string;
  created_at: string;
  last_login_at: string | null;
}

interface SessionRow {
  id: string;
  teacher_id: string;
  expires_at: string;
}

const databaseCache = new Map<string, DatabaseSync>();

function getDatabasePath(databasePath = defaultDatabasePath): string {
  return databasePath;
}

function getDatabase(databasePath = defaultDatabasePath): DatabaseSync {
  const resolvedPath = getDatabasePath(databasePath);
  const cached = databaseCache.get(resolvedPath);

  if (cached) {
    return cached;
  }

  mkdirSync(dirname(resolvedPath), { recursive: true });
  const database = new DatabaseSync(resolvedPath);

  database.exec(`
    CREATE TABLE IF NOT EXISTS teacher_accounts (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );
    CREATE TABLE IF NOT EXISTS teacher_sessions (
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (teacher_id) REFERENCES teacher_accounts(id)
    );
    CREATE INDEX IF NOT EXISTS idx_teacher_sessions_expires_at
      ON teacher_sessions(expires_at);
  `);

  databaseCache.set(resolvedPath, database);
  return database;
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

function mapTeacher(row: TeacherRow): TeacherAccount {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at
  };
}

function validateCredentialInput(input: RegisterTeacherRequest): string | undefined {
  if (!input.email.trim()) {
    return "Email is required.";
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    return "Email must look like a valid address.";
  }

  if (input.password.length < 8) {
    return "Password must be at least 8 characters long.";
  }

  return undefined;
}

export async function initializeAuthStore(databasePath = defaultDatabasePath): Promise<void> {
  getDatabase(databasePath);
}

export async function cleanupExpiredAuthSessions(
  databasePath = defaultDatabasePath,
  now = new Date().toISOString()
): Promise<void> {
  getDatabase(databasePath)
    .prepare("DELETE FROM teacher_sessions WHERE expires_at <= ?")
    .run(now);
}

export async function hasTeacherAccounts(
  databasePath = defaultDatabasePath
): Promise<boolean> {
  const row = getDatabase(databasePath)
    .prepare("SELECT COUNT(*) AS count FROM teacher_accounts")
    .get() as { count: number };

  return Number(row.count) > 0;
}

export async function registerTeacherAccount(
  input: RegisterTeacherRequest,
  options: {
    databasePath?: string;
    allowWhenAccountsExist?: boolean;
  } = {}
): Promise<TeacherAccount> {
  const validationError = validateCredentialInput(input);

  if (validationError) {
    throw new Error(validationError);
  }

  const databasePath = options.databasePath || defaultDatabasePath;
  const database = getDatabase(databasePath);
  const accountsExist = await hasTeacherAccounts(databasePath);

  if (accountsExist && !options.allowWhenAccountsExist) {
    throw new Error("Teacher registration is closed. Ask an existing teacher to create accounts.");
  }

  const email = input.email.trim().toLowerCase();
  const displayName = (input.displayName || email.split("@")[0] || "Teacher").trim();
  const salt = randomBytes(16).toString("hex");
  const passwordHash = hashPassword(input.password, salt);
  const row: TeacherRow = {
    id: randomUUID(),
    email,
    display_name: displayName,
    password_hash: passwordHash,
    password_salt: salt,
    created_at: new Date().toISOString(),
    last_login_at: null
  };

  try {
    database
      .prepare(`
        INSERT INTO teacher_accounts (
          id, email, display_name, password_hash, password_salt, created_at, last_login_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        row.id,
        row.email,
        row.display_name,
        row.password_hash,
        row.password_salt,
        row.created_at,
        row.last_login_at
      );
  } catch {
    throw new Error("A teacher account with this email already exists.");
  }

  return mapTeacher(row);
}

export async function authenticateTeacher(
  email: string,
  password: string,
  databasePath = defaultDatabasePath
): Promise<TeacherAccount | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const row = getDatabase(databasePath)
    .prepare(`
      SELECT id, email, display_name, password_hash, password_salt, created_at, last_login_at
      FROM teacher_accounts
      WHERE email = ?
    `)
    .get(normalizedEmail) as TeacherRow | undefined;

  if (!row) {
    return null;
  }

  const providedHash = hashPassword(password, row.password_salt);
  const matches = timingSafeEqual(
    Buffer.from(providedHash, "hex"),
    Buffer.from(row.password_hash, "hex")
  );

  if (!matches) {
    return null;
  }

  const now = new Date().toISOString();
  getDatabase(databasePath)
    .prepare("UPDATE teacher_accounts SET last_login_at = ? WHERE id = ?")
    .run(now, row.id);

  return {
    ...mapTeacher(row),
    lastLoginAt: now
  };
}

export async function createTeacherSession(
  teacherId: string,
  databasePath = defaultDatabasePath,
  sessionDays = getAppConfig().authSessionDays
): Promise<{ token: string; expiresAt: string }> {
  const token = randomUUID();
  const createdAt = new Date();
  const expiresAt = new Date(
    createdAt.getTime() + sessionDays * 24 * 60 * 60 * 1000
  ).toISOString();

  getDatabase(databasePath)
    .prepare(`
      INSERT INTO teacher_sessions (id, teacher_id, created_at, expires_at)
      VALUES (?, ?, ?, ?)
    `)
    .run(token, teacherId, createdAt.toISOString(), expiresAt);

  return { token, expiresAt };
}

export async function deleteTeacherSession(
  token: string,
  databasePath = defaultDatabasePath
): Promise<void> {
  getDatabase(databasePath)
    .prepare("DELETE FROM teacher_sessions WHERE id = ?")
    .run(token);
}

export async function getSessionFromToken(
  token: string,
  databasePath = defaultDatabasePath
): Promise<AuthSessionResponse> {
  await cleanupExpiredAuthSessions(databasePath);

  const session = getDatabase(databasePath)
    .prepare(`
      SELECT s.id, s.teacher_id, s.expires_at
      FROM teacher_sessions s
      WHERE s.id = ?
    `)
    .get(token) as SessionRow | undefined;

  if (!session) {
    return {
      authenticated: false,
      bootstrapRequired: !(await hasTeacherAccounts(databasePath))
    };
  }

  const teacher = getDatabase(databasePath)
    .prepare(`
      SELECT id, email, display_name, password_hash, password_salt, created_at, last_login_at
      FROM teacher_accounts
      WHERE id = ?
    `)
    .get(session.teacher_id) as TeacherRow | undefined;

  if (!teacher) {
    return {
      authenticated: false,
      bootstrapRequired: !(await hasTeacherAccounts(databasePath))
    };
  }

  return {
    authenticated: true,
    bootstrapRequired: false,
    teacher: mapTeacher(teacher),
    sessionExpiresAt: session.expires_at
  };
}

export async function closeAuthStore(databasePath = defaultDatabasePath): Promise<void> {
  const resolvedPath = getDatabasePath(databasePath);
  const database = databaseCache.get(resolvedPath);

  if (!database) {
    return;
  }

  database.close();
  databaseCache.delete(resolvedPath);
}
