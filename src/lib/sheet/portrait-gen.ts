import { createServerFn } from "@tanstack/react-start";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ADMIN_PIN } from "../admin-gate.ts";
import { ownsCharacter, spendUserToken, userTokenCount } from "./account.ts";
import { sessionMiddleware } from "./session.ts";
import { loadWardrobeImage } from "./wardrobe.ts";

const HAIR: Record<string, string> = {
  原髮: "the exact same hairstyle as the source",
  短髮: "a neat bob ending at the ear",
  齊耳短髮: "a neat bob ending at the ear",
  層次短髮: "a layered short cut with soft pieces around the jaw",
  側分短髮: "a short cut with a deep side part",
  寸頭: "a very short buzz cut",
  精靈短髮: "a pixie cut, short at the nape and a little longer on top",
  長髮: "straight hair falling past the shoulders",
  直長髮: "straight hair falling past the shoulders",
  大波浪: "long loose waves",
  齊腰長髮: "straight hair reaching the waist",
  束髮: "hair tied in a low bun",
  低髻: "a low bun at the nape",
  高髻: "a high bun on the crown",
  馬尾: "a high ponytail",
  高馬尾: "a high ponytail",
  低馬尾: "a low ponytail",
  編髮: "one braid over the shoulder",
  側編: "one braid over the shoulder",
  雙麻花: "two symmetrical braids",
  染髮: "the same hair shape dyed a clear auburn red",
  赤色長髮: "long straight hair dyed a clear auburn red",
  兜帽: "a hood pulled up over the hair",
};

const waiting: string[] = [];
let active: { id: string; until: number } | null = null;
let headSince = 0;
const stops = new Map<string, AbortController>();

function sweep() {
  if (active && Date.now() > active.until) {
    stops.get(active.id)?.abort();
    stops.delete(active.id);
    active = null;
  }
}

function aheadOf(id: string) {
  sweep();
  if (active?.id === id) return 0;
  const index = waiting.indexOf(id);
  if (index < 0) return -1;
  if (index === 0 && !active) {
    if (!headSince) headSince = Date.now();
    return 0;
  }
  return index + (active ? 1 : 0);
}

function claim(id: string) {
  sweep();
  if (active?.id === id) {
    active.until = Date.now() + 180_000;
    return true;
  }
  if (active) return false;
  const index = waiting.indexOf(id);
  if (index > 0) return false;
  if (index < 0 && waiting.length > 0) return false;
  if (index === 0) waiting.shift();
  headSince = waiting[0] ? Date.now() : 0;
  active = { id, until: Date.now() + 180_000 };
  return true;
}

function finish(id: string) {
  stops.delete(id);
  if (active?.id === id) active = null;
  if (!active && waiting[0]) headSince = Date.now();
}

export const joinWardrobeQueueFn = createServerFn({ method: "POST" }).handler(async () => {
  const ticket = `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  waiting.push(ticket);
  return { ticket, ahead: aheadOf(ticket) };
});

export const wardrobePlaceFn = createServerFn({ method: "POST" })
  .validator(z.object({ ticket: z.string().min(4).max(40) }))
  .handler(async ({ data }) => ({ ahead: aheadOf(data.ticket) }));

export const cancelWardrobeFn = createServerFn({ method: "POST" })
  .validator(z.object({ ticket: z.string().min(4).max(40) }))
  .handler(async ({ data }) => {
    const index = waiting.indexOf(data.ticket);
    if (index >= 0) waiting.splice(index, 1);
    stops.get(data.ticket)?.abort();
    finish(data.ticket);
    return { ok: true };
  });

function imageError(detail: string, fallback: string) {
  if (/spending-limit|run out of credits|personal-team-blocked/i.test(detail)) {
    return "生圖額度用完了。請到 grok.com 用量頁加點數，或換一把還有額度的金鑰。";
  }
  return detail.slice(0, 180) || fallback;
}

async function readImageResult(res: Response) {
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(imageError(detail, "換衣失敗"));
  }
  const json = (await res.json()) as {
    data?: Array<{ b64_json?: string; url?: string }>;
  };
  const item = json.data?.[0];
  if (item?.b64_json) return { mime: "image/png", b64: item.b64_json };
  if (item?.url) {
    const fetched = await fetch(item.url, { signal: AbortSignal.timeout(30_000) });
    if (!fetched.ok) throw new Error("換衣結果讀不到");
    const mime = fetched.headers.get("content-type")?.split(";")[0] || "image/png";
    const bytes = new Uint8Array(await fetched.arrayBuffer());
    return { mime, b64: Buffer.from(bytes).toString("base64") };
  }
  throw new Error("換衣沒有回圖");
}

export const editWardrobeFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      image: z.string().min(32).max(4_500_000),
      clothes: z.string().max(40).optional(),
      hair: z.string().max(24).optional(),
      shoes: z.string().max(24).optional(),
      accessory: z.string().max(24).optional(),
      expression: z.string().max(24).optional(),
      hat: z.string().max(24).optional(),
      coat: z.string().max(24).optional(),
      designId: z.string().max(40).optional(),
      wearer: z.string().max(8).optional(),
      pose: z.string().max(24).optional(),
      zoom: z.string().max(2_500_000).optional(),
      ticket: z.string().min(4).max(40),
      hold: z.boolean().optional(),
      tabId: z.string().min(1).max(80),
      clerkPin: z.string().max(12).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const admin = data.clerkPin === ADMIN_PIN;
    const owns = admin || (Boolean(context.userId) && (await ownsCharacter(context.userId, data.tabId)));
    if (!owns) throw new Error("只有自己的角色能生成");
    if (!admin) {
      if (!context.userId) throw new Error("先登入");
      if ((await userTokenCount(context.userId)) < 1) throw new Error("沒有 Token");
    }
    if (!claim(data.ticket)) throw new Error("還沒輪到");
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 120_000);
    stops.set(data.ticket, stop);
    const key = process.env.XAI_API_KEY?.trim();
    if (!key) {
      finish(data.ticket);
      throw new Error("這部伺服器還沒有生圖金鑰");
    }
    try {
      const hair = data.hair ? (HAIR[data.hair] ?? data.hair) : "";
      const wearer = data.wearer === "女" ? "female" : data.wearer === "男" ? "male" : "";
      const image = data.image.startsWith("data:") ? data.image : `data:image/jpeg;base64,${data.image}`;
      const design = data.designId ? await loadWardrobeImage(data.designId, false) : null;
      const designUrl = design
        ? `data:${design.type};base64,${Buffer.from(design.bytes).toString("base64")}`
        : "";
      const prompt = [
        designUrl
          ? "The first image is the full-body character. The second image is the clothing design."
          : "Edit this existing full-body character image.",
        "Keep the exact same person, face, body, limb proportions, camera angle, and lighting.",
        "The whole body stays in frame: head, both arms, both hands, both legs and both feet. Do not crop, hide, fade or erase any body part.",
        "The background must stay one flat light gray. No black background, no dark panel, no letterbox.",
        data.pose?.trim()
          ? `Change only the pose to ${data.pose.trim()}.`
          : "Do not move the character. Do not change the pose.",
        data.shoes?.trim() ? `Change the shoes to ${data.shoes.trim()}.` : "Do not change the shoes.",
        data.accessory?.trim()
          ? `Add this accessory: ${data.accessory.trim()}.`
          : "Do not add extra accessories.",
        data.expression?.trim()
          ? `Change only the facial expression to ${data.expression.trim()}.`
          : "Keep the exact same facial expression.",
        data.hat?.trim() ? `Put on this hat: ${data.hat.trim()}.` : "Do not add or change a hat.",
        data.coat?.trim()
          ? `Add this outer layer over the clothes: ${data.coat.trim()}.`
          : "Do not add an extra coat or cloak.",
        data.clothes
          ? designUrl
            ? `Replace only the clothes with the outfit in the second image${wearer ? `, cut for a ${wearer} wearer` : ""}.`
            : `Only change the clothing to ${data.clothes}.`
          : "Keep the exact same clothes.",
        hair ? `Only change the hair to ${hair}.` : "Keep the exact same hair.",
        "No text, no letters, no watermark.",
      ].join(" ");
      const body = designUrl
        ? {
            model: "grok-imagine-image-2.0",
            prompt,
            images: [
              { url: image, type: "image_url" },
              { url: designUrl, type: "image_url" },
            ],
            resolution: "2k",
            quality: "medium",
            response_format: "b64_json",
          }
        : {
            model: "grok-imagine-image-2.0",
            prompt,
            image: { url: image, type: "image_url" },
            resolution: "2k",
            quality: "medium",
            response_format: "b64_json",
          };
      const res = await fetch("https://api.x.ai/v1/images/edits", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
        signal: stop.signal,
      });
      const imageResult = await readImageResult(res);
      if (!admin && context.userId) await spendUserToken(context.userId);
      if (data.hold) clearTimeout(timer);
      if (!data.hold) finish(data.ticket);
      return imageResult;
    } catch (error) {
      finish(data.ticket);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  });

export const editCloseupFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      image: z.string().min(32).max(6_000_000),
      ticket: z.string().min(4).max(40),
    }),
  )
  .handler(async ({ data }) => {
    if (!claim(data.ticket)) throw new Error("還沒輪到");
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 120_000);
    stops.set(data.ticket, stop);
    const key = process.env.XAI_API_KEY?.trim();
    if (!key) {
      finish(data.ticket);
      throw new Error("這部伺服器還沒有生圖金鑰");
    }
    try {
      const image = data.image.startsWith("data:") ? data.image : `data:image/jpeg;base64,${data.image}`;
      const prompt = [
        "Make a sharp bust close-up of this exact character.",
        "Keep the same face, hair, clothes, expression, and art style.",
        "The head is large and fills most of the frame. Include the shoulders. Do not show the full body.",
        "Do not change who this person is.",
        "Flat light gray background. No black panel, no letterbox, no second picture, no text, no blur.",
      ].join(" ");
      const res = await fetch("https://api.x.ai/v1/images/edits", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: "grok-imagine-image-2.0",
          prompt,
          image: { url: image, type: "image_url" },
          resolution: "2k",
          quality: "medium",
          response_format: "b64_json",
        }),
        signal: stop.signal,
      });
      return await readImageResult(res);
    } finally {
      clearTimeout(timer);
      finish(data.ticket);
    }
  });

async function toGif(mp4: Uint8Array) {
  const dir = await mkdtemp(join(tmpdir(), "motion-"));
  const input = join(dir, "in.mp4");
  const output = join(dir, "out.gif");
  await writeFile(input, mp4);
  await new Promise<void>((resolve, reject) => {
    const child = spawn("/usr/local/bin/ffmpeg", [
      "-y",
      "-t",
      "2",
      "-i",
      input,
      "-vf",
      "fps=8,scale=320:-1:flags=lanczos",
      "-loop",
      "0",
      output,
    ]);
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error("gif 失敗"))));
  });
  const bytes = await readFile(output);
  await rm(dir, { recursive: true, force: true });
  return new Uint8Array(bytes);
}

export const editMotionFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      image: z.string().min(32).max(2_500_000),
      motion: z.string().min(1).max(24),
      ticket: z.string().min(4).max(40),
    }),
  )
  .handler(async ({ data }) => {
    if (!claim(data.ticket)) throw new Error("還沒輪到");
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 150_000);
    const key = process.env.XAI_API_KEY?.trim();
    if (!key) {
      finish(data.ticket);
      throw new Error("這部伺服器還沒有生圖金鑰");
    }
    try {
      const image = data.image.startsWith("data:") ? data.image : `data:image/jpeg;base64,${data.image}`;
      const started = await fetch("https://api.x.ai/v1/videos/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: "grok-imagine-video-1.5-lite",
          prompt: `The same character does one small motion: ${data.motion}. Keep the same face, clothes, and background. Camera stays still. No speech. About 2 seconds.`,
          duration: 2,
          resolution: "480p",
          image: { url: image },
        }),
        signal: stop.signal,
      });
      if (!started.ok) {
        const detail = await started.text().catch(() => "");
        throw new Error(imageError(detail, "動態生成失敗"));
      }
      const job = (await started.json()) as { request_id?: string };
      if (!job.request_id) throw new Error("動態沒有開始");
      let url = "";
      for (let i = 0; i < 24; i++) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        if (stop.signal.aborted) throw new Error("已取消");
        const polled = await fetch(`https://api.x.ai/v1/videos/${job.request_id}`, {
          headers: { Authorization: `Bearer ${key}` },
          signal: stop.signal,
        });
        if (!polled.ok) continue;
        const row = (await polled.json()) as { status?: string; video?: { url?: string }; error?: { message?: string } };
        if (row.status === "failed") throw new Error(row.error?.message || "動態失敗");
        if (row.status === "done" && row.video?.url) {
          url = row.video.url;
          break;
        }
      }
      if (!url) throw new Error("動態超時");
      const video = await fetch(url, { signal: stop.signal });
      if (!video.ok) throw new Error("動態讀不到");
      const gif = await toGif(new Uint8Array(await video.arrayBuffer()));
      return { mime: "image/gif", b64: Buffer.from(gif).toString("base64") };
    } finally {
      clearTimeout(timer);
      finish(data.ticket);
    }
  });
