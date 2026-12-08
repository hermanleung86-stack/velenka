import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isConfiguredGm } from "../auth/gm-allowlist.ts";
import { sessionMiddleware } from "./session.ts";
import { SHEET_LAB_OWNER } from "./sheet-play.ts";
import { commitSheet, defaultSheetLabFile, viewSheetLab } from "./sheet-lab-store.ts";

const part = z.enum(["head", "torso", "lhand", "rhand", "lfoot", "rfoot"]);
const groups = z.object({ head: z.number(), torso: z.number(), hands: z.number(), feet: z.number() });

const actionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("harm"), id: z.string().min(8).max(80), part, damage: z.number(), pierce: z.number(), block: z.boolean() }),
  z.object({ kind: z.literal("direct"), id: z.string().min(8).max(80), part, amount: z.number() }),
  z.object({ kind: z.literal("restore"), id: z.string().min(8).max(80), part }),
  z.object({ kind: z.literal("wear"), id: z.string().min(8).max(80), handId: z.string().min(1).max(80) }),
  z.object({ kind: z.literal("allocate"), id: z.string().min(8).max(80), groups }),
  z.object({ kind: z.literal("armor"), id: z.string().min(8).max(80), ap: z.number() }),
  z.object({ kind: z.literal("equip"), id: z.string().min(8).max(80), piece: z.enum(["armor", "shield"]), equipped: z.boolean() }),
  z.object({
    kind: z.literal("pack-add"),
    id: z.string().min(8).max(80),
    item: z.object({
      id: z.string().min(1).max(40),
      name: z.string().min(1).max(40),
      slots: z.number().nullable(),
      ownership: z.enum(["personal", "issued"]),
    }),
  }),
  z.object({ kind: z.literal("claim"), id: z.string().min(8).max(80), itemId: z.string().min(1).max(40) }),
]);

export const enterSheetLabFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .handler(async () => ({ ok: true as const, token: SHEET_LAB_OWNER }));

export const sheetLabAccessFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80), ticket: z.string().max(80).optional() }))
  .handler(async ({ data, context }) => {
    const view = await viewSheetLab(defaultSheetLabFile(), data.id, context.userId, isConfiguredGm(context.userId), data.ticket ?? "");
    if (!view) return { mine: false, rev: 0, name: "" };
    return { mine: view.mine, rev: view.rev, name: view.name };
  });

export const commitSheetLabFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({
    id: z.string().min(1).max(80),
    rev: z.number().int(),
    ticket: z.string().max(80).optional(),
    action: actionSchema,
  }))
  .handler(async ({ data, context }) => {
    return commitSheet(defaultSheetLabFile(), context.userId, isConfiguredGm(context.userId), data.ticket ?? "", {
      id: data.id,
      rev: data.rev,
      action: data.action,
    });
  });
