import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
import { imageGenerationClosed } from "./image-gen-policy.ts";
import { saveCharacterPortraitFile } from "./enemy-image.ts";
import { ensureHubLoaded, findHubCharacter, persistImportedHub, writeHubCharacter } from "./hub.ts";
import { saveCutoutToDb } from "./portrait-db.ts";
import { characterCutoutPath } from "./portrait-url.ts";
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
});

async function counts(userId: string) {
  const sql = await getSql();
  await sql.query(
    `create table if not exists game_rules (
      key text primary key,
      value text not null
    )`,
  );
  const key = `createGen:${userId}`;
  const rows = await sql.query<{ value: string }>(`select value from game_rules where key = $1`, [key]);
  let body = 0;
  let zoom = 0;
  try {
    const parsed = JSON.parse(rows[0]?.value || "{}") as { body?: number; zoom?: number };
    body = Math.max(0, Math.round(Number(parsed.body) || 0));
    zoom = Math.max(0, Math.round(Number(parsed.zoom) || 0));
  } catch {
    body = 0;
    zoom = 0;
  }
  return {
    key,
    body,
    zoom,
    bodyLeft: Math.max(0, CREATION_BODY_LIMIT - body),
    zoomLeft: Math.max(0, CREATION_ZOOM_LIMIT - zoom),
  };
}

async function saveCounts(key: string, body: number, zoom: number) {
  const sql = await getSql();
  await sql.query(
    `insert into game_rules (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [key, JSON.stringify({ body, zoom })],
  );
}

export const creationGenStatusFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }) => {
    if (!context.userId) return { bodyLeft: 0, zoomLeft: 0, bodyLimit: CREATION_BODY_LIMIT, zoomLimit: CREATION_ZOOM_LIMIT };
    const row = await counts(context.userId);
    return { bodyLeft: row.bodyLeft, zoomLeft: row.zoomLeft, bodyLimit: CREATION_BODY_LIMIT, zoomLimit: CREATION_ZOOM_LIMIT };
  });

export const generateCreationPairFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(Facts)
  .handler(async (): Promise<{ body: string; zoom: string }> => {
    imageGenerationClosed();
  });

export const generateCreationZoomFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ image: z.string().min(32).max(8_000_000) }))
  .handler(async (): Promise<{ mime: string; b64: string }> => {
    imageGenerationClosed();
  });

function decodeImage(dataUrl: string) {
  const match = dataUrl.trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) throw new Error("不是有效圖片");
  const mime = match[1]!.startsWith("image/png") ? "image/png" : match[1]!;
  const bytes = new Uint8Array(Buffer.from(match[2]!.replace(/\s+/g, ""), "base64"));
  if (bytes.byteLength < 64) throw new Error("圖片太小");
  return { mime, bytes };
}

export const attachCreationPortraitsFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      body: z.string().min(32).max(8_000_000),
      zoom: z.string().min(32).max(8_000_000),
    }),
  )
  .handler(async ({ data }) => {
    const body = decodeImage(data.body);
    const zoom = decodeImage(data.zoom);
    const bodyAt = await saveCutoutToDb(data.id, "body", body.bytes, body.mime);
    const zoomAt = await saveCutoutToDb(data.id, "zoom", zoom.bytes, zoom.mime);
    const src = await saveCharacterPortraitFile(data.id, zoom.bytes, zoom.mime);
    await ensureHubLoaded();
    const live = findHubCharacter(data.id);
    if (live) {
      writeHubCharacter({ ...live, portrait: src }, "play", Date.now(), { replacePortrait: true });
      await persistImportedHub();
    }
    return {
      portrait: src,
      bodyPortrait: characterCutoutPath(data.id, "body", String(bodyAt)),
      zoomPortrait: characterCutoutPath(data.id, "zoom", String(zoomAt)),
    };
  });
