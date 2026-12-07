import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import {
  addFlowBeat,
  addFlowClip,
  deleteFlowBeat,
  deleteFlowModule,
  deleteFlowScene,
  getFlowClip,
  listFlowBeats,
  listFlowModules,
  pullFlowFromSheet,
  renameFlowScene,
  restoreFlowModules,
  saveFlowClips,
  setFlowClip,
  updateFlowBeat,
  setFlowSceneLocation,
} from "./flow-db.ts";

export const listFlowBeatsFn = createServerFn({ method: "GET" }).handler(
  async () => listFlowBeats(),
);

export const listFlowModulesFn = createServerFn({ method: "GET" }).handler(
  async () => listFlowModules(),
);

export const pullFlowFromSheetFn = createServerFn({ method: "POST" }).middleware([sessionMiddleware])
  .handler(
  async ({ context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return pullFlowFromSheet();
  });

export const addFlowBeatFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      module: z.string(),
      scene: z.string(),
      location: z.string().optional(),
      source: z.string().optional(),
      content: z.string(),
      note: z.string().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return addFlowBeat({
      module: data.module,
      scene: data.scene,
      location: data.location ?? "",
      source: data.source ?? "",
      content: data.content,
      note: data.note,
    });
  });

export const setFlowSceneLocationFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      module: z.string(),
      scene: z.string(),
      location: z.string(),
    }),
  )
  .handler(async ({ data, context }) =>
    {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return setFlowSceneLocation(data.module, data.scene, data.location);
  });

export const updateFlowBeatFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string(),
      scene: z.string().optional(),
      location: z.string().optional(),
      source: z.string().optional(),
      content: z.string().optional(),
      note: z.string().optional(),
      clipIn: z.number().optional(),
      clipOut: z.number().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return updateFlowBeat(data);
  });

export const getFlowClipFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), clipId: z.string().optional() }))
  .handler(async ({ data }) => getFlowClip(data.id, data.clipId));

export const addFlowClipFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string(),
      clip: z.string(),
      name: z.string(),
      clipIn: z.number(),
      clipOut: z.number(),
      clipDur: z.number(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return addFlowClip(data);
  });

export const saveFlowClipsFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string(),
      clips: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          in: z.number(),
          out: z.number(),
          dur: z.number(),
        }),
      ),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return saveFlowClips(data.id, data.clips);
  });

export const setFlowClipFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string(),
      clip: z.string(),
      name: z.string(),
      clipIn: z.number(),
      clipOut: z.number(),
      clipDur: z.number(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return setFlowClip(data);
  });

export const deleteFlowBeatFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return deleteFlowBeat(data.id);
  });

export const renameFlowSceneFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      module: z.string(),
      scene: z.string(),
      name: z.string(),
    }),
  )
  .handler(async ({ data, context }) =>
    {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return renameFlowScene(data.module, data.scene, data.name);
  });

export const deleteFlowSceneFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ module: z.string(), scene: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return deleteFlowScene(data.module, data.scene);
  });

export const deleteFlowModuleFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ module: z.string() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return deleteFlowModule(data.module);
  });

export const restoreFlowModulesFn = createServerFn({ method: "POST" }).middleware([sessionMiddleware])
  .handler(
  async ({ context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    return restoreFlowModules();
  });
