import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";

export const IMAGE_RESOLUTIONS = ["1k", "2k"] as const;
export const IMAGE_QUALITIES = ["low", "medium"] as const;

export type ImageResolution = (typeof IMAGE_RESOLUTIONS)[number];
export type ImageQuality = (typeof IMAGE_QUALITIES)[number];

export type ImageGenSetting = {
  resolution: ImageResolution;
  quality: ImageQuality;
};

const PRICES: Record<ImageResolution, Record<ImageQuality, number>> = {
  "1k": { low: 0.04, medium: 0.06 },
  "2k": { low: 0.06, medium: 0.08 },
};

export function imagePrice(setting: ImageGenSetting) {
  return PRICES[setting.resolution][setting.quality];
}

function clean(raw: { resolution?: string; quality?: string } | undefined): ImageGenSetting {
  const resolution = raw?.resolution === "2k" || raw?.resolution === "1.5k" ? "2k" : "1k";
  const quality = IMAGE_QUALITIES.includes(raw?.quality as ImageQuality) ? (raw?.quality as ImageQuality) : "medium";
  return { resolution, quality };
}

/** The image API only accepts 1k or 2k. 2k medium is the sharpest. */
export function servedImageSetting(setting: ImageGenSetting): ImageGenSetting {
  return {
    resolution: setting.resolution === "1k" ? "1k" : "2k",
    quality: setting.quality === "low" ? "low" : "medium",
  };
}

async function ensureTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists image_gen_setting (
      id text primary key,
      resolution text not null,
      quality text not null
    )`,
  );
}

export async function loadImageGenSetting(): Promise<ImageGenSetting> {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{ resolution: string; quality: string }>(
    `select resolution, quality from image_gen_setting where id = 'image' limit 1`,
  );
  return clean(rows[0]);
}

export const getImageGenSettingFn = createServerFn({ method: "GET" }).handler(async () => loadImageGenSetting());

export const setImageGenSettingFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      resolution: z.enum(IMAGE_RESOLUTIONS),
      quality: z.enum(IMAGE_QUALITIES),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    const sql = await getSql();
    await sql.query(
      `insert into image_gen_setting (id, resolution, quality) values ('image',$1,$2)
       on conflict (id) do update set resolution = excluded.resolution, quality = excluded.quality`,
      [data.resolution, data.quality],
    );
    return data;
  });

export async function loadWardrobeGenResolution(): Promise<ImageResolution> {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{ resolution: string }>(
    `select resolution from image_gen_setting where id = 'wardrobe' limit 1`,
  );
  const value = rows[0]?.resolution;
  if (value === "2k" || value === "1.5k") return "2k";
  return "1k";
}

export const getWardrobeGenSettingFn = createServerFn({ method: "GET" }).handler(async () => ({
  resolution: await loadWardrobeGenResolution(),
}));

export type CloseupMode = "crop" | "separate";

export async function loadCloseupMode(): Promise<CloseupMode> {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{ resolution: string }>(
    `select resolution from image_gen_setting where id = 'closeup' limit 1`,
  );
  return rows[0]?.resolution === "separate" ? "separate" : "crop";
}

export const getCloseupModeFn = createServerFn({ method: "GET" }).handler(async () => ({
  mode: await loadCloseupMode(),
}));

export const setCloseupModeFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ mode: z.enum(["crop", "separate"]) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    const sql = await getSql();
    await sql.query(
      `insert into image_gen_setting (id, resolution, quality) values ('closeup',$1,'low')
       on conflict (id) do update set resolution = excluded.resolution`,
      [data.mode],
    );
    return data;
  });

export const setWardrobeGenSettingFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ resolution: z.enum(IMAGE_RESOLUTIONS) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    const sql = await getSql();
    await sql.query(
      `insert into image_gen_setting (id, resolution, quality) values ('wardrobe',$1,'low')
       on conflict (id) do update set resolution = excluded.resolution`,
      [data.resolution],
    );
    return data;
  });
