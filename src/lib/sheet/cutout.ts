import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  deleteCutoutFromDb,
  deleteCharacterLook,
  listCharacterLooks,
  listCutoutMeta,
  loadCutoutFromDb,
  saveCharacterLook,
  saveCutoutToDb,
} from "./portrait-db.ts";
import { characterCutoutPath, characterLookPath, type CutoutKind } from "./portrait-url.ts";
import type { Character } from "./types.ts";

const Kind = z.enum(["body", "zoom", "motion", "worn", "wornzoom"]);

export async function withCutouts(character: Character): Promise<Character> {
  const id = character.tabId.trim();
  if (!id) return character;
  const [zoom, body, motion, worn, wornZoom] = await Promise.all([
    loadCutoutFromDb(id, "zoom"),
    loadCutoutFromDb(id, "body"),
    loadCutoutFromDb(id, "motion"),
    loadCutoutFromDb(id, "worn"),
    loadCutoutFromDb(id, "wornzoom"),
  ]);
  // DB 冇 cutout 時保留卡上嘅 filler 圖路徑；hub 寫入會清走 zoom/body，
  // 所以卡 portrait 係 filler 路徑時再由佢推導 -close/-full，唔好變 null。
  const fillerBase = character.portrait?.trim().match(/^\/assets\/filler28\/([A-Za-z0-9_-]+)\.webp$/)?.[1];
  const cardZoom =
    character.zoomPortrait?.startsWith("/assets/filler28/")
      ? character.zoomPortrait
      : fillerBase
        ? `/assets/filler28/${fillerBase}-close.webp`
        : null;
  const cardBody =
    character.bodyPortrait?.startsWith("/assets/filler28/")
      ? character.bodyPortrait
      : fillerBase
        ? `/assets/filler28/${fillerBase}-full.webp`
        : null;
  return {
    ...character,
    zoomPortrait: zoom ? characterCutoutPath(id, "zoom", String(zoom.updatedAt)) : cardZoom,
    bodyPortrait: body ? characterCutoutPath(id, "body", String(body.updatedAt)) : cardBody,
    motionPortrait: motion ? characterCutoutPath(id, "motion", String(motion.updatedAt)) : null,
    wornBody: worn ? characterCutoutPath(id, "worn", String(worn.updatedAt)) : null,
    wornZoom: wornZoom ? characterCutoutPath(id, "wornzoom", String(wornZoom.updatedAt)) : null,
  };
}

export const listCutoutsFn = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await listCutoutMeta();
  const map: Record<string, { body?: number; zoom?: number; motion?: number; worn?: number; wornzoom?: number }> = {};
  for (const row of rows) {
    const cur = map[row.tabId] ?? {};
    if (row.kind === "body" || row.kind === "zoom" || row.kind === "motion" || row.kind === "worn" || row.kind === "wornzoom") {
      cur[row.kind] = row.updatedAt;
    }
    map[row.tabId] = cur;
  }
  return map;
});

export const uploadCutoutFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      kind: Kind,
      dataUrl: z.string().min(32).max(14_000_000),
    }),
  )
  .handler(async ({ data }) => {
    const match = data.dataUrl
      .trim()
      .match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) throw new Error("不是有效圖片");
    const mime = match[1]!.startsWith("image/png") ? "image/png" : match[1]!;
    const b64 = match[2]!.replace(/\s+/g, "");
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.byteLength < 64) throw new Error("圖片太小");
    const at = await saveCutoutToDb(data.id, data.kind as CutoutKind, bytes, mime);
    return {
      id: data.id,
      kind: data.kind as CutoutKind,
      url: characterCutoutPath(data.id, data.kind as CutoutKind, String(at)),
      at,
    };
  });

export const deleteCutoutFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      kind: Kind,
    }),
  )
  .handler(async ({ data }) => {
    await deleteCutoutFromDb(data.id, data.kind as CutoutKind);
    return { id: data.id, kind: data.kind };
  });

export const listCharacterLooksFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    const rows = await listCharacterLooks(data.id);
    return rows.map((row) => ({
      ...row,
      url: characterLookPath(data.id, row.id, String(row.at)),
    }));
  });

export const saveCharacterLookFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      dataUrl: z.string().min(32).max(14_000_000),
      original: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const match = data.dataUrl
      .trim()
      .match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) throw new Error("不是有效圖片");
    const b64 = match[2]!.replace(/\s+/g, "");
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.byteLength < 64) throw new Error("圖片太小");
    const saved = await saveCharacterLook(data.id, bytes, match[1]!, Boolean(data.original));
    return {
      ...saved,
      url: characterLookPath(data.id, saved.id, String(saved.at)),
    };
  });

export const deleteCharacterLookFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80), lookId: z.string().min(1).max(40) }))
  .handler(async ({ data }) => {
    await deleteCharacterLook(data.id, data.lookId);
    return { id: data.id, lookId: data.lookId };
  });
