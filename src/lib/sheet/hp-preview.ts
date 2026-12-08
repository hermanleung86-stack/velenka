import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { isConfiguredGm } from "../auth/gm-allowlist.ts";
import { loadStoredCharactersForPreview } from "./hub.ts";
import { previewHpMigration, type HpMigrationPreview } from "./hp-rules.ts";

export const listHpMigrationPreviewFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }): Promise<{ allowed: boolean; rows: HpMigrationPreview[] }> => {
    if (!isConfiguredGm(context.userId)) return { allowed: false, rows: [] };
    const characters = await loadStoredCharactersForPreview();
    return {
      allowed: true,
      rows: characters
        .map((character) => previewHpMigration(character))
        .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant")),
    };
  });
