import sharp from "sharp";
import { z } from "zod";
import { getSql } from "../db.ts";
import { ADMIN_PIN } from "../admin-gate.ts";
import { ownsCharacter, spendUserToken, userTokenCount } from "./account.ts";
import { loadCharacterLook, loadCutoutFromDb, loadOriginalFromDb, saveCutoutToDb } from "./portrait-db.ts";
import { portraitFileKey } from "./portrait-url.ts";
import {
  DRESS_DAILY_CAP,
  DRESS_PARTS,
  dressName,
  dressPrompt,
  type DressPartId,
  type DressPick,
} from "./dressing-catalog.ts";

const running = new Set<string>();

/** 暫時開放：不登入、不限角色、不扣 Token。改回 false 即恢復帳號限制。 */
const DRESSING_OPEN = true;

const pickSchema = z.object({
  top: z.string().max(24),
  bottom: z.string().max(24),
  shoes: z.string().max(24),
  accessory: z.string().max(24),
  hair: z.string().max(24),
  expression: z.string().max(24),
  pose: z.string().max(24),
});

export type DressingJobView = {
  jobId: string;
  characterId: string;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  prompt: string;
  fullBodyUrl: string;
  closeUpUrl: string;
  error: string;
  createdAt: number;
  prototype: boolean;
};

function prototypeMode() {
  return !process.env.XAI_API_KEY?.trim();
}

function asPick(raw: string): DressPick {
  const parsed = pickSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) throw new Error("造型選擇不完整");
  return parsed.data;
}

function knownPick(pick: DressPick) {
  for (const part of DRESS_PARTS) {
    const value = pick[part.id]?.trim() ?? "";
    if (!value || value.length > 24) throw new Error(`${part.label}不能生成`);
  }
}

async function ensureTables() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists dressing_jobs (
      id text primary key,
      character_id text not null,
      user_id text not null,
      parts text not null,
      prompt text not null,
      status text not null,
      progress integer not null default 0,
      look_id text not null default '',
      error text not null default '',
      charged integer not null default 0,
      created_at bigint not null
    )`,
  );
  await sql.query(`alter table dressing_jobs add column if not exists beat bigint not null default 0`);
  await sql.query(
    `create table if not exists dressing_looks (
      character_id text not null,
      look_id text not null,
      name text not null,
      parts text not null,
      body text not null,
      closeup text not null,
      mime text not null default 'image/png',
      created_at bigint not null,
      primary key (character_id, look_id)
    )`,
  );
  await sql.query(
    `create table if not exists dressing_worn (
      character_id text primary key,
      look_id text not null
    )`,
  );
}

function jobUrls(characterId: string, lookId: string) {
  if (!lookId) return { fullBodyUrl: "", closeUpUrl: "" };
  const base = `/api/dressing-room/look/${encodeURIComponent(characterId)}/${encodeURIComponent(lookId)}`;
  return { fullBodyUrl: `${base}?part=body`, closeUpUrl: `${base}?part=closeup` };
}

function viewJob(row: {
  id: string;
  character_id: string;
  status: string;
  progress: number | string;
  prompt: string;
  look_id: string;
  error: string;
  created_at: number | string;
}): DressingJobView {
  const urls = jobUrls(row.character_id, row.look_id);
  const status = row.status === "queued" || row.status === "running" || row.status === "done" || row.status === "failed" ? row.status : "failed";
  return {
    jobId: row.id,
    characterId: row.character_id,
    status,
    progress: Number(row.progress) || 0,
    prompt: row.prompt,
    fullBodyUrl: urls.fullBodyUrl,
    closeUpUrl: urls.closeUpUrl,
    error: row.error,
    createdAt: Number(row.created_at) || 0,
    prototype: prototypeMode(),
  };
}

async function actor(clerkPin?: string, userId?: string) {
  if (DRESSING_OPEN) return { userId: userId || "guest", admin: true };
  if (clerkPin === ADMIN_PIN) return { userId: "clerk", admin: true };
  if (userId) return { userId, admin: false };
  throw new Error("請先登入。大廳在 /lobby");
}

async function assertOwner(userId: string, characterId: string, admin: boolean) {
  if (DRESSING_OPEN || admin) return;
  if (!(await ownsCharacter(userId, characterId))) throw new Error("只有自己的角色能生成");
}

export async function readDressingJob(jobId: string) {
  await ensureTables();
  const sql = await getSql();
  const load = () =>
    sql.query<{
      id: string;
      character_id: string;
      status: string;
      progress: number;
      prompt: string;
      look_id: string;
      error: string;
      created_at: number;
    }>(`select id, character_id, status, progress, prompt, look_id, error, created_at from dressing_jobs where id = $1 limit 1`, [jobId]);
  const first = (await load())[0];
  if (first && (first.status === "queued" || first.status === "running")) await work(jobId);
  const row = (await load())[0];
  return row ? viewJob(row) : null;
}

export async function readDressingImage(characterId: string, lookId: string, part: "body" | "closeup") {
  await ensureTables();
  const sql = await getSql();
  const rows = await sql.query<{ body: string; closeup: string; mime: string }>(
    `select body, closeup, mime from dressing_looks where character_id = $1 and look_id = $2 limit 1`,
    [portraitFileKey(characterId), lookId],
  );
  const row = rows[0];
  const raw = part === "closeup" ? row?.closeup : row?.body;
  if (!raw) return null;
  return { bytes: Buffer.from(raw, "base64"), type: row?.mime || "image/png" };
}

async function referenceImage(characterId: string) {
  const body = await loadCutoutFromDb(characterId, "body");
  const zoom = body ? null : await loadCutoutFromDb(characterId, "zoom");
  const cutout = body || zoom;
  if (cutout) return { mime: cutout.type, b64: Buffer.from(cutout.bytes).toString("base64") };
  const archived = await loadCharacterLook(characterId, "original");
  if (archived) return { mime: archived.type, b64: Buffer.from(archived.bytes).toString("base64") };
  const original = await loadOriginalFromDb(characterId);
  if (original) return { mime: original.type, b64: Buffer.from(original.bytes).toString("base64") };
  const remote = `https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/cutouts/${encodeURIComponent(characterId)}/body.png`;
  const res = await fetch(remote, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength < 64) return null;
  const mime = res.headers.get("content-type")?.split(";")[0] || "image/png";
  return { mime, b64: Buffer.from(bytes).toString("base64") };
}

async function mark(id: string, patch: { status?: string; progress?: number; error?: string; lookId?: string; charged?: number }) {
  const sql = await getSql();
  await sql.query(
    `update dressing_jobs set
      status = coalesce($2, status),
      progress = coalesce($3, progress),
      error = coalesce($4, error),
      look_id = coalesce($5, look_id),
      charged = coalesce($6, charged)
     where id = $1`,
    [id, patch.status ?? null, patch.progress ?? null, patch.error ?? null, patch.lookId ?? null, patch.charged ?? null],
  );
}

async function saveLook(characterId: string, pick: DressPick, body: Buffer, closeup: Buffer) {
  const sql = await getSql();
  const key = portraitFileKey(characterId);
  const lookId = `d${Date.now().toString(36)}`;
  const at = Date.now();
  await sql.query(
    `insert into dressing_looks (character_id, look_id, name, parts, body, closeup, mime, created_at)
     values ($1,$2,$3,$4,$5,$6,'image/png',$7)`,
    [key, lookId, dressName(pick), JSON.stringify(pick), body.toString("base64"), closeup.toString("base64"), at],
  );
  const extra = await sql.query<{ look_id: string }>(
    `select look_id from dressing_looks where character_id = $1 order by created_at desc offset 5`,
    [key],
  );
  for (const row of extra) {
    await sql.query(`delete from dressing_looks where character_id = $1 and look_id = $2`, [key, row.look_id]);
  }
  return lookId;
}

const SPEC_FULL = { w: 752, h: 1822 };
const SPEC_CLOSE = { w: 768, h: 960 };

function rawRgba(input: Buffer) {
  return sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

function isMagenta(r: number, g: number, b: number) {
  return r > 80 && b > 80 && g + 40 < r && g + 40 < b && Math.abs(r - b) < 90;
}

function knockBackground(data: Buffer, w: number, h: number) {
  const n = w * h;
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    if (isMagenta(r, g, b)) {
      data[i + 3] = 0;
      continue;
    }
    if (r > g + 18 && b > g + 18 && Math.abs(r - b) < 70) {
      data[i] = Math.min(r, g + 18);
      data[i + 2] = Math.min(b, g + 18);
    }
  }
  const seen = new Uint8Array(n);
  const qx = new Int32Array(n);
  const qy = new Int32Array(n);
  const best = new Uint8Array(n);
  let bestCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (seen[start] || data[start * 4 + 3]! < 16) continue;
      let head = 0;
      let tail = 0;
      seen[start] = 1;
      qx[0] = x;
      qy[0] = y;
      tail = 1;
      while (head < tail) {
        const cx = qx[head]!;
        const cy = qy[head]!;
        head += 1;
        const next: Array<[number, number]> = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];
        for (const [nx, ny] of next) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const at = ny * w + nx;
          if (seen[at] || data[at * 4 + 3]! < 16) continue;
          seen[at] = 1;
          qx[tail] = nx;
          qy[tail] = ny;
          tail += 1;
        }
      }
      if (tail > bestCount) {
        bestCount = tail;
        best.fill(0);
        for (let k = 0; k < tail; k++) best[qy[k]! * w + qx[k]!] = 1;
      }
    }
  }
  if (bestCount < 50) return;
  for (let p = 0; p < n; p++) {
    if (data[p * 4 + 3]! >= 16 && !best[p]) data[p * 4 + 3] = 0;
  }
}

function opaqueBox(data: Buffer, w: number, h: number) {
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! < 16) continue;
      count += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (!count || maxX < minX || maxY < minY) return null;
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

async function fitSpec(generated: Buffer, reference: Buffer) {
  const sized = await sharp(generated)
    .rotate()
    .resize({ width: 800, height: 1200, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  const gen = await rawRgba(sized);
  knockBackground(gen.data, gen.info.width, gen.info.height);
  const genPng = await sharp(gen.data, {
    raw: { width: gen.info.width, height: gen.info.height, channels: 4 },
  })
    .png()
    .toBuffer();
  const genBox = opaqueBox(gen.data, gen.info.width, gen.info.height);
  if (!genBox) throw new Error("去背後沒有角色");
  const refView = await sharp(reference)
    .rotate()
    .resize({ width: SPEC_FULL.w, height: SPEC_FULL.h, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  const ref = await rawRgba(refView);
  const refBox = opaqueBox(ref.data, ref.info.width, ref.info.height);
  const refTall = Boolean(refBox) && ref.info.height >= 900 && ref.info.height > ref.info.width * 1.6;
  const canvasW = refTall ? ref.info.width : SPEC_FULL.w;
  const canvasH = refTall ? ref.info.height : SPEC_FULL.h;
  const slot = refTall && refBox
    ? refBox
    : { left: 0, top: Math.round(canvasH * 0.008), width: canvasW, height: Math.round(canvasH * 0.986) };
  const scale = slot.height / genBox.height;
  const dw = Math.max(1, Math.round(genBox.width * scale));
  const dh = slot.height;
  let left = slot.left + Math.round((slot.width - dw) / 2);
  const top = Math.max(0, Math.min(canvasH - dh, slot.top + slot.height - dh));
  let cropX = 0;
  let cropW = dw;
  if (left < 0) {
    cropX = -left;
    cropW -= cropX;
    left = 0;
  }
  if (left + cropW > canvasW) cropW = canvasW - left;
  cropW = Math.max(1, cropW);
  let sprite = await sharp(genPng).extract(genBox).resize(dw, dh, { fit: "fill" }).png().toBuffer();
  if (cropX > 0 || cropW < dw) {
    sprite = await sharp(sprite)
      .extract({ left: cropX, top: 0, width: cropW, height: dh })
      .png()
      .toBuffer();
  }
  const full = await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: sprite, left, top }])
    .png()
    .toBuffer();
  const faceH = Math.max(1, Math.round(genBox.height * 0.2));
  const faceW = Math.max(1, Math.min(genBox.width, Math.round(faceH * (SPEC_CLOSE.w / SPEC_CLOSE.h))));
  const faceLeft = genBox.left + Math.max(0, Math.round((genBox.width - faceW) / 2));
  const closeup = await sharp(genPng)
    .extract({ left: faceLeft, top: genBox.top, width: faceW, height: Math.min(faceH, genBox.height) })
    .resize(SPEC_CLOSE.w, SPEC_CLOSE.h, { fit: "cover", position: "top" })
    .png()
    .toBuffer();
  return { full, closeup };
}

async function borderIsScreen(input: Buffer) {
  const w = 40;
  const h = 60;
  const tiny = await sharp(input).rotate().resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer();
  let hit = 0;
  let total = 0;
  const sample = (x: number, y: number) => {
    const i = (y * w + x) * 3;
    total += 1;
    if (isMagenta(tiny[i] ?? 0, tiny[i + 1] ?? 0, tiny[i + 2] ?? 0)) hit += 1;
  };
  for (let x = 0; x < w; x++) {
    sample(x, 0);
    sample(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    sample(0, y);
    sample(w - 1, y);
  }
  return total > 0 && hit / total > 0.65;
}

async function imagineEdit(key: string, source: Buffer, prompt: string, flatten: boolean) {
  let pipeline = sharp(source).rotate().resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true });
  if (flatten) pipeline = pipeline.flatten({ background: "#ff00ff" });
  const packed = await pipeline.jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  const res = await fetch("https://api.x.ai/v1/images/edits", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "grok-imagine-image-2.0",
      prompt,
      image: { url: `data:image/jpeg;base64,${packed.toString("base64")}`, type: "image_url" },
      resolution: "1k",
      quality: "low",
      response_format: "b64_json",
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail.slice(0, 180) || "生成失敗");
  }
  const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const item = json.data?.[0];
  if (item?.b64_json) return Buffer.from(item.b64_json, "base64");
  if (item?.url) {
    const fetched = await fetch(item.url, { signal: AbortSignal.timeout(30_000) });
    if (!fetched.ok) throw new Error("生成結果讀不到");
    return Buffer.from(await fetched.arrayBuffer());
  }
  throw new Error("生成沒有回圖");
}

function cutoutIsClean(data: Buffer, w: number, h: number) {
  let opaque = 0;
  const n = w * h;
  for (let p = 0; p < n; p++) if (data[p * 4 + 3]! > 16) opaque += 1;
  const box = opaqueBox(data, w, h);
  if (!box) return false;
  const ratio = opaque / n;
  return ratio > 0.06 && ratio < 0.78 && box.height > h * 0.35;
}

async function previewCut(input: Buffer) {
  const sized = await sharp(input)
    .rotate()
    .resize({ width: 400, height: 600, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  const gen = await rawRgba(sized);
  knockBackground(gen.data, gen.info.width, gen.info.height);
  return { data: gen.data, w: gen.info.width, h: gen.info.height };
}

async function generateWhole(pick: DressPick, reference: { mime: string; b64: string }) {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) throw new Error("原型：生圖尚未接通。沒有生成圖片，亦沒有扣費。");
  const source = Buffer.from(reference.b64, "base64");
  const cutPrompt =
    "Keep this exact character, same face, clothes, pose and framing. Replace the entire background with one flat solid magenta #FF00FF. Remove buildings, streets, sky, ground, shadows and props. Do not change the person.";
  let body = await imagineEdit(key, source, dressPrompt(pick), true);
  for (let check = 0; check < 2; check++) {
    const preview = await previewCut(body);
    const clean = cutoutIsClean(preview.data, preview.w, preview.h) && (await borderIsScreen(body));
    if (clean) continue;
    body = await imagineEdit(key, body, cutPrompt, false);
  }
  return body;
}

async function claimJob(jobId: string) {
  const sql = await getSql();
  const now = Date.now();
  const rows = await sql.query<{ id: string }>(
    `update dressing_jobs
     set beat = $2, status = 'running'
     where id = $1 and status in ('queued','running') and beat < $3
     returning id`,
    [jobId, now + 30_000, now],
  );
  return Boolean(rows[0]);
}

export function runDressingJob(jobId: string) {
  void work(jobId);
}

async function work(jobId: string) {
  if (running.has(jobId)) return;
  await ensureTables();
  if (!(await claimJob(jobId))) return;
  running.add(jobId);
  const sql = await getSql();
  const pulse = setInterval(() => {
    void sql
      .query(`update dressing_jobs set beat = $2 where id = $1 and status = 'running'`, [jobId, Date.now() + 30_000])
      .catch(() => {});
  }, 8_000);
  const timer = setTimeout(() => {
    void mark(jobId, { status: "failed", progress: 100, error: "生成逾時，請再試一次。" }).catch(() => {});
  }, 240_000);
  try {
    const rows = await sql.query<{
      id: string;
      character_id: string;
      user_id: string;
      parts: string;
      charged: number;
      status: string;
    }>(`select id, character_id, user_id, parts, charged, status from dressing_jobs where id = $1 limit 1`, [jobId]);
    const row = rows[0];
    if (!row || row.status === "done" || row.status === "failed") return;
    await mark(jobId, { status: "running", progress: 8, error: "" });
    const pick = asPick(row.parts);
    const reference = await referenceImage(row.character_id);
    if (!reference) throw new Error("沒有角色原圖，不能生成。原本造型還在。");
    await mark(jobId, { progress: 40 });
    const body = await generateWhole(pick, reference);
    await mark(jobId, { progress: 70 });
    const fitted = await fitSpec(body, Buffer.from(reference.b64, "base64"));
    await mark(jobId, { progress: 96 });
    const lookId = await saveLook(row.character_id, pick, fitted.full, fitted.closeup);
    if (!DRESSING_OPEN && !row.charged && row.user_id && row.user_id !== "clerk") {
      await spendUserToken(row.user_id);
      await mark(jobId, { charged: 1 });
    }
    clearTimeout(timer);
    await mark(jobId, { status: "done", progress: 100, lookId, error: "" });
  } catch (error) {
    clearTimeout(timer);
    await mark(jobId, {
      status: "failed",
      progress: 100,
      error: error instanceof Error ? error.message : "生成失敗",
    });
  } finally {
    clearInterval(pulse);
    clearTimeout(timer);
    running.delete(jobId);
  }
}

export async function enqueueDressingJob(characterId: string, pick: DressPick, clerkPin?: string, signedInId?: string) {
  knownPick(pick);
  const { userId, admin } = await actor(clerkPin, signedInId);
  await assertOwner(userId, characterId, admin);
  await ensureTables();
  const sql = await getSql();
  if (!admin) {
    const tokens = await userTokenCount(userId);
    if (tokens < 1 && !prototypeMode()) throw new Error("沒有 Token。請 GM 在後台發放。");
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const used = await sql.query<{ count: number }>(
      `select count(*)::int as count from dressing_jobs where user_id = $1 and status = 'done' and created_at >= $2`,
      [userId, start.getTime()],
    );
    if ((used[0]?.count ?? 0) >= DRESS_DAILY_CAP) throw new Error(`今日已生成 ${DRESS_DAILY_CAP} 次，請明天再試。`);
  }
  const open = await sql.query<{ id: string; created_at: number }>(
    `select id, created_at from dressing_jobs where character_id = $1 and status in ('queued','running') limit 1`,
    [characterId],
  );
  if (open[0] && Date.now() - Number(open[0].created_at) < 300_000) {
    await work(open[0].id);
    return { jobId: open[0].id, existing: true };
  }
  if (open[0]) await mark(open[0].id, { status: "failed", progress: 100, error: "生成逾時，已取消。請再試一次。" });
  const jobId = `dj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await sql.query(
    `insert into dressing_jobs (id, character_id, user_id, parts, prompt, status, progress, created_at)
     values ($1,$2,$3,$4,$5,'queued',0,$6)`,
    [jobId, characterId, userId, JSON.stringify(pick), dressPrompt(pick), Date.now()],
  );
  await work(jobId);
  return { jobId, existing: false };
}

export async function retryDressingJob(jobId: string, signedInId = "") {
  await ensureTables();
  const sql = await getSql();
  const rows = await sql.query<{ id: string; status: string; user_id: string }>(
    `select id, status, user_id from dressing_jobs where id = $1 limit 1`,
    [jobId],
  );
  const row = rows[0];
  if (!row) throw new Error("找不到這次生成");
  if (row.status === "queued" || row.status === "running") return { jobId };
  if (!DRESSING_OPEN) {
    const { userId, admin } = await actor(undefined, signedInId);
    if (!admin && row.user_id !== userId) throw new Error("不能重試別人的生成");
  }
  await sql.query(`update dressing_jobs set status = 'queued', progress = 0, error = '', beat = 0 where id = $1`, [jobId]);
  await work(jobId);
  return { jobId };
}

export async function listDressingLooks(characterId: string) {
  await ensureTables();
  const sql = await getSql();
  const rows = await sql.query<{ look_id: string; name: string; parts: string; created_at: number }>(
    `select look_id, name, parts, created_at from dressing_looks where character_id = $1 order by created_at desc limit 5`,
    [portraitFileKey(characterId)],
  );
  const worn = await sql.query<{ look_id: string }>(
    `select look_id from dressing_worn where character_id = $1 limit 1`,
    [portraitFileKey(characterId)],
  );
  const wornId = worn[0]?.look_id ?? "";
  return rows.map((row) => {
    const urls = jobUrls(characterId, row.look_id);
    let parts: DressPick | null = null;
    try {
      parts = asPick(row.parts);
    } catch {
      parts = null;
    }
    return {
      id: row.look_id,
      name: row.name,
      parts,
      at: Number(row.created_at) || 0,
      thumb: urls.closeUpUrl,
      body: urls.fullBodyUrl,
      worn: row.look_id === wornId,
    };
  });
}

export async function wearDressingLook(characterId: string, lookId: string, clerkPin?: string, signedInId?: string) {
  const { userId, admin } = await actor(clerkPin, signedInId);
  await assertOwner(userId, characterId, admin);
  const image = await readDressingImage(characterId, lookId, "body");
  const close = await readDressingImage(characterId, lookId, "closeup");
  if (!image || !close) throw new Error("這格沒有造型");
  await saveCutoutToDb(characterId, "worn", new Uint8Array(image.bytes), image.type);
  await saveCutoutToDb(characterId, "wornzoom", new Uint8Array(close.bytes), close.type);
  const sql = await getSql();
  await sql.query(
    `insert into dressing_worn (character_id, look_id) values ($1,$2)
     on conflict (character_id) do update set look_id = excluded.look_id`,
    [portraitFileKey(characterId), lookId],
  );
  return { ok: true };
}

async function baseBytes(characterId: string) {
  const body = await loadCutoutFromDb(characterId, "body");
  const zoom = await loadCutoutFromDb(characterId, "zoom");
  if (body || zoom) {
    const full = body || zoom;
    const close = zoom || body;
    return {
      full: full!.bytes,
      close: close!.bytes,
      type: full!.type,
      at: full!.updatedAt,
      closeAt: close!.updatedAt,
      source: "cutout" as const,
      kind: (body ? "body" : "zoom") as "body" | "zoom",
      hasZoom: Boolean(zoom),
    };
  }
  const archived = await loadCharacterLook(characterId, "original");
  if (archived) return { full: archived.bytes, close: archived.bytes, type: archived.type, at: 0, closeAt: 0, source: "look" as const };
  const original = await loadOriginalFromDb(characterId);
  if (original) return { full: original.bytes, close: original.bytes, type: original.type, at: original.updatedAt, closeAt: original.updatedAt, source: "original" as const };
  if (portraitFileKey(characterId) === portraitFileKey("Amy-01")) {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const root = join(process.cwd(), "public", "assets");
    return {
      full: new Uint8Array(await readFile(join(root, "amy-base-full.webp"))),
      close: new Uint8Array(await readFile(join(root, "amy-base-close.webp"))),
      type: "image/webp",
      at: 0,
      closeAt: 0,
      source: "amy" as const,
    };
  }
  return null;
}

async function basePortrait(characterId: string) {
  const image = await baseBytes(characterId);
  if (!image) return null;
  const id = encodeURIComponent(characterId);
  const url =
    image.source === "cutout"
      ? `/api/character-cutout/${id}?kind=${image.kind}&v=${image.at}`
      : image.source === "original"
        ? `/api/character-original/${id}?v=${image.at}`
        : image.source === "look"
          ? `/api/character-look/${id}?look=original`
          : image.source === "amy"
            ? ""
            : `/api/character-cutout/${id}?kind=zoom&v=${image.at}`;
  const thumb =
    image.source === "cutout" && image.hasZoom
      ? `/api/character-cutout/${id}?kind=zoom&v=${image.closeAt}`
      : url;
  if (image.source === "amy") {
    return { id: "base", name: "原始頭像", locked: true, body: "/assets/amy-base-full.webp", thumb: "/assets/amy-base-close.webp" };
  }
  return { id: "base", name: "原始頭像", locked: true, body: url, thumb };
}

async function wearBasePortrait(characterId: string, clerkPin?: string, signedInId?: string) {
  const { userId, admin } = await actor(clerkPin, signedInId);
  await assertOwner(userId, characterId, admin);
  const image = await baseBytes(characterId);
  if (!image) throw new Error("這個角色沒有原始頭像");
  await saveCutoutToDb(characterId, "worn", image.full, image.type);
  await saveCutoutToDb(characterId, "wornzoom", image.close, image.type);
  await ensureTables();
  const sql = await getSql();
  await sql.query(
    `insert into dressing_worn (character_id, look_id) values ($1,$2)
     on conflict (character_id) do update set look_id = excluded.look_id`,
    [portraitFileKey(characterId), "base"],
  );
  return { ok: true, lookId: "base" };
}

const WARD_ASSETS: Record<string, { full: string; close: string }> = {
  academy: { full: "amy-base-full.webp", close: "amy-base-close.webp" },
  xmas: { full: "outfit-xmas.webp", close: "outfit-xmas-close.webp" },
  darkxmas: { full: "outfit-darkxmas.webp", close: "outfit-darkxmas-close.webp" },
};

/** 只有按確定才寫入穿戴中。生成新圖不會蓋掉已經決定的造型。 */
export async function wearWardrobe(
  characterId: string,
  choice: { lookId?: string; asset?: string },
  clerkPin?: string,
  signedInId?: string,
) {
  const lookId = String(choice.lookId || "");
  if (lookId === "base") return wearBasePortrait(characterId, clerkPin, signedInId);
  if (lookId && !lookId.startsWith("asset:")) return wearDressingLook(characterId, lookId, clerkPin, signedInId);
  if (portraitFileKey(characterId) !== portraitFileKey("Amy-01")) throw new Error("這套不是這個角色的造型");
  const asset = String(choice.asset || lookId.replace(/^asset:/, ""));
  const files = WARD_ASSETS[asset];
  if (!files) throw new Error("沒有這個造型");
  const { userId, admin } = await actor(clerkPin, signedInId);
  await assertOwner(userId, characterId, admin);
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const root = join(process.cwd(), "public", "assets");
  const body = await readFile(join(root, files.full));
  const close = await readFile(join(root, files.close));
  await saveCutoutToDb(characterId, "worn", new Uint8Array(body), "image/webp");
  await saveCutoutToDb(characterId, "wornzoom", new Uint8Array(close), "image/webp");
  await ensureTables();
  const sql = await getSql();
  const savedId = `asset:${asset}`;
  await sql.query(
    `insert into dressing_worn (character_id, look_id) values ($1,$2)
     on conflict (character_id) do update set look_id = excluded.look_id`,
    [portraitFileKey(characterId), savedId],
  );
  return { ok: true, lookId: savedId };
}

export async function wardrobeSnapshot(characterId: string) {
  const looks = await listDressingLooks(characterId);
  const sql = await getSql();
  const worn = await sql.query<{ look_id: string }>(
    `select look_id from dressing_worn where character_id = $1 limit 1`,
    [portraitFileKey(characterId)],
  );
  const base = await basePortrait(characterId);
  return { looks, wornId: worn[0]?.look_id ?? "", base };
}

export async function deleteDressingLook(characterId: string, lookId: string) {
  if (lookId === "base" || lookId === "original") throw new Error("原始頭像不能刪除");
  await ensureTables();
  const sql = await getSql();
  const key = portraitFileKey(characterId);
  await sql.query(`delete from dressing_looks where character_id = $1 and look_id = $2`, [key, lookId]);
  const worn = await sql.query<{ look_id: string }>(`select look_id from dressing_worn where character_id = $1 limit 1`, [key]);
  if (worn[0]?.look_id === lookId) {
    await sql.query(`delete from dressing_worn where character_id = $1`, [key]);
    const { deleteCutoutFromDb } = await import("./portrait-db.ts");
    await deleteCutoutFromDb(characterId, "worn");
    await deleteCutoutFromDb(characterId, "wornzoom");
  }
  return { ok: true };
}

export function dressingStatus() {
  return { prototype: prototypeMode(), dailyCap: DRESS_DAILY_CAP };
}

export type { DressPartId };
