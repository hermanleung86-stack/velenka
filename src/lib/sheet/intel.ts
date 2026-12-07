import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import {
  deleteIntel,
  listIntelBriefs,
  listIntelEnemies,
  setIntelShared,
  upsertIntelBrief,
  upsertIntelEnemy,
} from "./intel-db.ts";

export const listIntelEnemiesFn = createServerFn({ method: "GET" }).handler(
  async () => listIntelEnemies(false),
);

export const listSharedIntelEnemiesFn = createServerFn({ method: "GET" }).handler(
  async () => listIntelEnemies(true),
);

export const listIntelBriefsFn = createServerFn({ method: "GET" }).handler(
  async () => listIntelBriefs(false),
);

export const listSharedIntelBriefsFn = createServerFn({ method: "GET" }).handler(
  async () => listIntelBriefs(true),
);

export const saveIntelEnemyFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().optional(),
      name: z.string(),
      hit: z.string().optional(),
      dodge: z.string().optional(),
      hp: z.string().optional(),
      traits: z.string().optional(),
      image: z.string().optional(),
      shared: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return upsertIntelEnemy({
      id: data.id,
      name: data.name,
      hit: data.hit ?? "",
      dodge: data.dodge ?? "",
      hp: data.hp ?? "",
      traits: data.traits ?? "",
      image: data.image,
      shared: data.shared,
    });
  });

export const saveIntelBriefFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().optional(),
      detail: z.string(),
      image: z.string().optional(),
      shared: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return upsertIntelBrief({
      id: data.id,
      detail: data.detail,
      image: data.image,
      shared: data.shared,
    });
  });

export const shareIntelFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      kind: z.enum(["enemy", "brief"]),
      id: z.string(),
      shared: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return setIntelShared(data.kind, data.id, data.shared);
  });

export const deleteIntelFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      kind: z.enum(["enemy", "brief"]),
      id: z.string(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return deleteIntel(data.kind, data.id);
  });
