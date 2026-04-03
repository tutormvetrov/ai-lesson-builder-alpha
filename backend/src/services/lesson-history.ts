import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import type {
  HistorySort,
  LessonHistoryAudioMetadata,
  LessonHistoryEntry,
  LessonHistoryListResponse,
  LessonHistoryQuery,
  LessonRequest,
  LessonResponse
} from "../../../shared/types/lesson.ts";

const defaultDatabasePath = fileURLToPath(
  new URL("../../data/lesson-history.sqlite", import.meta.url)
);
const legacyHistoryPath = fileURLToPath(
  new URL("../../data/lesson-history.json", import.meta.url)
);
const generatedAudioRoot = fileURLToPath(
  new URL("../../generated-audio/", import.meta.url)
);

interface HistoryRow {
  id: string;
  teacher_id: string | null;
  created_at: string;
  updated_at: string;
  edited_at: string | null;
  request_json: string;
  lesson_json: string;
  generation_source: LessonHistoryEntry["generationSource"];
  audio_json: string | null;
}

const databaseCache = new Map<string, DatabaseSync>();

function resolveDatabasePath(databasePath = defaultDatabasePath): string {
  return databasePath;
}

function getSortClause(sort: HistorySort = "date_desc"): string {
  switch (sort) {
    case "date_asc":
      return "updated_at ASC";
    case "topic_asc":
      return "topic COLLATE NOCASE ASC, updated_at DESC";
    case "topic_desc":
      return "topic COLLATE NOCASE DESC, updated_at DESC";
    case "level_asc":
      return "level ASC, updated_at DESC";
    case "source_asc":
      return "generation_source ASC, updated_at DESC";
    case "date_desc":
    default:
      return "updated_at DESC";
  }
}

function readLegacyEntries(pathToLegacyFile: string): LessonHistoryEntry[] {
  if (!pathToLegacyFile || !existsSync(pathToLegacyFile)) {
    return [];
  }

  try {
    const raw = readFileSync(pathToLegacyFile, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LessonHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function hydrateEntry(row: HistoryRow): LessonHistoryEntry {
  const request = JSON.parse(row.request_json) as LessonRequest;
  const lesson = JSON.parse(row.lesson_json) as LessonResponse;
  lesson.historyId = row.id;
  const audio = row.audio_json
    ? (JSON.parse(row.audio_json) as LessonHistoryAudioMetadata)
    : null;

  return {
    id: row.id,
    teacherId: row.teacher_id || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    editedAt: row.edited_at,
    request,
    lesson,
    generationSource: row.generation_source,
    audio
  };
}

function getDatabase(
  databasePath = defaultDatabasePath,
  legacyPath?: string
): DatabaseSync {
  const resolvedPath = resolveDatabasePath(databasePath);
  const cached = databaseCache.get(resolvedPath);

  if (cached) {
    return cached;
  }

  mkdirSync(dirname(resolvedPath), { recursive: true });
  const database = new DatabaseSync(resolvedPath);

  database.exec(`
    CREATE TABLE IF NOT EXISTS lesson_history (
      id TEXT PRIMARY KEY,
      teacher_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      edited_at TEXT,
      topic TEXT NOT NULL,
      level TEXT NOT NULL,
      goal TEXT,
      title TEXT NOT NULL,
      generation_source TEXT NOT NULL,
      request_json TEXT NOT NULL,
      lesson_json TEXT NOT NULL,
      audio_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_lesson_history_updated_at
      ON lesson_history(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_lesson_history_topic
      ON lesson_history(topic);
    CREATE INDEX IF NOT EXISTS idx_lesson_history_level
      ON lesson_history(level);
    CREATE INDEX IF NOT EXISTS idx_lesson_history_source
      ON lesson_history(generation_source);
  `);

  const columns = (
    database.prepare("PRAGMA table_info(lesson_history)").all() as Array<{
      name: string;
    }>
  ).map((column) => column.name);

  if (!columns.includes("teacher_id")) {
    database.exec("ALTER TABLE lesson_history ADD COLUMN teacher_id TEXT");
  }

  if (!columns.includes("edited_at")) {
    database.exec("ALTER TABLE lesson_history ADD COLUMN edited_at TEXT");
  }

  const total = Number(
    (
      database
        .prepare("SELECT COUNT(*) AS count FROM lesson_history")
        .get() as { count: number }
    ).count
  );

  if (total === 0) {
    const legacyEntries = readLegacyEntries(
      legacyPath ?? (resolvedPath === defaultDatabasePath ? legacyHistoryPath : "")
    );

    if (legacyEntries.length > 0) {
      const insertStatement = database.prepare(`
        INSERT OR IGNORE INTO lesson_history (
          id, teacher_id, created_at, updated_at, topic, level, goal, title,
          generation_source, request_json, lesson_json, audio_json, edited_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const entry of legacyEntries) {
        insertStatement.run(
          entry.id || randomUUID(),
          entry.teacherId || null,
          entry.createdAt,
          entry.updatedAt || entry.createdAt,
          entry.request.topic,
          entry.request.level,
          entry.request.goal || null,
          entry.lesson.title,
          entry.generationSource || entry.lesson.generation.source,
          JSON.stringify(entry.request),
          JSON.stringify(entry.lesson),
          entry.audio ? JSON.stringify(entry.audio) : null,
          entry.editedAt || null
        );
      }
    }
  }

  databaseCache.set(resolvedPath, database);
  return database;
}

function buildWhereClause(query: LessonHistoryQuery): {
  sql: string;
  values: Array<string>;
} {
  const conditions: string[] = [];
  const values: string[] = [];

  if (query.topic?.trim()) {
    conditions.push("topic LIKE ?");
    values.push(`%${query.topic.trim()}%`);
  }

  if (query.level) {
    conditions.push("level = ?");
    values.push(query.level);
  }

  if (query.teacherId) {
    conditions.push("teacher_id = ?");
    values.push(query.teacherId);
  }

  if (query.source) {
    conditions.push("generation_source = ?");
    values.push(query.source);
  }

  return {
    sql: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
    values
  };
}

export async function initializeLessonHistoryStore(
  databasePath = defaultDatabasePath,
  legacyPath?: string
): Promise<void> {
  getDatabase(databasePath, legacyPath);
}

export async function listLessonHistory(
  query: LessonHistoryQuery = {},
  databasePath = defaultDatabasePath,
  legacyPath?: string
): Promise<LessonHistoryListResponse> {
  const database = getDatabase(databasePath, legacyPath);
  const whereClause = buildWhereClause(query);
  const rows = database
    .prepare(
      `SELECT id, created_at, updated_at, request_json, lesson_json, generation_source, audio_json
              , teacher_id, edited_at
       FROM lesson_history
       ${whereClause.sql}
       ORDER BY ${getSortClause(query.sort)}`
    )
    .all(...whereClause.values) as HistoryRow[];
  const totalRow = database
    .prepare(`SELECT COUNT(*) AS count FROM lesson_history ${whereClause.sql}`)
    .get(...whereClause.values) as { count: number };

  return {
    items: rows.map((row) => hydrateEntry(row)),
    total: Number(totalRow.count)
  };
}

export async function saveLessonHistory(
  request: LessonRequest,
  lesson: LessonResponse,
  teacherId?: string,
  databasePath = defaultDatabasePath,
  legacyPath?: string
): Promise<LessonHistoryEntry> {
  const database = getDatabase(databasePath, legacyPath);
  const now = new Date().toISOString();
  const id = randomUUID();
  const entry: LessonHistoryEntry = {
    id,
    teacherId,
    createdAt: now,
    updatedAt: now,
    editedAt: null,
    request,
    lesson: {
      ...lesson,
      historyId: id
    },
    generationSource: lesson.generation.source,
    audio: null
  };

  database
    .prepare(`
      INSERT INTO lesson_history (
        id, teacher_id, created_at, updated_at, edited_at, topic, level, goal, title,
        generation_source, request_json, lesson_json, audio_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      entry.id,
      teacherId || null,
      entry.createdAt,
      entry.updatedAt,
      null,
      request.topic,
      request.level,
      request.goal || null,
      lesson.title,
      entry.generationSource,
      JSON.stringify(request),
      JSON.stringify({
        ...lesson,
        historyId: id
      }),
      null
    );

  return entry;
}

async function removeAudioFile(audio: LessonHistoryAudioMetadata | null | undefined) {
  if (!audio) {
    return;
  }

  const audioPath = resolve(generatedAudioRoot, basename(audio.fileName));

  if (audioPath.startsWith(generatedAudioRoot)) {
    await rm(audioPath, { force: true });
  }
}

export async function saveEditedLessonHistory(
  input: {
    historyId?: string;
    request: LessonRequest;
    lesson: LessonResponse;
  },
  teacherId?: string,
  databasePath = defaultDatabasePath,
  legacyPath?: string
): Promise<LessonHistoryEntry> {
  if (!input.historyId) {
    const entry = await saveLessonHistory(
      input.request,
      input.lesson,
      teacherId,
      databasePath,
      legacyPath
    );
    const editedAt = new Date().toISOString();
    const database = getDatabase(databasePath, legacyPath);

    database
      .prepare(
        teacherId
          ? "UPDATE lesson_history SET edited_at = ?, updated_at = ? WHERE id = ? AND teacher_id = ?"
          : "UPDATE lesson_history SET edited_at = ?, updated_at = ? WHERE id = ?"
      )
      .run(
        editedAt,
        editedAt,
        ...(teacherId ? [entry.id, teacherId] : [entry.id])
      );

    return {
      ...entry,
      updatedAt: editedAt,
      editedAt
    };
  }

  const database = getDatabase(databasePath, legacyPath);
  const row = (
    teacherId
      ? database
          .prepare(
            `SELECT id, teacher_id, created_at, updated_at, edited_at, request_json, lesson_json, generation_source, audio_json
             FROM lesson_history
             WHERE id = ? AND teacher_id = ?`
          )
          .get(input.historyId, teacherId)
      : database
          .prepare(
            `SELECT id, teacher_id, created_at, updated_at, edited_at, request_json, lesson_json, generation_source, audio_json
             FROM lesson_history
             WHERE id = ?`
          )
          .get(input.historyId)
  ) as HistoryRow | undefined;

  if (!row) {
    throw new Error("Saved lesson no longer exists in history.");
  }

  const previousLesson = JSON.parse(row.lesson_json) as LessonResponse;
  const previousAudio = row.audio_json
    ? (JSON.parse(row.audio_json) as LessonHistoryAudioMetadata)
    : null;
  const nextAudio =
    previousLesson.audioScript === input.lesson.audioScript ? previousAudio : null;

  if (previousAudio && !nextAudio) {
    await removeAudioFile(previousAudio);
  }

  const now = new Date().toISOString();
  database
    .prepare(
      teacherId
        ? `UPDATE lesson_history
           SET updated_at = ?, edited_at = ?, topic = ?, level = ?, goal = ?, title = ?,
               generation_source = ?, request_json = ?, lesson_json = ?, audio_json = ?
           WHERE id = ? AND teacher_id = ?`
        : `UPDATE lesson_history
           SET updated_at = ?, edited_at = ?, topic = ?, level = ?, goal = ?, title = ?,
               generation_source = ?, request_json = ?, lesson_json = ?, audio_json = ?
           WHERE id = ?`
    )
    .run(
      now,
      now,
      input.request.topic,
      input.request.level,
      input.request.goal || null,
      input.lesson.title,
      input.lesson.generation.source,
      JSON.stringify(input.request),
      JSON.stringify({
        ...input.lesson,
        historyId: input.historyId
      }),
      nextAudio ? JSON.stringify(nextAudio) : null,
      ...(teacherId ? [input.historyId, teacherId] : [input.historyId])
    );

  return {
    id: input.historyId,
    teacherId: row.teacher_id || undefined,
    createdAt: row.created_at,
    updatedAt: now,
    editedAt: now,
    request: input.request,
    lesson: {
      ...input.lesson,
      historyId: input.historyId
    },
    generationSource: input.lesson.generation.source,
    audio: nextAudio
  };
}

export async function updateLessonHistoryAudio(
  historyId: string,
  audio: LessonHistoryAudioMetadata,
  teacherId?: string,
  databasePath = defaultDatabasePath,
  legacyPath?: string
): Promise<void> {
  const database = getDatabase(databasePath, legacyPath);
  const now = new Date().toISOString();

  if (teacherId) {
    database
      .prepare(
        "UPDATE lesson_history SET updated_at = ?, audio_json = ? WHERE id = ? AND teacher_id = ?"
      )
      .run(now, JSON.stringify(audio), historyId, teacherId);
    return;
  }

  database
    .prepare(
      "UPDATE lesson_history SET updated_at = ?, audio_json = ? WHERE id = ?"
    )
    .run(now, JSON.stringify(audio), historyId);
}

export async function deleteLessonHistoryEntries(
  ids: string[],
  teacherId?: string,
  databasePath = defaultDatabasePath,
  legacyPath?: string
): Promise<number> {
  if (ids.length === 0) {
    return 0;
  }

  const database = getDatabase(databasePath, legacyPath);
  const placeholders = ids.map(() => "?").join(", ");
  const selectSql = teacherId
    ? `SELECT id, audio_json FROM lesson_history WHERE teacher_id = ? AND id IN (${placeholders})`
    : `SELECT id, audio_json FROM lesson_history WHERE id IN (${placeholders})`;
  const deleteSql = teacherId
    ? `DELETE FROM lesson_history WHERE teacher_id = ? AND id IN (${placeholders})`
    : `DELETE FROM lesson_history WHERE id IN (${placeholders})`;
  const parameters = teacherId ? [teacherId, ...ids] : ids;
  const rows = database
    .prepare(selectSql)
    .all(...parameters) as Array<{ id: string; audio_json: string | null }>;

  for (const row of rows) {
    if (!row.audio_json) {
      continue;
    }

    try {
      const audio = JSON.parse(row.audio_json) as LessonHistoryAudioMetadata;
      await removeAudioFile(audio);
    } catch {
      continue;
    }
  }

  const result = database.prepare(deleteSql).run(...parameters);
  return Number(result.changes || 0);
}

export async function claimLegacyHistoryForTeacher(
  teacherId: string,
  databasePath = defaultDatabasePath,
  legacyPath?: string
): Promise<number> {
  const database = getDatabase(databasePath, legacyPath);
  const result = database
    .prepare("UPDATE lesson_history SET teacher_id = ? WHERE teacher_id IS NULL")
    .run(teacherId);

  return Number(result.changes || 0);
}

export async function cleanupExpiredHistoryAndAudio(
  retentionDays: number,
  databasePath = defaultDatabasePath,
  legacyPath?: string
): Promise<number> {
  const database = getDatabase(databasePath, legacyPath);
  const cutoff = new Date(
    Date.now() - retentionDays * 24 * 60 * 60 * 1000
  ).toISOString();
  const expiredRows = database
    .prepare(
      "SELECT id, audio_json FROM lesson_history WHERE updated_at < ?"
    )
    .all(cutoff) as Array<{ id: string; audio_json: string | null }>;

  for (const row of expiredRows) {
    if (!row.audio_json) {
      continue;
    }

    try {
      const audio = JSON.parse(row.audio_json) as LessonHistoryAudioMetadata;
      await removeAudioFile(audio);
    } catch {
      continue;
    }
  }

  database
    .prepare("DELETE FROM lesson_history WHERE updated_at < ?")
    .run(cutoff);

  return expiredRows.length;
}

export function createTempHistoryDatabasePath(name: string): string {
  return join(tmpdir(), name);
}

export async function closeLessonHistoryStore(
  databasePath = defaultDatabasePath
): Promise<void> {
  const resolvedPath = resolveDatabasePath(databasePath);
  const database = databaseCache.get(resolvedPath);

  if (!database) {
    return;
  }

  database.close();
  databaseCache.delete(resolvedPath);
}
