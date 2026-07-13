import { z } from "zod";

const isAbsolute = (p: string) =>
  p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p);

export const CreateScanFolderBody = z.object({
  path: z.string().min(1).refine(isAbsolute, "path must be absolute"),
});
export const UpdateScanFolderBody = z.object({
  isEnabled: z.boolean().optional(),
});

export const ScanFolder = z.object({
  id: z.string(),
  path: z.string(),
  isEnabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastScannedAt: z.string().nullable(),
  repoCount: z.number(),
});

export const Repo = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
  scanFolderId: z.string().nullable(),
  remoteUrl: z.string().nullable(),
  currentBranch: z.string().nullable(),
  gitStatus: z.enum(["clean", "dirty", "unknown"]),
  lastModifiedAt: z.string().nullable(),
  lastOpenedAt: z.string().nullable(),
  openCount: z.number(),
  sizeBytes: z.number().nullable(),
  depsSizeBytes: z.number().nullable(),
  note: z.string().nullable(),
  stackMarkers: z.array(z.string()),
  isPinned: z.boolean(),
  isArchived: z.boolean(),
  isMissing: z.boolean(),
});

export const ScanStatus = z.object({
  state: z.enum([
    "idle",
    "queued",
    "discovering",
    "sizing",
    "done",
    "cancelled",
    "failed",
  ]),
  foldersWalked: z.number(),
  reposFound: z.number(),
  startedAt: z.string().nullable(),
  error: z.string().nullable(),
  discoveryMs: z.number().nullable(),
  sizingMs: z.number().nullable(),
  elapsedMs: z.number().nullable(),
  sizingDurations: z.record(z.number()),
  warnings: z.array(z.string()),
});

export const ErrorEnvelope = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    hint: z.string().optional(),
  }),
});

export const Settings = z.object({
  editorCommand: z.string().min(1),
  terminalCommand: z.string().min(1),
  fileManagerCommand: z.string().min(1),
  scanDepth: z.number().int().min(1).max(12),
  ignoredFolders: z.array(z.string()),
});
export const SettingsPatch = Settings.partial();
export const UpdateRepoBody = z.object({
  note: z.string().max(2000).nullable().optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});
export const DeleteDepsBody = z.object({
  folderIds: z.array(z.string()).min(1),
});
export const DeleteDepsResult = z.object({
  freedBytes: z.number(),
  failed: z.array(z.object({ id: z.string(), reason: z.string() })),
});
export const DepFolder = z.object({
  id: z.string(),
  repoId: z.string(),
  path: z.string(),
  type: z.string(),
  sizeBytes: z.number().nullable(),
  lastSeenAt: z.string(),
});
export const CleanupSummary = z.object({
  totalSizeBytes: z.number(),
  totalDepsBytes: z.number(),
  candidateCount: z.number(),
});
export const CleanupCandidate = z.object({
  repo: Repo,
  staleDays: z.number(),
  depFolders: z.array(
    z.object({
      id: z.string(),
      path: z.string(),
      type: z.string(),
      sizeBytes: z.number().nullable(),
    }),
  ),
});

export const BrowseDirEntry = z.object({
  name: z.string(),
  path: z.string(),
});
export const BrowseDirResult = z.object({
  path: z.string(),
  parent: z.string().nullable(),
  entries: z.array(BrowseDirEntry),
});

export type ScanFolderT = z.infer<typeof ScanFolder>;
export type RepoT = z.infer<typeof Repo>;
export type ScanStatusT = z.infer<typeof ScanStatus>;
export type SettingsT = z.infer<typeof Settings>;
export type SettingsPatchT = z.infer<typeof SettingsPatch>;
export type DeleteDepsResultT = z.infer<typeof DeleteDepsResult>;
export type DepFolderT = z.infer<typeof DepFolder>;
export type CleanupSummaryT = z.infer<typeof CleanupSummary>;
export type CleanupCandidateT = z.infer<typeof CleanupCandidate>;
export type BrowseDirResultT = z.infer<typeof BrowseDirResult>;
