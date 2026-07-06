import type { ScanStatusT } from "@lunor/shared";
import { and, eq, inArray } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import type { Db } from "../db/index.js";
import { repos, scanFolders } from "../db/schema.js";
import { discoverRepos } from "./scanner.js";

const now = () => new Date().toISOString();

export class ScanQueue {
  private state: ScanStatusT = {
    state: "idle",
    foldersWalked: 0,
    reposFound: 0,
    startedAt: null,
    error: null,
  };
  private cancelled = false;
  private running: Promise<void> | null = null;

  constructor(private db: Db) {}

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
    };
    this.running = this.run(folderIds).finally(() => {
      this.running = null;
    });
  }

  private async run(folderIds: string[] | "all") {
    try {
      this.state.state = "discovering";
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

      for (const folder of targets) {
        const { repos: found } = await discoverRepos(folder.path, {
          shouldCancel: () => this.cancelled,
        });
        const foundPaths = new Set(found.map((r) => r.path));

        for (const r of found) {
          const existing = this.db
            .select()
            .from(repos)
            .where(eq(repos.path, r.path))
            .get();
          if (existing) {
            this.db
              .update(repos)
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
            this.db
              .insert(repos)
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
                createdAt: now(),
                updatedAt: now(),
              })
              .run();
          }
          this.state.reposFound++;
        }

        const known = this.db
          .select()
          .from(repos)
          .where(eq(repos.scanFolderId, folder.id))
          .all();
        for (const k of known) {
          if (!foundPaths.has(k.path))
            this.db
              .update(repos)
              .set({ isMissing: 1, updatedAt: now() })
              .where(eq(repos.id, k.id))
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
      this.state.state = this.cancelled ? "cancelled" : "done";
    } catch (e) {
      this.state.state = "failed";
      this.state.error = (e as Error).message;
    }
  }
}
