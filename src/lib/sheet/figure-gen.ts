import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { imageGenerationClosed } from "./image-gen-policy.ts";
import { assertCharacterWriter } from "./access.ts";
import { sessionMiddleware } from "./session.ts";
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

export const listOriginalsFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }) => {
    const { isConfiguredGm } = await import("../auth/gm-allowlist.ts");
    if (!isConfiguredGm(context.userId)) return {};
    return listOriginalMeta();
  });

export const ensureOriginalFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ context, data }) => {
    await assertCharacterWriter(context.userId, data.id);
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
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80), kind: Kind }))
  .handler(async ({ context, data }): Promise<{ url: string; heightCm: number }> => {
    await assertCharacterWriter(context.userId, data.id);
    imageGenerationClosed();
  });

export const generateNpcFigureFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80), kind: Kind }))
  .handler(async ({ context }): Promise<{ url: string; heightCm: number }> => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    imageGenerationClosed();
  });
