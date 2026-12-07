import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import {
  addNpc,
  addRelationOption,
  clearNpcPortrait,
  clearNpcFigure,
  deleteNpc,
  listNpcBonds,
  listNpcCards,
  listNpcCopy,
  listNpcLevels,
  listNpcUnlock,
  listNpcFigures,
  listNpcs,
  listRelationOptions,
  NPC_GROUPS,
  NPC_LEVEL_DEFAULTS,
  NPC_LEVEL_MAX,
  NPC_LEVEL_MIN,
  NPC_PAGES,
  removeNpcBond,
  removeRelationOption,
  revealNpc,
  saveNpcPortrait,
  saveNpcFigure,
  setNpcBond,
  setNpcCopy,
  setNpcLevelLabel,
  setNpcUnlock,
  updateNpc,
  updateRelationOption,
} from "./npc-db.ts";

export { NPC_GROUPS, NPC_LEVEL_DEFAULTS, NPC_LEVEL_MAX, NPC_LEVEL_MIN, NPC_PAGES };

const npcFields = {
  group: z.string().optional(),
  name: z.string().optional(),
  nameEn: z.string().optional(),
  code: z.string().optional(),
  element: z.string().optional(),
  occupation: z.string().optional(),
  age: z.string().optional(),
  strengths: z.string().optional(),
  look: z.string().optional(),
  desire: z.string().optional(),
  trauma: z.string().optional(),
  ability: z.string().optional(),
  beat: z.string().optional(),
  play: z.string().optional(),
  lines: z.string().optional(),
  secret: z.string().optional(),
  quote: z.string().optional(),
  hideElement: z.boolean().optional(),
};

export const listNpcsFn = createServerFn({ method: "GET" }).handler(async () => listNpcs());

export const addNpcFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object(npcFields))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return addNpc(data);
  });

export const updateNpcFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string(), ...npcFields }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const { id, ...rest } = data;
    return updateNpc(id, rest);
  });

export const deleteNpcFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return deleteNpc(data.id);
  });

export const saveNpcPortraitFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string(), data: z.string(), mime: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return saveNpcPortrait(data.id, data.data, data.mime);
  });

export const clearNpcPortraitFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return clearNpcPortrait(data.id);
  });

export const listNpcFiguresFn = createServerFn({ method: "GET" }).handler(async () => listNpcFigures());

export const saveNpcFigureFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      kind: z.enum(["body", "zoom"]),
      data: z.string().min(32).max(12_000_000),
      mime: z.string().max(40),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return saveNpcFigure(data.id, data.kind, data.data, data.mime);
  });

export const clearNpcFigureFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string(), kind: z.enum(["body", "zoom"]) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await clearNpcFigure(data.id, data.kind);
    return { ok: true };
  });

export const listNpcCardsFn = createServerFn({ method: "GET" }).handler(async () => listNpcCards());

export const listNpcBondsFn = createServerFn({ method: "GET" })
  .validator(z.object({ tabId: z.string() }))
  .handler(async ({ data }) => listNpcBonds(data.tabId));

export const setNpcBondFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      tabId: z.string(),
      npcId: z.string(),
      level: z.number().optional(),
      optionId: z.string().optional(),
      backOptionId: z.string().optional(),
      myPhrase: z.string().optional(),
      theirPhrase: z.string().optional(),
      note: z.string().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return setNpcBond(data.tabId, data.npcId, {
      level: data.level,
      optionId: data.optionId,
      backOptionId: data.backOptionId,
      myPhrase: data.myPhrase,
      theirPhrase: data.theirPhrase,
      note: data.note,
    });
  });

export const removeNpcBondFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ tabId: z.string(), npcId: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return removeNpcBond(data.tabId, data.npcId);
  });

export const revealNpcFn = createServerFn({ method: "GET" })
  .validator(z.object({ tabId: z.string(), npcId: z.string() }))
  .handler(async ({ data }) => revealNpc(data.tabId, data.npcId));

export const listNpcUnlockFn = createServerFn({ method: "GET" }).handler(async () => listNpcUnlock());

export const setNpcUnlockFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ key: z.string(), level: z.number() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return setNpcUnlock(data.key, data.level);
  });

export const listNpcLevelsFn = createServerFn({ method: "GET" }).handler(async () => listNpcLevels());

export const setNpcLevelLabelFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ level: z.number(), label: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return setNpcLevelLabel(data.level, data.label);
  });

export const listNpcCopyFn = createServerFn({ method: "GET" }).handler(async () => listNpcCopy());

export const setNpcCopyFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ key: z.string(), label: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return setNpcCopy(data.key, data.label);
  });

export const listRelationOptionsFn = createServerFn({ method: "GET" }).handler(async () => listRelationOptions());

export const addRelationOptionFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ label: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return addRelationOption(data.label);
  });

export const updateRelationOptionFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string(), label: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return updateRelationOption(data.id, data.label);
  });

export const removeRelationOptionFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return removeRelationOption(data.id);
  });
