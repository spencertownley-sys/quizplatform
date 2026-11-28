import "server-only";
import { inArray, sql } from "drizzle-orm";
import { db, hasDatabase, t } from "@/db";

/** Key/value settings the app stores for itself (see the `settings` table). */
export interface SettingsStore {
  get(keys: string[]): Promise<Record<string, string>>;
  set(entries: Record<string, string>): Promise<void>;
}

export const dbSettings: SettingsStore = {
  async get(keys) {
    if (!hasDatabase() || keys.length === 0) return {};
    const rows = await db().select().from(t.settings).where(inArray(t.settings.key, keys));
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },
  async set(entries) {
    const rows = Object.entries(entries).map(([key, value]) => ({ key, value }));
    if (rows.length === 0) return;
    await db()
      .insert(t.settings)
      .values(rows)
      .onConflictDoUpdate({ target: t.settings.key, set: { value: sql`excluded.value`, updatedAt: sql`now()` } });
  },
};

export async function getSetting(key: string): Promise<string | null> {
  return (await dbSettings.get([key]))[key] ?? null;
}
