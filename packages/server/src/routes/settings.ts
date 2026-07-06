import { Settings, SettingsPatch, type SettingsT } from "@lunor/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { settings } from "../db/schema.js";
import { defaultTemplates, detectPlatform } from "../services/platform.js";

const now = () => new Date().toISOString();

export function getSettings(app: FastifyInstance): SettingsT {
  const defaults: SettingsT = {
    ...defaultTemplates(detectPlatform()),
    scanDepth: 6,
    ignoredFolders: [],
  };
  const rows = app.db.select().from(settings).all();
  const stored = Object.fromEntries(
    rows.map((row) => [row.key, JSON.parse(row.value)]),
  );
  return Settings.parse({ ...defaults, ...stored });
}

export async function settingsRoutes(app: FastifyInstance) {
  app.get("/api/settings", async () => getSettings(app));

  app.patch("/api/settings", async (req) => {
    const patch = SettingsPatch.parse(req.body);

    for (const [key, value] of Object.entries(patch)) {
      const existing = app.db
        .select()
        .from(settings)
        .where(eq(settings.key, key))
        .get();

      if (existing) {
        app.db
          .update(settings)
          .set({ value: JSON.stringify(value), updatedAt: now() })
          .where(eq(settings.key, key))
          .run();
        continue;
      }

      app.db
        .insert(settings)
        .values({ key, value: JSON.stringify(value), updatedAt: now() })
        .run();
    }

    return getSettings(app);
  });
}
