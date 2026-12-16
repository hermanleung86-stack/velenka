import { getSql } from "../db.ts";

export type IntelEnemy = {
  id: string;
  name: string;
  hit: string;
  dodge: string;
  hp: string;
  traits: string;
  imageUrl: string | null;
  shared: boolean;
  updatedAt: number;
};

export type IntelBrief = {
  id: string;
  detail: string;
  imageUrl: string | null;
  shared: boolean;
  updatedAt: number;
};

function nextCode(prefix: string, existing: string[]) {
  let max = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`, "i");
  for (const id of existing) {
    const m = id.trim().match(re);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(2, "0")}`;
}

function parseDataUrl(raw: string | undefined) {
  const src = (raw ?? "").trim();
  if (!src) return { mime: "", data: "" };
  const match = src.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) return { mime: match[1], data: match[2] };
  if (/^[A-Za-z0-9+/=]+$/.test(src) && src.length > 40) {
    return { mime: "image/jpeg", data: src };
  }
  return { mime: "", data: "" };
}

async function ensureIntelTables() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists intel_enemies (
      id text primary key,
      name text not null default '',
      hit text not null default '',
      dodge text not null default '',
      hp text not null default '',
      traits text not null default '',
      mime text not null default '',
      image text not null default '',
      shared integer not null default 0,
      updated_at bigint not null default 0
    )`,
  );
  await sql.query(
    `create table if not exists intel_briefs (
      id text primary key,
      detail text not null default '',
      mime text not null default '',
      image text not null default '',
      shared integer not null default 0,
      updated_at bigint not null default 0
    )`,
  );
}

function enemyUrl(id: string, hasImg: boolean, at: number) {
  return hasImg ? `/api/intel-image/enemy/${encodeURIComponent(id)}?t=${at}` : null;
}

function briefUrl(id: string, hasImg: boolean, at: number) {
  return hasImg ? `/api/intel-image/brief/${encodeURIComponent(id)}?t=${at}` : null;
}

export async function listIntelEnemies(sharedOnly = false): Promise<IntelEnemy[]> {
  await ensureIntelTables();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string;
    name: string;
    hit: string;
    dodge: string;
    hp: string;
    traits: string;
    has_img: number | boolean | string;
    shared: number | boolean;
    updated_at: number;
  }>(
    `select id, name, hit, dodge, hp, traits,
            case when length(image) > 20 then 1 else 0 end as has_img,
            shared, updated_at
       from intel_enemies
       ${sharedOnly ? "where shared = 1" : ""}
       order by id`,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name || "",
    hit: row.hit || "",
    dodge: row.dodge || "",
    hp: row.hp || "",
    traits: row.traits || "",
    imageUrl: enemyUrl(row.id, Boolean(Number(row.has_img)), Number(row.updated_at) || 0),
    shared: Boolean(Number(row.shared)),
    updatedAt: Number(row.updated_at) || 0,
  }));
}

export async function listIntelBriefs(sharedOnly = false): Promise<IntelBrief[]> {
  await ensureIntelTables();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string;
    detail: string;
    has_img: number | boolean | string;
    shared: number | boolean;
    updated_at: number;
  }>(
    `select id, detail,
            case when length(image) > 20 then 1 else 0 end as has_img,
            shared, updated_at
       from intel_briefs
       ${sharedOnly ? "where shared = 1" : ""}
       order by id`,
  );
  return rows.map((row) => ({
    id: row.id,
    detail: row.detail || "",
    imageUrl: briefUrl(row.id, Boolean(Number(row.has_img)), Number(row.updated_at) || 0),
    shared: Boolean(Number(row.shared)),
    updatedAt: Number(row.updated_at) || 0,
  }));
}

export async function upsertIntelEnemy(input: {
  id?: string;
  name: string;
  hit: string;
  dodge: string;
  hp: string;
  traits: string;
  image?: string;
  shared?: boolean;
}) {
  await ensureIntelTables();
  const sql = await getSql();
  const existing = await listIntelEnemies(false);
  const id = input.id?.trim() || nextCode("E", existing.map((row) => row.id));
  const parsed = parseDataUrl(input.image);
  const now = Date.now();
  const prev = await sql.query<{ image: string; mime: string }>(
    `select image, mime from intel_enemies where id = $1 limit 1`,
    [id],
  );
  const mime = parsed.data ? parsed.mime || "image/jpeg" : prev[0]?.mime || "";
  const image = parsed.data || prev[0]?.image || "";
  const shared = input.shared === undefined
    ? Number(existing.find((row) => row.id === id)?.shared ?? 0)
    : input.shared
      ? 1
      : 0;
  await sql.query(
    `insert into intel_enemies
       (id, name, hit, dodge, hp, traits, mime, image, shared, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (id) do update set
       name = excluded.name,
       hit = excluded.hit,
       dodge = excluded.dodge,
       hp = excluded.hp,
       traits = excluded.traits,
       mime = excluded.mime,
       image = excluded.image,
       shared = excluded.shared,
       updated_at = excluded.updated_at`,
    [
      id,
      input.name.trim(),
      input.hit.trim(),
      input.dodge.trim(),
      input.hp.trim(),
      input.traits.trim(),
      mime,
      image,
      shared,
      now,
    ],
  );
  return listIntelEnemies(false);
}

export async function upsertIntelBrief(input: {
  id?: string;
  detail: string;
  image?: string;
  shared?: boolean;
}) {
  await ensureIntelTables();
  const sql = await getSql();
  const existing = await listIntelBriefs(false);
  const id = input.id?.trim() || nextCode("B", existing.map((row) => row.id));
  const parsed = parseDataUrl(input.image);
  const now = Date.now();
  const prev = await sql.query<{ image: string; mime: string }>(
    `select image, mime from intel_briefs where id = $1 limit 1`,
    [id],
  );
  const mime = parsed.data ? parsed.mime || "image/jpeg" : prev[0]?.mime || "";
  const image = parsed.data || prev[0]?.image || "";
  const shared = input.shared === undefined
    ? Number(existing.find((row) => row.id === id)?.shared ?? 0)
    : input.shared
      ? 1
      : 0;
  await sql.query(
    `insert into intel_briefs (id, detail, mime, image, shared, updated_at)
     values ($1,$2,$3,$4,$5,$6)
     on conflict (id) do update set
       detail = excluded.detail,
       mime = excluded.mime,
       image = excluded.image,
       shared = excluded.shared,
       updated_at = excluded.updated_at`,
    [id, input.detail.trim(), mime, image, shared, now],
  );
  return listIntelBriefs(false);
}

export async function setIntelShared(
  kind: "enemy" | "brief",
  id: string,
  shared: boolean,
) {
  await ensureIntelTables();
  const sql = await getSql();
  const table = kind === "enemy" ? "intel_enemies" : "intel_briefs";
  await sql.query(
    `update ${table} set shared = $1, updated_at = $2 where id = $3`,
    [shared ? 1 : 0, Date.now(), id],
  );
  return kind === "enemy" ? listIntelEnemies(false) : listIntelBriefs(false);
}

export async function deleteIntel(kind: "enemy" | "brief", id: string) {
  await ensureIntelTables();
  const sql = await getSql();
  const table = kind === "enemy" ? "intel_enemies" : "intel_briefs";
  await sql.query(`delete from ${table} where id = $1`, [id]);
  return kind === "enemy" ? listIntelEnemies(false) : listIntelBriefs(false);
}

export async function loadIntelImage(
  kind: "enemy" | "brief",
  id: string,
): Promise<{ bytes: Uint8Array; type: string } | null> {
  await ensureIntelTables();
  const sql = await getSql();
  const table = kind === "enemy" ? "intel_enemies" : "intel_briefs";
  const rows = await sql.query<{ mime: string; image: string }>(
    `select mime, image from ${table} where id = $1 limit 1`,
    [id],
  );
  const row = rows[0];
  if (!row?.image) return null;
  try {
    const bytes = new Uint8Array(Buffer.from(row.image, "base64"));
    if (bytes.byteLength < 32) return null;
    return { bytes, type: row.mime || "image/jpeg" };
  } catch {
    return null;
  }
}
