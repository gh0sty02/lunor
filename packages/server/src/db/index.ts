import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import {
  type BetterSQLite3Database,
  drizzle,
} from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";

const DDL = `
CREATE TABLE IF NOT EXISTS scan_folders (
  id TEXT PRIMARY KEY, path TEXT NOT NULL UNIQUE, is_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_scanned_at TEXT);
CREATE TABLE IF NOT EXISTS repos (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE,
  scan_folder_id TEXT REFERENCES scan_folders(id),
  remote_url TEXT, current_branch TEXT, git_status TEXT NOT NULL DEFAULT 'unknown',
  last_modified_at TEXT, last_opened_at TEXT, open_count INTEGER NOT NULL DEFAULT 0,
  size_bytes INTEGER, deps_size_bytes INTEGER, note TEXT, summary TEXT,
  stack_markers TEXT NOT NULL DEFAULT '[]',
  is_pinned INTEGER NOT NULL DEFAULT 0, is_archived INTEGER NOT NULL DEFAULT 0,
  is_missing INTEGER NOT NULL DEFAULT 0,
  root_mtime_ms INTEGER, lockfile_mtime_ms INTEGER, sized_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dependency_folders (
  id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repos(id),
  path TEXT NOT NULL, type TEXT NOT NULL, size_bytes INTEGER, root_mtime_ms INTEGER, last_seen_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS repo_events (
  id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repos(id),
  event_type TEXT NOT NULL, metadata_json TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE VIRTUAL TABLE IF NOT EXISTS repos_fts USING fts5(name, path, note, content='repos', content_rowid='rowid');
CREATE TRIGGER IF NOT EXISTS repos_ai AFTER INSERT ON repos BEGIN
  INSERT INTO repos_fts(rowid, name, path, note) VALUES (new.rowid, new.name, new.path, new.note);
END;
CREATE TRIGGER IF NOT EXISTS repos_ad AFTER DELETE ON repos BEGIN
  INSERT INTO repos_fts(repos_fts, rowid, name, path, note) VALUES ('delete', old.rowid, old.name, old.path, old.note);
END;
DROP TRIGGER IF EXISTS repos_au;
CREATE TRIGGER repos_au AFTER UPDATE OF name, path, note ON repos BEGIN
  INSERT INTO repos_fts(repos_fts, rowid, name, path, note) VALUES ('delete', old.rowid, old.name, old.path, old.note);
  INSERT INTO repos_fts(rowid, name, path, note) VALUES (new.rowid, new.name, new.path, new.note);
END;
CREATE INDEX IF NOT EXISTS idx_repos_scan_folder ON repos(scan_folder_id);
CREATE INDEX IF NOT EXISTS idx_repos_last_opened ON repos(last_opened_at);
CREATE INDEX IF NOT EXISTS idx_dep_folders_repo ON dependency_folders(repo_id);
CREATE INDEX IF NOT EXISTS idx_events_repo ON repo_events(repo_id, created_at);
`;

export type OpenDbResult = {
  db: BetterSQLite3Database<typeof schema>;
  sqlite: ReturnType<typeof Database>;
};

export function openDb(path: string): OpenDbResult {
  mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("synchronous = NORMAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(DDL);
  ensureColumn(sqlite, "repos", "root_mtime_ms", "INTEGER");
  ensureColumn(sqlite, "repos", "lockfile_mtime_ms", "INTEGER");
  ensureColumn(sqlite, "repos", "sized_at", "TEXT");
  ensureColumn(sqlite, "dependency_folders", "root_mtime_ms", "INTEGER");
  const ftsCount = (
    sqlite.prepare("SELECT count(*) AS n FROM repos_fts").get() as {
      n: number;
    }
  ).n;
  const repoCount = (
    sqlite.prepare("SELECT count(*) AS n FROM repos").get() as { n: number }
  ).n;
  if (ftsCount !== repoCount) {
    sqlite.prepare("INSERT INTO repos_fts(repos_fts) VALUES ('rebuild')").run();
  }
  const db = drizzle(sqlite, { schema });
  return { db, sqlite };
}

function ensureColumn(
  sqlite: ReturnType<typeof Database>,
  table: string,
  column: string,
  definition: string,
) {
  const columns = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{
    name: string;
  }>;
  if (!columns.some((entry) => entry.name === column)) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
export type Db = ReturnType<typeof openDb>["db"];
