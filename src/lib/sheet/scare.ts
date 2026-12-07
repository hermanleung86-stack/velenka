import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { fireScare, peekScare } from "./scare-db.ts";
import { ensureHubLoaded, listHubCharacters, writeHubCharacter } from "./hub.ts";

export const peekScareFn = createServerFn({ method: "GET" }).handler(async () =>
  peekScare(),
);

export const fireScareFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      image: z.string().max(4_000_000).optional(),
      line: z.string().max(80).optional(),
      secs: z.number().min(1).max(15).optional(),
      targets: z.array(z.string().min(1).max(80)).max(24),
      mood: z.enum(["ghost", "shake", "warm", "grim", "blood"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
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
