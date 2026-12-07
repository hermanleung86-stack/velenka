import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
import { assertCharacterWriter, assertGm } from "./access.ts";
import { saveCutoutToDb, deleteCutoutFromDb, loadCutoutFromDb } from "./portrait-db.ts";
import { characterCutoutPath } from "./portrait-url.ts";
import { sessionMiddleware } from "./session.ts";
import { OUTFITS, plateScopes, posesFor, styleKey, type PoseId } from "./outfit-catalog.ts";

const Pose = z.enum(["stand", "arms", "wave", "step", "photo"]);

async function ensureStyleTables() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists outfit_plates (
      look_key text not null,
      slot text not null,
      mime text not null,
      data text not null,
      primary key (look_key, slot)
    )`,
  );
  await sql.query(
    `create table if not exists character_style (
      tab_id text primary key,
      look_key text not null,
      outfit_id text not null,
      pose_id text not null,
      updated_at bigint not null
    )`,
  );
  await sql.query(
    `create table if not exists character_style_fav (
      tab_id text not null,
      look_key text not null,
      primary key (tab_id, look_key)
    )`,
  );
}

function parseDataUrl(value: string) {
  const match = value.trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) throw new Error("不是有效圖片");
  const mime = match[1]!;
  const b64 = match[2]!.replace(/\s+/g, "");
  if (Buffer.from(b64, "base64").byteLength < 64) throw new Error("圖片太小");
  return { mime, b64 };
}

async function plateReady(lookKey: string) {
  const sql = await getSql();
  const rows = await sql.query<{ slot: string }>(`select slot from outfit_plates where look_key = $1`, [lookKey]);
  const slots = new Set(rows.map((row) => row.slot));
  return slots.has("body") && slots.has("head");
}

async function resolveLookKey(character: { tabId: string; name: string }, outfitId: string, poseId: PoseId) {
  const outfit = OUTFITS.find((item) => item.id === outfitId);
  if (!outfit || !outfit.poses.includes(poseId)) return null;
  for (const scope of plateScopes(character)) {
    if (outfit.scope !== "shared" && outfit.scope !== scope) continue;
    const key = styleKey(scope, outfitId, poseId);
    if (await plateReady(key)) return key;
  }
  return null;
}

export async function importOutfitPlates(
  userId: string | null | undefined,
  items: Array<{ characterId: string; outfitId: string; poseId: PoseId; body: string; head: string }>,
) {
  assertGm(userId);
  await ensureStyleTables();
  const sql = await getSql();
  const saved: string[] = [];
  for (const item of items) {
    if (!posesFor(item.outfitId).includes(item.poseId)) throw new Error(`${item.outfitId} 沒有姿勢 ${item.poseId}`);
    const key = styleKey(item.characterId.trim().toLowerCase(), item.outfitId, item.poseId);
    const body = parseDataUrl(item.body);
    const head = parseDataUrl(item.head);
    for (const slot of [
      { slot: "body", ...body },
      { slot: "head", ...head },
    ]) {
      await sql.query(
        `insert into outfit_plates (look_key, slot, mime, data) values ($1,$2,$3,$4)
         on conflict (look_key, slot) do update set mime = excluded.mime, data = excluded.data`,
        [key, slot.slot, slot.mime, slot.b64],
      );
    }
    saved.push(key);
  }
  return { saved };
}

export async function previewOutfit(
  userId: string | null | undefined,
  input: { tabId: string; name?: string; outfitId: string; poseId: PoseId; slot: "body" | "head" },
) {
  await assertCharacterWriter(userId, input.tabId);
  await ensureStyleTables();
  const lookKey = await resolveLookKey({ tabId: input.tabId, name: input.name ?? "" }, input.outfitId, input.poseId);
  if (!lookKey) return { ready: false as const };
  const sql = await getSql();
  const rows = await sql.query<{ mime: string; data: string }>(
    `select mime, data from outfit_plates where look_key = $1 and slot = $2 limit 1`,
    [lookKey, input.slot],
  );
  const plate = rows[0];
  if (!plate?.data) return { ready: false as const };
  return { ready: true as const, lookKey, mime: plate.mime, data: plate.data };
}

export async function applyOutfit(
  userId: string | null | undefined,
  input: { tabId: string; name?: string; outfitId: string; poseId: PoseId },
) {
  await assertCharacterWriter(userId, input.tabId);
  if (!posesFor(input.outfitId).includes(input.poseId)) throw new Error("這套衣服沒有這個姿勢");
  await ensureStyleTables();
  const lookKey = await resolveLookKey({ tabId: input.tabId, name: input.name ?? "" }, input.outfitId, input.poseId);
  if (!lookKey) throw new Error("這個組合還沒有圖");
  const sql = await getSql();
  const plates = await sql.query<{ slot: string; mime: string; data: string }>(
    `select slot, mime, data from outfit_plates where look_key = $1 and slot in ('body', 'head')`,
    [lookKey],
  );
  const body = plates.find((row) => row.slot === "body");
  const head = plates.find((row) => row.slot === "head");
  if (!body || !head) throw new Error("這個組合還沒有圖");
  const tabId = input.tabId.trim();
  const bodyAt = await saveCutoutToDb(tabId, "worn", new Uint8Array(Buffer.from(body.data, "base64")), body.mime);
  const headAt = await saveCutoutToDb(tabId, "wornzoom", new Uint8Array(Buffer.from(head.data, "base64")), head.mime);
  await sql.query(
    `insert into character_style (tab_id, look_key, outfit_id, pose_id, updated_at)
     values ($1,$2,$3,$4,$5)
     on conflict (tab_id) do update set look_key = excluded.look_key, outfit_id = excluded.outfit_id, pose_id = excluded.pose_id, updated_at = excluded.updated_at`,
    [tabId.toLowerCase(), lookKey, input.outfitId, input.poseId, Date.now()],
  );
  return {
    lookKey,
    wornBody: characterCutoutPath(tabId, "worn", String(bodyAt)),
    wornZoom: characterCutoutPath(tabId, "wornzoom", String(headAt)),
  };
}

export async function revertOutfit(userId: string | null | undefined, tabId: string) {
  await assertCharacterWriter(userId, tabId);
  await ensureStyleTables();
  await deleteCutoutFromDb(tabId, "worn");
  await deleteCutoutFromDb(tabId, "wornzoom");
  const sql = await getSql();
  await sql.query(`delete from character_style where tab_id = $1`, [tabId.trim().toLowerCase()]);
  return { ok: true as const };
}

export async function favoriteOutfit(
  userId: string | null | undefined,
  input: { tabId: string; name?: string; outfitId: string; poseId: PoseId; on: boolean },
) {
  await assertCharacterWriter(userId, input.tabId);
  await ensureStyleTables();
  const lookKey = await resolveLookKey({ tabId: input.tabId, name: input.name ?? "" }, input.outfitId, input.poseId);
  if (!lookKey) throw new Error("這個組合還沒有圖");
  const sql = await getSql();
  const tabId = input.tabId.trim().toLowerCase();
  if (input.on) {
    await sql.query(
      `insert into character_style_fav (tab_id, look_key) values ($1,$2) on conflict do nothing`,
      [tabId, lookKey],
    );
  } else {
    await sql.query(`delete from character_style_fav where tab_id = $1 and look_key = $2`, [tabId, lookKey]);
  }
  return { lookKey };
}

export async function readOutfitState(tabId: string) {
  await ensureStyleTables();
  await loadCutoutFromDb(tabId, "worn");
  const sql = await getSql();
  const id = tabId.trim().toLowerCase();
  const style = await sql.query<{ look_key: string; outfit_id: string; pose_id: string }>(
    `select look_key, outfit_id, pose_id from character_style where tab_id = $1`,
    [id],
  );
  const favs = await sql.query<{ look_key: string }>(
    `select look_key from character_style_fav where tab_id = $1`,
    [id],
  );
  const cuts = await sql.query<{ kind: string; data: string }>(
    `select kind, data from character_cutouts where tab_id = $1 and kind in ('worn', 'wornzoom')`,
    [id],
  );
  return {
    style: style[0] ?? null,
    favorites: favs.map((row) => row.look_key),
    body: cuts.find((row) => row.kind === "worn")?.data ?? "",
    head: cuts.find((row) => row.kind === "wornzoom")?.data ?? "",
  };
}

export const previewOutfitFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      tabId: z.string().min(1).max(80),
      name: z.string().max(40).optional(),
      outfitId: z.string().min(1).max(40),
      poseId: Pose,
      slot: z.enum(["body", "head"]),
    }),
  )
  .handler(async ({ data, context }) =>
    previewOutfit(context.userId, {
      tabId: data.tabId,
      name: data.name,
      outfitId: data.outfitId,
      poseId: data.poseId,
      slot: data.slot,
    }),
  );

export const listOutfitBoardFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .validator(z.object({ tabId: z.string().min(1).max(80), name: z.string().max(40).optional() }))
  .handler(async ({ data }) => {
    await ensureStyleTables();
    const sql = await getSql();
    const character = { tabId: data.tabId, name: data.name ?? "" };
    const ready: string[] = [];
    for (const outfit of OUTFITS) {
      for (const poseId of outfit.poses) {
        const key = await resolveLookKey(character, outfit.id, poseId);
        if (key) ready.push(`${outfit.id}:${poseId}`);
      }
    }
    const style = await sql.query<{ look_key: string; outfit_id: string; pose_id: string }>(
      `select look_key, outfit_id, pose_id from character_style where tab_id = $1`,
      [data.tabId.trim().toLowerCase()],
    );
    const favs = await sql.query<{ look_key: string }>(
      `select look_key from character_style_fav where tab_id = $1`,
      [data.tabId.trim().toLowerCase()],
    );
    return {
      outfits: OUTFITS,
      ready,
      applied: style[0] ?? null,
      favorites: favs.map((row) => row.look_key),
    };
  });

export const applyOutfitFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      tabId: z.string().min(1).max(80),
      name: z.string().max(40).optional(),
      outfitId: z.string().min(1).max(40),
      poseId: Pose,
    }),
  )
  .handler(async ({ data, context }) =>
    applyOutfit(context.userId, {
      tabId: data.tabId,
      name: data.name,
      outfitId: data.outfitId,
      poseId: data.poseId,
    }),
  );

export const revertOutfitFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ tabId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => revertOutfit(context.userId, data.tabId));

export const favoriteOutfitFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      tabId: z.string().min(1).max(80),
      name: z.string().max(40).optional(),
      outfitId: z.string().min(1).max(40),
      poseId: Pose,
      on: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) =>
    favoriteOutfit(context.userId, {
      tabId: data.tabId,
      name: data.name,
      outfitId: data.outfitId,
      poseId: data.poseId,
      on: data.on,
    }),
  );

const PlateItem = z.object({
  characterId: z.string().min(1).max(40),
  outfitId: z.string().min(1).max(40),
  poseId: Pose,
  body: z.string().min(32).max(8_000_000),
  head: z.string().min(32).max(8_000_000),
});

export const importOutfitPlatesFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ items: z.array(PlateItem).min(1).max(12) }))
  .handler(async ({ data, context }) => importOutfitPlates(context.userId, data.items));
