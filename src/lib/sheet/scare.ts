import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fireScare, getBreakScare, peekScare, setBreakScare } from "./scare-db.ts";
import { ADMIN_PIN } from "../admin-gate.ts";
import { logAdmin } from "./admin-desks.ts";
import { ensureHubLoaded, listHubCharacters, writeHubCharacter } from "./hub.ts";

export const peekScareFn = createServerFn({ method: "GET" }).handler(async () =>
  peekScare(),
);

export const fireScareFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      image: z.string().max(4_000_000).optional(),
      line: z.string().max(80).optional(),
      secs: z.number().min(1).max(15).optional(),
      targets: z.array(z.string().min(1).max(80)).max(24),
      mood: z.enum(["ghost", "shake", "warm", "grim", "blood"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const cue = await fireScare({
      image: data.image,
      line: data.line,
      secs: data.secs,
      targets: data.targets,
      mood: data.mood,
    });
    if (data.mood === "blood" || data.mood === "warm") {
      await ensureHubLoaded();
      const want = new Set(data.targets.map((id) => id.trim().toLowerCase()));
      const at = Date.now();
      for (const character of listHubCharacters()) {
        if (!want.has(character.tabId.trim().toLowerCase())) continue;
        const on = data.mood === "blood";
        if (Boolean(character.nameBlood) === on) continue;
        writeHubCharacter({ ...character, nameBlood: on }, "play", at, { replaceCard: true });
      }
    }
    return cue;
  });

export const getBreakScareFn = createServerFn({ method: "GET" }).handler(async () =>
  getBreakScare(),
);

export const setBreakScareFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      clerkPin: z.string().max(12),
      enabled: z.boolean().optional(),
      image: z.string().max(4_000_000).optional(),
      secs: z.number().min(1).max(15).optional(),
    }),
  )
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以做這件事");
    const config = await setBreakScare({
      enabled: data.enabled,
      image: data.image,
      secs: data.secs,
    });
    const parts = [
      data.enabled == null ? "" : data.enabled ? "開啟" : "關閉",
      data.image === "" ? "清除動態圖" : data.image ? "換圖" : "",
      data.secs == null ? "" : `${config.secs} 秒`,
    ].filter(Boolean);
    await logAdmin("壓力爆發驚嚇", parts.join("、") || "更新設定");
    return config;
  });
