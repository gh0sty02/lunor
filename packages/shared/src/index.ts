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
});

export const ErrorEnvelope = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    hint: z.string().optional(),
  }),
});

export type ScanFolderT = z.infer<typeof ScanFolder>;
export type RepoT = z.infer<typeof Repo>;
export type ScanStatusT = z.infer<typeof ScanStatus>;
