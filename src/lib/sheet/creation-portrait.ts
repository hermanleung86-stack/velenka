import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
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

function keyOrThrow() {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) throw new Error("這部伺服器還沒有生圖金鑰");
  return key;
}

function imageError(detail: string) {
  if (/spending-limit|run out of credits|personal-team-blocked/i.test(detail)) {
    return "生圖額度用完了。請到 grok.com 用量頁加點數，或換一把還有額度的金鑰。";
  }
  return detail.slice(0, 180) || "生成失敗";
}

async function oneImage(body: Record<string, unknown>, endpoint: "generations" | "edits") {
  const res = await fetch(`https://api.x.ai/v1/images/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${keyOrThrow()}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(140_000),
  });
  if (!res.ok) throw new Error(imageError(await res.text().catch(() => "")));
  const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const item = json.data?.[0];
  if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
  if (item?.url) {
    const fetched = await fetch(item.url, { signal: AbortSignal.timeout(30_000) });
    if (!fetched.ok) throw new Error("生成結果讀不到");
    const mime = fetched.headers.get("content-type")?.split(";")[0] || "image/png";
    const bytes = new Uint8Array(await fetched.arrayBuffer());
    return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
  }
  throw new Error("生成沒有回圖");
}

function factLine(data: z.infer<typeof Facts>) {
  return [
    data.gender ? `Gender: ${data.gender}` : "",
    data.origin ? `Social stratum: ${data.origin}` : "",
    data.series ? `Series: ${data.series}` : "",
    data.height ? `Height: ${data.height}` : "",
    data.physique ? `Build: ${data.physique}` : "",
    data.bio ? `Background: ${data.bio}` : "",
    data.look ? `Appearance written by the player: ${data.look}` : "The player did not describe the appearance. Infer a clear face, hair, and clothes from the stratum and background.",
  ]
    .filter(Boolean)
    .join(". ");
}

const PLATE =
  "Illustrated character portrait, not a photo, not chibi. One person only. Crisp hard edges. No white outline, no sticker border, no text, no frame, no scenery. Background is one flat color #00b140 with no gradient.";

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
  .handler(async ({ data, context }) => {
    if (!context.userId) throw new Error("登入後才能生成");
    const row = await counts(context.userId);
    const facts = factLine(data);
    const base = {
      model: "grok-imagine-image-2.0",
      aspect_ratio: "2:3",
      resolution: "1k",
      quality: "medium",
      response_format: "b64_json",
      n: 1,
    };
    const image = await oneImage(
      {
        ...base,
        prompt: `${PLATE} Full body, standing, facing the camera, feet near the bottom, head about one seventh of the height. ${facts}`,
      },
      "generations",
    );
    return { images: [image], bodyLeft: 0, zoomLeft: row.zoomLeft };
  });

export const generateCreationZoomFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ image: z.string().min(32).max(8_000_000) }))
  .handler(async ({ data, context }) => {
    if (!context.userId) throw new Error("登入後才能生成");
    const row = await counts(context.userId);
    if (row.zoomLeft <= 0) throw new Error(`特寫已用完 ${CREATION_ZOOM_LIMIT} 次`);
    const image = await oneImage(
      {
        model: "grok-imagine-image-2.0",
        prompt:
          "Turn this into one waist-up portrait of the exact same character. Keep the same face, hair, clothes, and art style. Frame from the top of the hair down to just above the waist. Include the whole head, neck, shoulders, chest, and upper arms. Do not show the hips, legs, or feet. Crisp hard edges. No white outline, no sticker border, no halo, no text. Background is one flat color #00b140 with no gradient. One person only.",
        image: { url: data.image, type: "image_url" },
        resolution: "2k",
        quality: "medium",
        response_format: "b64_json",
      },
      "edits",
    );
    await saveCounts(row.key, row.body, row.zoom + 1);
    return { image, zoomLeft: row.zoomLeft - 1 };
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
