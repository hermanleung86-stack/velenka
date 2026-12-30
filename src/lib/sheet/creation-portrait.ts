import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { sessionMiddleware } from "./session.ts";

export const CREATION_BODY_LIMIT = 2;
export const CREATION_ZOOM_LIMIT = 1;

const Facts = z.object({
  gender: z.string().max(20).optional(),
  origin: z.string().max(40).optional(),
  series: z.string().max(40).optional(),
  height: z.string().max(20).optional(),
  physique: z.string().max(40).optional(),
  bio: z.string().max(800).optional(),
  look: z.string().max(400).optional(),
  age: z.string().max(20).optional(),
  kind: z.string().max(20).optional(),
  school: z.string().max(20).optional(),
  profession: z.string().max(40).optional(),
  skinTone: z.enum(["白皙", "自然", "麥色", "古銅", "深棕", "深色"]).optional(),
  faceType: z.enum(["亞洲人", "外國人"]).optional(),
  hairColor: z.enum(["黑色", "深啡", "淺啡", "金色", "紅色", "銀灰", "白色", "藍色", "綠色", "粉紅", "紫色"]).optional(),
  eyeColor: z.enum(["黑色", "深啡", "淺啡", "灰色", "藍色", "綠色", "琥珀色", "紅色", "紫色", "金色"]).optional(),
});

export const creationGenStatusFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }) => {
    const { creationQuota } = await import("./creation-portrait.server");
    return creationQuota(context.userId);
  });

export const generateCreationLookFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(Facts)
  .handler(async ({ data, context }) => {
    if (!context.userId) throw new Error("登入後才能生成");
    const { renderCreationLook } = await import("./creation-portrait.server");
    const result = await renderCreationLook(data);
    return { image: result.preview };
  });

export const reviseCreationSurfaceFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ image: z.string().min(32).max(8_000_000), note: z.string().min(1).max(200) }))
  .handler(async ({ data, context }) => {
    if (!context.userId) throw new Error("登入後才能生成");
    const { reviseCreationSurfaceImage } = await import("./creation-portrait.server");
    const result = await reviseCreationSurfaceImage(data.image, data.note);
    return { image: result.preview };
  });

export const generateCreationPairFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(Facts)
  .handler(async ({ data, context }) => {
    if (!context.userId) throw new Error("登入後才能生成");
    const { makeCreationPair } = await import("./creation-portrait.server");
    return makeCreationPair(context.userId, data);
  });

export const generateCreationZoomFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ image: z.string().min(32).max(8_000_000) }))
  .handler(async ({ data, context }) => {
    if (!context.userId) throw new Error("登入後才能生成");
    const { makeCreationZoom } = await import("./creation-portrait.server");
    return makeCreationZoom(context.userId, data.image);
  });

export const attachCreationPortraitsFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      body: z.string().min(32).max(8_000_000),
      zoom: z.string().min(32).max(8_000_000).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { attachCreationPortraits } = await import("./creation-portrait.server");
    return attachCreationPortraits(data.id, data.body, data.zoom);
  });
