import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { readSavedCharacterPortrait } from "./enemy-image.ts";
import { loadNpcPortrait, saveNpcFigure } from "./npc-db.ts";
import { listOriginalMeta, loadOriginalFromDb, saveCutoutToDb, saveOriginalToDb } from "./portrait-db.ts";
import { ensureHubLoaded, findHubCharacter } from "./hub.ts";
import { characterCutoutPath, characterOriginalPath, type CutoutKind } from "./portrait-url.ts";

const Kind = z.enum(["body", "zoom"]);

export function heightCm(raw: string | undefined, gender: string | undefined) {
  const text = (raw ?? "").trim().toLowerCase();
  const female = /女/.test(gender ?? "");
  const fallback = female ? 160 : 172;
  if (!text) return fallback;
  const feet = text.match(
    /(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|英尺|呎|')\s*(\d+(?:\.\d+)?)?\s*(?:in|inch|inches|英寸|吋|寸|")?/,
  );
  if (feet && /ft|feet|foot|英尺|呎|'/.test(text)) {
    const cm = Number(feet[1]) * 30.48 + Number(feet[2] || 0) * 2.54;
    if (cm >= 80 && cm <= 250) return Math.round(cm);
  }
  const found = text.match(/(\d+(?:\.\d+)?)/);
  if (!found) {
    const words = text.replace(/身高/g, "");
    if (/中等|普通|一般/.test(words)) return fallback;
    if (/嬌小|很矮|矮小|矮/.test(words)) return female ? 150 : 160;
    if (/很高|高大|高挑|高/.test(words)) return female ? 172 : 185;
    return fallback;
  }
  let n = Number(found[1]);
  if (/毫米|\bmm\b/.test(text)) n /= 10;
  else if ((/米|公尺|\bm\b/.test(text) && !/厘米|公分|\bcm\b/.test(text)) || (n > 0 && n < 3)) n *= 100;
  if (n >= 80 && n <= 250) return Math.round(n);
  return fallback;
}

async function imageResult(res: Response) {
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      /spending-limit|run out of credits|personal-team-blocked/i.test(detail)
        ? "生圖額度用完了。請到 grok.com 用量頁加點數，或換一把還有額度的金鑰。"
        : detail.slice(0, 180) || "生成失敗",
    );
  }
  const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const item = json.data?.[0];
  if (item?.b64_json) return { mime: "image/png", b64: item.b64_json };
  if (item?.url) {
    const fetched = await fetch(item.url, { signal: AbortSignal.timeout(30_000) });
    if (!fetched.ok) throw new Error("生成結果讀不到");
    const mime = fetched.headers.get("content-type")?.split(";")[0] || "image/png";
    const bytes = new Uint8Array(await fetched.arrayBuffer());
    return { mime, b64: Buffer.from(bytes).toString("base64") };
  }
  throw new Error("生成沒有回圖");
}

export const listOriginalsFn = createServerFn({ method: "GET" }).handler(async () => listOriginalMeta());

export const ensureOriginalFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    const existing = await loadOriginalFromDb(data.id);
    if (existing) {
      return {
        url: characterOriginalPath(data.id, String(existing.updatedAt)),
        updatedAt: existing.updatedAt,
        created: false,
      };
    }
    const portrait = await readSavedCharacterPortrait(data.id);
    if (!portrait) throw new Error("沒有可保存的原頭像");
    const updatedAt = await saveOriginalToDb(data.id, portrait.bytes, portrait.type);
    return {
      url: characterOriginalPath(data.id, String(updatedAt)),
      updatedAt,
      created: true,
    };
  });

export const generateFigureFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80), kind: Kind }))
  .handler(async ({ data }) => {
    const key = process.env.XAI_API_KEY?.trim();
    if (!key) throw new Error("這部伺服器還沒有生圖金鑰");
    const source = (await loadOriginalFromDb(data.id)) ?? (await readSavedCharacterPortrait(data.id));
    if (!source) throw new Error("沒有原頭像");
    await ensureHubLoaded();
    const character = findHubCharacter(data.id);
    const cm = heightCm(character?.height, character?.gender);
    const shape = character?.physique?.trim() || "標準體型";
    const url = `data:${source.type};base64,${Buffer.from(source.bytes).toString("base64")}`;
    const prompt =
      data.kind === "body"
        ? `Turn this into one full-body standing picture of the exact same character. Keep the same face, hair, clothes, and art style. Body shape: ${shape}. Keep that build, but use a standard head size, about one seventh of the body height. Do not make the head tiny or the neck too thin. The character is ${cm} cm tall. Feet near the bottom. A 190 cm person nearly touches the top of the frame; this ${cm} cm person is proportionally shorter, with empty space only above the head. Crisp hard edges. No white outline, no sticker border, no halo, no glow, no blur, no soft shadow, no gray fringe. Hair and clothes must meet the background directly. Background is one flat color #00b140 with no gradient. Do not outline the figure in white or black. One person only. No scenery, no frame, no second panel, no text.`
        : `Turn this into one waist-up portrait of the exact same character. Keep the same face, hair, clothes, and art style. Body shape note: ${shape}, but keep a normal head size. Frame from the top of the hair down to just above the waist. Include the whole head, neck, shoulders, chest, and upper arms. Do not crop at the neck or shoulders. Do not show the hips, legs, or feet, and do not show the full body. Crisp hard edges. No white outline, no sticker border, no halo, no glow, no blur, no soft shadow, no gray fringe. Hair and clothes must meet the background directly. Background is one flat color #00b140 with no gradient. Do not outline the figure in white or black. One person only. No scenery, no frame, no second panel, no text.`;
    const resolution = "2k";
    const quality = "medium";
    const res = await fetch("https://api.x.ai/v1/images/edits", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "grok-imagine-image-2.0",
        prompt,
        image: { url, type: "image_url" },
        resolution,
        quality,
        response_format: "b64_json",
      }),
      signal: AbortSignal.timeout(150_000),
    });
    const image = await imageResult(res);
    const bytes = new Uint8Array(Buffer.from(image.b64, "base64"));
    const at = await saveCutoutToDb(data.id, data.kind as CutoutKind, bytes, image.mime);
    return {
      url: characterCutoutPath(data.id, data.kind as CutoutKind, String(at)),
      at,
      heightCm: data.kind === "body" ? cm : 0,
    };
  });

export const generateNpcFigureFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80), kind: Kind }))
  .handler(async ({ data }) => {
    const key = process.env.XAI_API_KEY?.trim();
    if (!key) throw new Error("這部伺服器還沒有生圖金鑰");
    const source = await loadNpcPortrait(data.id);
    if (!source) throw new Error("先加上 NPC 頭像");
    const cm = 170;
    const url = `data:${source.type};base64,${Buffer.from(source.bytes).toString("base64")}`;
    const prompt =
      data.kind === "body"
        ? `Turn this into one full-body standing picture of the exact same character. Keep the same face, hair, clothes, and art style. Use a standard head size, about one seventh of the body height. Feet near the bottom. Crisp hard edges. No white outline, no sticker border, no halo, no glow, no blur. Hair and clothes must meet the background directly. Background is one flat color #00b140 with no gradient. One person only. No scenery, no frame, no text.`
        : `Turn this into one waist-up portrait of the exact same character. Keep the same face, hair, clothes, and art style. Frame from the top of the hair down to just above the waist. Include the whole head, neck, shoulders, chest, and upper arms. Do not show the hips, legs, or feet. Crisp hard edges. No white outline, no sticker border, no halo, no glow, no blur. Hair and clothes must meet the background directly. Background is one flat color #00b140 with no gradient. One person only. No scenery, no frame, no text.`;
    const res = await fetch("https://api.x.ai/v1/images/edits", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "grok-imagine-image-2.0",
        prompt,
        image: { url, type: "image_url" },
        resolution: "2k",
        quality: "medium",
        response_format: "b64_json",
      }),
      signal: AbortSignal.timeout(150_000),
    });
    const image = await imageResult(res);
    const bytes = new Uint8Array(Buffer.from(image.b64, "base64"));
    const raw = Buffer.from(bytes).toString("base64");
    const saved = await saveNpcFigure(data.id, data.kind, raw, image.mime);
    return {
      url: `/api/npc-portrait/${encodeURIComponent(data.id)}?kind=${data.kind}&v=${saved.at}`,
      at: saved.at,
      heightCm: data.kind === "body" ? cm : 0,
    };
  });
