import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ADMIN_PIN } from "../admin-gate.ts";
import { previewCombatMigration } from "./combat-migrate.ts";
import { ensureHubLoaded, listHubCharacters } from "./hub.ts";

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
  .handler(async () => {
    throw new Error("已改為玩家在角色卡完成市民檔案更新，這裡不再遷移。");
  });
