import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  deletePartyBackdrop,
  listPartyBackdrops,
  readGachaBackdrop,
  savePartyBackdrop,
} from "./backdrop-db.ts";

export const listPartyBackdropsFn = createServerFn({ method: "GET" }).handler(
  async () => listPartyBackdrops(),
);

export const uploadPartyBackdropFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      slot: z.number().int().min(1).max(8),
      dataUrl: z.string().min(32).max(11_000_000),
    }),
  )
  .handler(async ({ data }) => {
    const match = data.dataUrl
      .trim()
      .match(/^data:((?:image|video)\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) throw new Error("不是有效圖片或影片");
    const mime = match[1]!;
    const b64 = match[2]!.replace(/\s+/g, "");
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.byteLength < 64) throw new Error("檔案太小");
    return savePartyBackdrop(data.slot, bytes, mime);
  });

export const deletePartyBackdropFn = createServerFn({ method: "POST" })
  .validator(z.object({ slot: z.number().int().min(1).max(8) }))
  .handler(async ({ data }) => deletePartyBackdrop(data.slot));

export const gachaBackdropFn = createServerFn({ method: "GET" }).handler(async () => readGachaBackdrop());

export const uploadGachaBackdropFn = createServerFn({ method: "POST" })
  .validator(z.object({ dataUrl: z.string().min(32).max(2_400_000) }))
  .handler(async ({ data }) => {
    const match = data.dataUrl
      .trim()
      .match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) throw new Error("不是有效圖片");
    const bytes = new Uint8Array(Buffer.from(match[2]!.replace(/\s+/g, ""), "base64"));
    if (bytes.byteLength < 64) throw new Error("圖片太小");
    await savePartyBackdrop(9, bytes, match[1]!);
    return readGachaBackdrop();
  });

export const deleteGachaBackdropFn = createServerFn({ method: "POST" })
  .validator(z.object({}))
  .handler(async () => {
    await deletePartyBackdrop(9);
    return readGachaBackdrop();
  });
