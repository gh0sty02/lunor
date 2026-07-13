import type { ScanStatusT } from "@lunor/shared";
import { and, eq, inArray } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import type { Db } from "../db/index.js";
import { dependencyFolders, repos, scanFolders } from "../db/schema.js";
import { mapWithConcurrency } from "./concurrency.js";
import {
  canReuseDependencySize,
  canReuseRepoSize,
  detectDepFolders,
  lockfileMtime,
  readMtime,
  sizeRepoAndDeps,
} from "./disk.js";
import { detectPlatform } from "./platform.js";
import { discoverRepos } from "./scanner.js";

const now = () => new Date().toISOString();
const SIZING_CONCURRENCY = 8;
const SQL_PARAM_CHUNK_SIZE = 500;

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export class ScanQueue {
  private state: ScanStatusT = {
    state: "idle",
    foldersWalked: 0,
    reposFound: 0,
    startedAt: null,
    error: null,
    discoveryMs: null,
    sizingMs: null,
    elapsedMs: null,
    sizingDurations: {},
    warnings: [],
  };
  private cancelled = false;
  private running: Promise<void> | null = null;

  constructor(
    private db: Db,
    private settingsProvider: () => {
      scanDepth: number;
      ignoredFolders: string[];
    },
  ) {}

  status(): ScanStatusT {
    return { ...this.state };
  }

  cancel() {
    this.cancelled = true;
  }

  async onIdle() {
    while (this.running) await this.running;
  }

  enqueue(folderIds: string[] | "all") {
    if (this.running) return;
    this.cancelled = false;
    this.state = {
      state: "queued",
      foldersWalked: 0,
      reposFound: 0,
      startedAt: now(),
      error: null,
      discoveryMs: null,
      sizingMs: null,
      elapsedMs: null,
      sizingDurations: {},
      warnings: [],
    };
    this.running = this.run(folderIds).finally(() => {
      this.running = null;
    });
  }

  private async run(folderIds: string[] | "all") {
    const scanStarted = performance.now();
    try {
      this.state.state = "discovering";
      const discoveryStarted = performance.now();
      const targets = this.db
        .select()
        .from(scanFolders)
        .where(
          folderIds === "all"
            ? eq(scanFolders.isEnabled, 1)
            : and(
                eq(scanFolders.isEnabled, 1),
                inArray(scanFolders.id, folderIds),
              ),
        )
        .all();
      if (
        detectPlatform() === "wsl" &&
        targets.some((folder) => folder.path.startsWith("/mnt/"))
      ) {
        this.state.warnings.push(
          "Scanning Windows-mounted /mnt/ paths from WSL can be 10–100x slower.",
        );
      }

      for (const folder of targets) {
        const settings = this.settingsProvider();
        const { repos: found, warnings } = await discoverRepos(folder.path, {
          maxDepth: settings.scanDepth,
          ignore: settings.ignoredFolders,
          shouldCancel: () => this.cancelled,
        });
        this.state.warnings.push(...warnings);
        const foundPaths = found.map((r) => r.path);

        const existingByPath = new Map<string, typeof repos.$inferSelect>();
        for (const foundPathChunk of chunks(foundPaths, SQL_PARAM_CHUNK_SIZE)) {
          const existing = this.db
            .select()
            .from(repos)
            .where(inArray(repos.path, foundPathChunk))
            .all();
          for (const row of existing) existingByPath.set(row.path, row);
        }

        this.db.transaction((tx) => {
          for (const r of found) {
            const existing = existingByPath.get(r.path);
            if (existing) {
              tx.update(repos)
                .set({
                  lastModifiedAt: r.lastModifiedAt,
                  stackMarkers: JSON.stringify(r.stackMarkers),
                  scanFolderId: folder.id,
                  isMissing: 0,
                  updatedAt: now(),
                })
                .where(eq(repos.id, existing.id))
                .run();
            } else {
              tx.insert(repos)
                .values({
                  id: uuidv7(),
                  name: r.name,
                  path: r.path,
                  scanFolderId: folder.id,
                  remoteUrl: null,
                  currentBranch: null,
                  gitStatus: "unknown",
                  lastModifiedAt: r.lastModifiedAt,
                  lastOpenedAt: null,
                  openCount: 0,
                  sizeBytes: null,
                  depsSizeBytes: null,
                  note: null,
                  summary: null,
                  stackMarkers: JSON.stringify(r.stackMarkers),
                  isPinned: 0,
                  isArchived: 0,
                  isMissing: 0,
                  rootMtimeMs: null,
                  lockfileMtimeMs: null,
                  sizedAt: null,
                  createdAt: now(),
                  updatedAt: now(),
                })
                .run();
            }
            this.state.reposFound++;
          }
        });

        const known = this.db
          .select({ id: repos.id, path: repos.path })
          .from(repos)
          .where(and(eq(repos.scanFolderId, folder.id), eq(repos.isMissing, 0)))
          .all();
        const foundPathSet = new Set(foundPaths);
        const missingIds = known
          .filter((repo) => !foundPathSet.has(repo.path))
          .map((repo) => repo.id);
        for (const missingIdChunk of chunks(missingIds, SQL_PARAM_CHUNK_SIZE)) {
          this.db
            .update(repos)
            .set({ isMissing: 1, updatedAt: now() })
            .where(inArray(repos.id, missingIdChunk))
            .run();
        }

        this.db
          .update(scanFolders)
          .set({ lastScannedAt: now() })
          .where(eq(scanFolders.id, folder.id))
          .run();
        this.state.foldersWalked++;
        if (this.cancelled) break;
      }

      this.state.discoveryMs = Math.round(performance.now() - discoveryStarted);
      if (this.cancelled) {
        this.state.state = "cancelled";
        this.state.elapsedMs = Math.round(performance.now() - scanStarted);
        return;
      }

      this.state.state = "sizing";
      const sizingStarted = performance.now();
      const toSize = this.db
        .select()
        .from(repos)
        .where(
          and(
            eq(repos.isMissing, 0),
            inArray(
              repos.scanFolderId,
              targets.map((target) => target.id),
            ),
          ),
        )
        .all();

      await mapWithConcurrency(toSize, SIZING_CONCURRENCY, async (repo) => {
        if (this.cancelled) return;
        const repoSizingStarted = performance.now();
        const currentRootMtimeMs = await readMtime(repo.path);
        const currentLockfileMtimeMs = await lockfileMtime(repo.path);
        if (
          canReuseRepoSize(repo, {
            rootMtimeMs: currentRootMtimeMs,
            lockfileMtimeMs: currentLockfileMtimeMs,
          })
        ) {
          console.info(`[scan] reused ${repo.name} sizing cache`);
          this.state.sizingDurations[repo.id] = 0;
          return;
        }
        const depFolders = await detectDepFolders(repo.path);
        const cachedFolders = this.db
          .select()
          .from(dependencyFolders)
          .where(eq(dependencyFolders.repoId, repo.id))
          .all();
        const cachedByPath = new Map(
          cachedFolders.map((folder) => [folder.path, folder]),
        );
        const cachedDepSizes = new Map<string, number>();
        const depMtimes = new Map<string, number | null>();
        for (const folder of depFolders) {
          const rootMtimeMs = await readMtime(folder.path);
          depMtimes.set(folder.path, rootMtimeMs);
          const cached = cachedByPath.get(folder.path);
          if (cached && canReuseDependencySize(cached, rootMtimeMs))
            cachedDepSizes.set(folder.path, cached.sizeBytes as number);
        }
        const { totalBytes, depSizes } = await sizeRepoAndDeps(
          repo.path,
          depFolders,
          () => this.cancelled,
          cachedDepSizes,
        );
        if (this.cancelled) return;
        let depsTotal = 0;
        for (const size of depSizes.values()) depsTotal += size;

        this.db.transaction((tx) => {
          tx.delete(dependencyFolders)
            .where(eq(dependencyFolders.repoId, repo.id))
            .run();
          for (const depFolder of depFolders) {
            tx.insert(dependencyFolders)
              .values({
                id: uuidv7(),
                repoId: repo.id,
                path: depFolder.path,
                type: depFolder.type,
                sizeBytes: depSizes.get(depFolder.path) ?? 0,
                rootMtimeMs: depMtimes.get(depFolder.path) ?? null,
                lastSeenAt: now(),
              })
              .run();
          }
          tx.update(repos)
            .set({
              sizeBytes: totalBytes,
              depsSizeBytes: depsTotal,
              rootMtimeMs: currentRootMtimeMs,
              lockfileMtimeMs: currentLockfileMtimeMs,
              sizedAt: now(),
              updatedAt: now(),
            })
            .where(eq(repos.id, repo.id))
            .run();
        });
        const duration = Math.round(performance.now() - repoSizingStarted);
        this.state.sizingDurations[repo.id] = duration;
        console.info(`[scan] sized ${repo.name} in ${duration}ms`);
      });

      this.state.sizingMs = Math.round(performance.now() - sizingStarted);
      this.state.elapsedMs = Math.round(performance.now() - scanStarted);
      console.info(
        `[scan] discovery=${this.state.discoveryMs}ms sizing=${this.state.sizingMs}ms total=${this.state.elapsedMs}ms`,
      );
      this.state.state = this.cancelled ? "cancelled" : "done";
    } catch (e) {
      this.state.state = "failed";
      this.state.error = (e as Error).message;
      this.state.elapsedMs = Math.round(performance.now() - scanStarted);
    }
  }
}
