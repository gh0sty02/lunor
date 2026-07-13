import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const scanFolders = sqliteTable("scan_folders", {
  id: text("id").primaryKey(),
  path: text("path").notNull().unique(),
  isEnabled: integer("is_enabled").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  lastScannedAt: text("last_scanned_at"),
});

export const repos = sqliteTable("repos", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  path: text("path").notNull().unique(),
  scanFolderId: text("scan_folder_id").references(() => scanFolders.id),
  remoteUrl: text("remote_url"),
  currentBranch: text("current_branch"),
  gitStatus: text("git_status").notNull().default("unknown"),
  lastModifiedAt: text("last_modified_at"),
  lastOpenedAt: text("last_opened_at"),
  openCount: integer("open_count").notNull().default(0),
  sizeBytes: integer("size_bytes"),
  depsSizeBytes: integer("deps_size_bytes"),
  note: text("note"),
  summary: text("summary"),
  stackMarkers: text("stack_markers").notNull().default("[]"),
  isPinned: integer("is_pinned").notNull().default(0),
  isArchived: integer("is_archived").notNull().default(0),
  isMissing: integer("is_missing").notNull().default(0),
  rootMtimeMs: integer("root_mtime_ms"),
  lockfileMtimeMs: integer("lockfile_mtime_ms"),
  sizedAt: text("sized_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const dependencyFolders = sqliteTable("dependency_folders", {
  id: text("id").primaryKey(),
  repoId: text("repo_id")
    .notNull()
    .references(() => repos.id),
  path: text("path").notNull(),
  type: text("type").notNull(),
  sizeBytes: integer("size_bytes"),
  rootMtimeMs: integer("root_mtime_ms"),
  lastSeenAt: text("last_seen_at").notNull(),
});

export const repoEvents = sqliteTable("repo_events", {
  id: text("id").primaryKey(),
  repoId: text("repo_id")
    .notNull()
    .references(() => repos.id),
  eventType: text("event_type").notNull(),
  metadataJson: text("metadata_json"),
  createdAt: text("created_at").notNull(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});
