import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isConfiguredGm } from "../auth/gm-allowlist.ts";
import { sessionMiddleware } from "./session.ts";
import { confirmLab, createLab, defaultLabFile, equipLab, initiativeLab, loadLab, previewLab, roundLab, zoneLab } from "./encounter-store.ts";
import type { AttackRequest } from "./encounter-rules.ts";

const attackSchema = z.object({
  id: z.string().min(8).max(80),
  attackerId: z.string(),
  targetId: z.string(),
  side: z.enum(["player-attack", "incoming"]),
  defense: z.enum(["dodge", "block"]),
  weaponId: z.string(),
  distance: z.number().optional(),
  reachable: z.boolean().optional(),
  engaged: z.boolean().optional(),
  cover: z.enum(["none", "partial", "heavy", "full"]),
  advantage: z.number(),
  disadvantage: z.number(),
  dc: z.number(),
  mods: z.array(z.object({ source: z.string().max(40), value: z.number() })),
  swings: z.array(z.object({
    die: z.number(),
    otherDie: z.number().optional(),
    part: z.enum(["head", "torso", "lhand", "rhand", "lfoot", "rfoot"]),
    called: z.boolean(),
  })),
  expected: z.object({ sessionRev: z.number(), attackerRev: z.number(), targetRev: z.number() }),
});

export const loadEncounterFn = createServerFn({ method: "GET" }).handler(async () => loadLab(defaultLabFile()));

export const createEncounterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }) => {
    if (!isConfiguredGm(context.userId)) throw new Error("只有 GM 可以建立測試場。");
    return createLab(defaultLabFile());
  });

export const equipEncounterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({
    actorId: z.string(),
    kind: z.enum(["weapon", "drop", "armor", "toggle"]),
    templateId: z.string().optional(),
    ap: z.number().optional(),
    piece: z.enum(["armor", "shield"]).optional(),
    equipped: z.boolean().optional(),
  }))
  .handler(async ({ data, context }) => equipLab(defaultLabFile(), context.userId, isConfiguredGm(context.userId), data.actorId, data));

export const zoneEncounterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ actorId: z.string(), zone: z.number() }))
  .handler(async ({ data, context }) => zoneLab(defaultLabFile(), context.userId, isConfiguredGm(context.userId), data.actorId, data.zone));

export const initiativeEncounterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ actorId: z.string(), die: z.number().nullable() }))
  .handler(async ({ data, context }) => initiativeLab(defaultLabFile(), context.userId, isConfiguredGm(context.userId), data.actorId, data.die));

export const roundEncounterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }) => roundLab(defaultLabFile(), context.userId, isConfiguredGm(context.userId)));

export const previewEncounterFn = createServerFn({ method: "POST" })
  .validator(attackSchema)
  .handler(async ({ data }) => previewLab(defaultLabFile(), data as AttackRequest));

export const confirmEncounterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(attackSchema)
  .handler(async ({ data, context }) => confirmLab(defaultLabFile(), context.userId, isConfiguredGm(context.userId), data as AttackRequest));
