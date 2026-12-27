import sharp from "sharp";
import { z } from "zod";
import { getSql } from "../db.ts";
import { ADMIN_PIN } from "../admin-gate.ts";
import { ownsCharacter, spendUserToken, userTokenCount } from "./account.ts";
import { loadCharacterLook, loadCutoutFromDb, saveCutoutToDb } from "./portrait-db.ts";
import { portraitFileKey } from "./portrait-url.ts";
import {
  DRESS_DAILY_CAP,
  DRESS_OPTIONS,
  DRESS_PARTS,
  dressName,
  dressPrompt,
  type DressPartId,
  type DressPick,
} from "./dressing-catalog.ts";

const running = new Set<string>();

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
    if (!DRESS_OPTIONS[part.id].includes(pick[part.id])) throw new Error(`${part.label}不在名單裡`);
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
  if (clerkPin === ADMIN_PIN) return { userId: "clerk", admin: true };
  if (userId) return { userId, admin: false };
  throw new Error("請先登入。大廳在 /lobby");
}

async function assertOwner(userId: string, characterId: string, admin: boolean) {
  if (admin) return;
  if (!(await ownsCharacter(userId, characterId))) throw new Error("只有自己的角色能生成");
}

export async function readDressingJob(jobId: string) {
  await ensureTables();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string;
    character_id: string;
    status: string;
    progress: number;
    prompt: string;
    look_id: string;
    error: string;
    created_at: number;
  }>(`select id, character_id, status, progress, prompt, look_id, error, created_at from dressing_jobs where id = $1 limit 1`, [jobId]);
  const row = rows[0];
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
  const local =
    (await loadCutoutFromDb(characterId, "body")) ||
    (await loadCutoutFromDb(characterId, "worn")) ||
    (await loadCharacterLook(characterId, "original"));
  if (local) return { mime: local.type, b64: Buffer.from(local.bytes).toString("base64") };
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
  await saveCutoutToDb(characterId, "worn", new Uint8Array(body), "image/png");
  await saveCutoutToDb(characterId, "wornzoom", new Uint8Array(closeup), "image/png");
  await sql.query(
    `insert into dressing_worn (character_id, look_id) values ($1,$2)
     on conflict (character_id) do update set look_id = excluded.look_id`,
    [key, lookId],
  );
  return lookId;
}

async function generateWhole(pick: DressPick, reference: { mime: string; b64: string }) {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) throw new Error("原型：生圖尚未接通。沒有生成圖片，亦沒有扣費。");
  const image = `data:${reference.mime};base64,${reference.b64}`;
  const res = await fetch("https://api.x.ai/v1/images/edits", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "grok-imagine-image-2.0",
      prompt: dressPrompt(pick),
      image: { url: image, type: "image_url" },
      resolution: "1k",
      quality: "medium",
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

export function runDressingJob(jobId: string) {
  if (running.has(jobId)) return;
  running.add(jobId);
  void work(jobId).finally(() => running.delete(jobId));
}

async function work(jobId: string) {
  await ensureTables();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string;
    character_id: string;
    user_id: string;
    parts: string;
    charged: number;
  }>(`select id, character_id, user_id, parts, charged from dressing_jobs where id = $1 limit 1`, [jobId]);
  const row = rows[0];
  if (!row) return;
  try {
    await mark(jobId, { status: "running", progress: 15, error: "" });
    const pick = asPick(row.parts);
    const reference = await referenceImage(row.character_id);
    if (!reference) throw new Error("沒有角色原圖，不能生成。原本造型還在。");
    await mark(jobId, { progress: 45 });
    const body = await generateWhole(pick, reference);
    await mark(jobId, { progress: 75 });
    const meta = await sharp(body).metadata();
    const width = meta.width || 1;
    const height = Math.max(1, Math.round((meta.height || 1) * 0.42));
    const closeup = await sharp(body).extract({ left: 0, top: 0, width, height }).png().toBuffer();
    const png = await sharp(body).png().toBuffer();
    const lookId = await saveLook(row.character_id, pick, png, closeup);
    if (!row.charged && row.user_id && row.user_id !== "clerk") {
      await spendUserToken(row.user_id);
      await mark(jobId, { charged: 1 });
    }
    await mark(jobId, { status: "done", progress: 100, lookId, error: "" });
  } catch (error) {
    await mark(jobId, {
      status: "failed",
      progress: 100,
      error: error instanceof Error ? error.message : "生成失敗",
    });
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
  const open = await sql.query<{ id: string }>(
    `select id from dressing_jobs where character_id = $1 and status in ('queued','running') limit 1`,
    [characterId],
  );
  if (open[0]) return { jobId: open[0].id, existing: true };
  const jobId = `dj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await sql.query(
    `insert into dressing_jobs (id, character_id, user_id, parts, prompt, status, progress, created_at)
     values ($1,$2,$3,$4,$5,'queued',0,$6)`,
    [jobId, characterId, userId, JSON.stringify(pick), dressPrompt(pick), Date.now()],
  );
  runDressingJob(jobId);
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
  const { userId, admin } = await actor(undefined, signedInId);
  if (!admin && row.user_id !== userId) throw new Error("不能重試別人的生成");
  await sql.query(`update dressing_jobs set status = 'queued', progress = 0, error = '' where id = $1`, [jobId]);
  runDressingJob(jobId);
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

export function dressingStatus() {
  return { prototype: prototypeMode(), dailyCap: DRESS_DAILY_CAP };
}

export type { DressPartId };
