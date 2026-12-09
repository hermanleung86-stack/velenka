import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ADMIN_PIN } from "../admin-gate.ts";
import { writeMigrationBackup } from "./backup.ts";
import { commitCombatMigration, previewCombatMigration, type GearChoice } from "./combat-migrate.ts";
import { ensureHubLoaded, listHubCharacters, writeHubCharacter } from "./hub.ts";
import { savePlaySnapshot } from "./play-db.ts";

const gearChoice = z.object({
  weapons: z.array(z.object({ name: z.string().max(80), templateId: z.string().max(40) })).max(4).optional(),
  armorAp: z.number().int().min(0).max(12).nullable().optional(),
  shield: z.enum(["small", "medium", "large"]).nullable().optional(),
});

export const previewCombatMigrationFn = createServerFn({ method: "POST" })
  .validator(z.object({ clerkPin: z.string().max(12) }))
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以看遷移預覽");
    await ensureHubLoaded();
    return listHubCharacters().map((character) => previewCombatMigration(character));
  });

export const commitCombatMigrationFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      clerkPin: z.string().max(12),
      ids: z.array(z.string().min(1).max(80)).max(200),
      confirmZero: z.array(z.string().max(80)).max(200).optional(),
      gear: z.record(z.string().max(80), gearChoice).optional(),
    }),
  )
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以遷移");
    if (data.ids.length === 0) throw new Error("沒有勾選角色");
    await ensureHubLoaded();
    const all = listHubCharacters();
    const backup = await writeMigrationBackup(all);
    const want = new Set(data.ids);
    const zero = new Set(data.confirmZero ?? []);
    const at = Date.now();
    const results: { id: string; applied: boolean; note: string; gearNotes: string[] }[] = [];
    for (const character of all) {
      if (!want.has(character.tabId)) continue;
      const gear = data.gear?.[character.tabId] as GearChoice | undefined;
      const done = commitCombatMigration(character, {
        gmConfirmZero: zero.has(character.tabId),
        gear,
      });
      if (!done.applied) {
        results.push({ id: character.tabId, applied: false, note: done.plan.note, gearNotes: done.gearNotes });
        continue;
      }
      writeHubCharacter(done.character, "play", at, { replaceCard: true });
      await savePlaySnapshot(done.character, at);
      results.push({ id: character.tabId, applied: true, note: done.plan.note, gearNotes: done.gearNotes });
    }
    return { backup, results };
  });
