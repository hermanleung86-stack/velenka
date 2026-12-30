import { getSql } from "../db.ts";

export type ScareMood = "ghost" | "shake" | "warm" | "grim" | "blood";

export type ScareCue = {
  token: number;
  at: number;
  line: string;
  hasImage: boolean;
  gif: boolean;
  secs: number;
  targets: string[];
  mood: ScareMood;
};

function clampSecs(value: unknown) {
  const n = Math.round(Number(value) || 0);
  if (!Number.isFinite(n) || n < 1) return 3;
  return Math.min(15, n);
}

function parseTargets(raw: unknown): string[] {
  const text = typeof raw === "string" ? raw : "";
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[,，\s]+/)) {
    const id = part.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= 24) break;
  }
  return out;
}

function packTargets(ids: string[] | undefined) {
  return parseTargets((ids ?? []).join(",")).join(",");
}

function asMood(raw: unknown): ScareMood {
  const v = String(raw ?? "").trim();
  if (v === "shake" || v === "warm" || v === "grim" || v === "ghost" || v === "blood") return v;
  return "ghost";
}

async function ensureScareTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists jump_scare (
      id text primary key,
      token bigint not null default 0,
      fired_at bigint not null default 0,
      line text not null default '',
      image text not null default '',
      secs integer not null default 3,
      targets text not null default ''
    )`,
  );
  await sql.query(
    `alter table jump_scare add column if not exists line text not null default ''`,
  );
  await sql.query(
    `alter table jump_scare add column if not exists image text not null default ''`,
  );
  await sql.query(
    `alter table jump_scare add column if not exists secs integer not null default 3`,
  );
  await sql.query(
    `alter table jump_scare add column if not exists targets text not null default ''`,
  );
  await sql.query(
    `alter table jump_scare add column if not exists mood text not null default 'ghost'`,
  );
}

export async function peekScare(): Promise<ScareCue> {
  try {
    await ensureScareTable();
    const sql = await getSql();
    const rows = await sql.query<{
      token: number | string;
      fired_at: number | string;
      line: string | null;
      image: string | null;
      secs: number | string | null;
      targets: string | null;
      mood: string | null;
    }>(
      `select token, fired_at, line, image, secs, targets, mood from jump_scare where id = 'live' limit 1`,
    );
    const row = rows[0];
    if (!row) {
      return { token: 0, at: 0, line: "", hasImage: false, gif: false, secs: 3, targets: [], mood: "ghost" };
    }
    const image = (row.image ?? "").trim();
    return {
      token: Number(row.token) || 0,
      at: Number(row.fired_at) || 0,
      line: (row.line ?? "").trim(),
      hasImage: Boolean(image),
      gif: image.includes("image/gif"),
      secs: clampSecs(row.secs),
      targets: parseTargets(row.targets),
      mood: asMood(row.mood),
    };
  } catch {
    return { token: 0, at: 0, line: "", hasImage: false, gif: false, secs: 3, targets: [], mood: "ghost" };
  }
}

export async function fireScare(input: {
  image?: string;
  line?: string;
  secs?: number;
  targets?: string[];
  mood?: ScareMood;
}): Promise<ScareCue> {
  await ensureScareTable();
  const sql = await getSql();
  const at = Date.now();
  const line = (input.line ?? "").trim().slice(0, 80);
  const raw = (input.image ?? "").trim();
  const image = raw.startsWith("data:image/") ? raw : "";
  const secs = clampSecs(input.secs);
  const targets = packTargets(input.targets);
  const mood = asMood(input.mood);
  await sql.query(
    `insert into jump_scare (id, token, fired_at, line, image, secs, targets, mood)
     values ('live', 1, $1, $2, $3, $4, $5, $6)
     on conflict (id) do update set
       token = jump_scare.token + 1,
       fired_at = excluded.fired_at,
       line = excluded.line,
       image = excluded.image,
       secs = excluded.secs,
       targets = excluded.targets,
       mood = excluded.mood`,
    [at, line, image, secs, targets, mood],
  );
  return peekScare();
}

export async function loadScareImage(): Promise<{ bytes: Buffer; type: string } | null> {
  try {
    await ensureScareTable();
    const sql = await getSql();
    const rows = await sql.query<{ image: string | null }>(
      `select image from jump_scare where id = 'live' limit 1`,
    );
    const raw = (rows[0]?.image ?? "").trim();
    const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return null;
    return { type: match[1], bytes: Buffer.from(match[2], "base64") };
  } catch {
    return null;
  }
}


// GM 驚嚇開關：壓力爆發時以 GM 設定動態圖取代正常爆發畫面。
export type BreakScareConfig = {
  enabled: boolean;
  hasImage: boolean;
  gif: boolean;
  secs: number;
  version: number;
};

async function ensureBreakScareTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists gm_break_scare (
      id text primary key,
      enabled integer not null default 0,
      image text not null default '',
      secs integer not null default 3,
      updated_at bigint not null default 0
    )`,
  );
}

export async function getBreakScare(): Promise<BreakScareConfig> {
  try {
    await ensureBreakScareTable();
    const sql = await getSql();
    const rows = await sql.query<{
      enabled: number | string | null;
      image: string | null;
      secs: number | string | null;
      updated_at: number | string | null;
    }>(`select enabled, image, secs, updated_at from gm_break_scare where id = 'live' limit 1`);
    const row = rows[0];
    if (!row) return { enabled: false, hasImage: false, gif: false, secs: 3, version: 0 };
    const image = (row.image ?? "").trim();
    return {
      enabled: Number(row.enabled) === 1,
      hasImage: Boolean(image),
      gif: image.includes("image/gif") || image.includes("image/webp"),
      secs: clampSecs(row.secs),
      version: Number(row.updated_at) || 0,
    };
  } catch {
    return { enabled: false, hasImage: false, gif: false, secs: 3, version: 0 };
  }
}

export async function setBreakScare(input: {
  enabled?: boolean;
  image?: string;
  secs?: number;
}): Promise<BreakScareConfig> {
  await ensureBreakScareTable();
  const sql = await getSql();
  const current = await getBreakScare();
  const enabled = input.enabled ?? current.enabled;
  const secs = input.secs == null ? current.secs : clampSecs(input.secs);
  const raw = (input.image ?? "").trim();
  // image === "" 明確清除（唔預設任何圖）；undefined 先保留舊圖。
  const image = input.image === "" ? "" : /^data:image\/(gif|webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(raw) ? raw : null;
  const at = Date.now();
  await sql.query(
    `insert into gm_break_scare (id, enabled, image, secs, updated_at)
     values ('live', $1, coalesce($2, ''), $3, $4)
     on conflict (id) do update set
       enabled = excluded.enabled,
       image = coalesce($2, gm_break_scare.image),
       secs = excluded.secs,
       updated_at = excluded.updated_at`,
    [enabled ? 1 : 0, image, secs, at],
  );
  return getBreakScare();
}

export async function loadBreakScareImage(): Promise<{ bytes: Buffer; type: string } | null> {
  try {
    await ensureBreakScareTable();
    const sql = await getSql();
    const rows = await sql.query<{ image: string | null }>(
      `select image from gm_break_scare where id = 'live' limit 1`,
    );
    const raw = (rows[0]?.image ?? "").trim();
    const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return null;
    return { type: match[1], bytes: Buffer.from(match[2], "base64") };
  } catch {
    return null;
  }
}
