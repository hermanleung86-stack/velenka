import { getSql } from "../db.ts";
import { canReadOriginal } from "./access.ts";
import { portraitFileKey, type CutoutKind } from "./portrait-url.ts";

function keyOf(id: string) {
  return portraitFileKey(id);
}

function bytesToB64(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64");
}

function b64ToBytes(raw: string) {
  return new Uint8Array(Buffer.from(raw, "base64"));
}

async function ensurePortraitTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists hub_portraits (
      tab_id text primary key,
      mime text not null default 'image/jpeg',
      data text not null,
      updated_at bigint not null default 0
    )`,
  );
}

async function ensureCutoutTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists character_cutouts (
      tab_id text not null,
      kind text not null,
      mime text not null default 'image/png',
      data text not null,
      updated_at bigint not null default 0,
      primary key (tab_id, kind)
    )`,
  );
}

async function ensureOriginalTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists character_originals (
      tab_id text primary key,
      mime text not null default 'image/jpeg',
      data text not null,
      updated_at bigint not null default 0
    )`,
  );
}

export async function loadPortraitFromDb(
  id: string,
): Promise<{ bytes: Uint8Array; type: string } | null> {
  try {
    await ensurePortraitTable();
    const sql = await getSql();
    const rows = await sql.query<{ mime: string; data: string }>(
      `select mime, data from hub_portraits where tab_id = $1 limit 1`,
      [keyOf(id)],
    );
    const row = rows[0];
    if (!row?.data) return null;
    const bytes = b64ToBytes(row.data);
    if (bytes.byteLength < 32) return null;
    return { bytes, type: row.mime || "image/jpeg" };
  } catch {
    return null;
  }
}

export async function savePortraitToDb(id: string, bytes: Uint8Array, type: string) {
  try {
    await ensurePortraitTable();
    const sql = await getSql();
    await sql.query(
      `insert into hub_portraits (tab_id, mime, data, updated_at)
       values ($1,$2,$3,$4)
       on conflict (tab_id) do update set
         mime = excluded.mime,
         data = excluded.data,
         updated_at = excluded.updated_at`,
      [keyOf(id), type.split(";")[0] || "image/jpeg", bytesToB64(bytes), Date.now()],
    );
  } catch {
    /* table not ready */
  }
}

export async function loadCutoutFromDb(id: string, kind: CutoutKind) {
  await ensureCutoutTable();
  const sql = await getSql();
  const rows = await sql.query<{ mime: string; data: string; updated_at: number | string }>(
    `select mime, data, updated_at from character_cutouts where tab_id = $1 and kind = $2 limit 1`,
    [keyOf(id), kind],
  );
  const row = rows[0];
  if (!row?.data) return null;
  const bytes = b64ToBytes(row.data);
  if (bytes.byteLength < 32) return null;
  return { bytes, type: row.mime || "image/png", updatedAt: Number(row.updated_at) || 0 };
}

export async function saveCutoutToDb(id: string, kind: CutoutKind, bytes: Uint8Array, type: string) {
  await ensureCutoutTable();
  const sql = await getSql();
  const at = Date.now();
  await sql.query(
    `insert into character_cutouts (tab_id, kind, mime, data, updated_at)
     values ($1,$2,$3,$4,$5)
     on conflict (tab_id, kind) do update set
       mime = excluded.mime,
       data = excluded.data,
       updated_at = excluded.updated_at`,
    [keyOf(id), kind, type.split(";")[0] || "image/png", bytesToB64(bytes), at],
  );
  return at;
}

export async function deleteCutoutFromDb(id: string, kind: CutoutKind) {
  await ensureCutoutTable();
  const sql = await getSql();
  await sql.query(`delete from character_cutouts where tab_id = $1 and kind = $2`, [keyOf(id), kind]);
}

export async function listCutoutMeta() {
  await ensureCutoutTable();
  const sql = await getSql();
  const rows = await sql.query<{ tab_id: string; kind: string; updated_at: number | string }>(
    `select tab_id, kind, updated_at from character_cutouts`,
  );
  return rows
    .filter((row) => row.kind === "body" || row.kind === "zoom" || row.kind === "worn" || row.kind === "wornzoom")
    .map((row) => ({
      tabId: row.tab_id,
      kind: row.kind as CutoutKind,
      updatedAt: Number(row.updated_at) || 0,
    }));
}

export async function serveCharacterCutout(id: string, kind: string): Promise<Response> {
  if (kind !== "body" && kind !== "zoom" && kind !== "motion" && kind !== "worn" && kind !== "wornzoom") {
    return new Response("not found", { status: 404 });
  }
  const image = await loadCutoutFromDb(id, kind);
  if (!image) return new Response("not found", { status: 404 });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      "content-type": image.type,
      "cache-control": "public, max-age=86400",
    },
  });
}

export async function loadOriginalFromDb(id: string) {
  await ensureOriginalTable();
  const sql = await getSql();
  const rows = await sql.query<{ mime: string; data: string; updated_at: number | string }>(
    `select mime, data, updated_at from character_originals where tab_id = $1 limit 1`,
    [keyOf(id)],
  );
  const row = rows[0];
  if (!row?.data) return null;
  const bytes = b64ToBytes(row.data);
  if (bytes.byteLength < 32) return null;
  return { bytes, type: row.mime || "image/jpeg", updatedAt: Number(row.updated_at) || 0 };
}

export async function originalImageResponse(userId: string | null | undefined, id: string) {
  if (!(await canReadOriginal(userId, id))) return new Response("not found", { status: 404 });
  const image = await loadOriginalFromDb(id);
  if (!image) return new Response("not found", { status: 404 });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      "content-type": image.type,
      "cache-control": "private, no-store",
    },
  });
}

export async function saveOriginalToDb(id: string, bytes: Uint8Array, type: string) {
  await ensureOriginalTable();
  const sql = await getSql();
  const at = Date.now();
  await sql.query(
    `insert into character_originals (tab_id, mime, data, updated_at)
     values ($1,$2,$3,$4)
     on conflict (tab_id) do nothing`,
    [keyOf(id), type.split(";")[0] || "image/jpeg", bytesToB64(bytes), at],
  );
  const saved = await loadOriginalFromDb(id);
  return saved?.updatedAt ?? at;
}

export async function listOriginalMeta() {
  await ensureOriginalTable();
  const sql = await getSql();
  const rows = await sql.query<{ tab_id: string; updated_at: number | string }>(
    `select tab_id, updated_at from character_originals`,
  );
  const map: Record<string, number> = {};
  for (const row of rows) map[row.tab_id] = Number(row.updated_at) || 0;
  return map;
}

async function ensureLookTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists character_looks (
      tab_id text not null,
      look_id text not null,
      mime text not null default 'image/png',
      data text not null,
      created_at bigint not null default 0,
      primary key (tab_id, look_id)
    )`,
  );
}

export async function listCharacterLooks(id: string) {
  await ensureLookTable();
  const sql = await getSql();
  const key = keyOf(id);
  const body = await loadCutoutFromDb(id, "body");
  const archived = await loadOriginalFromDb(id);
  const existing = await sql.query<{ data: string }>(
    `select data from character_looks where tab_id = $1 and look_id = 'original' limit 1`,
    [key],
  );
  const stored = existing[0]?.data ?? "";
  const archiveData = archived ? bytesToB64(archived.bytes) : "";
  const bare = body ? bytesToB64(body.bytes) : "";
  if (bare && (!stored || (archiveData && stored === archiveData))) {
    await sql.query(
      `insert into character_looks (tab_id, look_id, mime, data, created_at)
       values ($1,'original',$2,$3,$4)
       on conflict (tab_id, look_id) do update set mime = excluded.mime, data = excluded.data, created_at = excluded.created_at`,
      [key, body?.type || "image/png", bare, Date.now()],
    );
  }
  const rows = await sql.query<{ look_id: string; created_at: number | string }>(
    `select look_id, created_at from character_looks where tab_id = $1 order by created_at desc`,
    [key],
  );
  return rows.map((row) => ({
    id: row.look_id,
    at: Number(row.created_at) || 0,
    original: row.look_id === "original",
  }));
}

export async function loadCharacterLook(id: string, lookId: string) {
  await ensureLookTable();
  const sql = await getSql();
  const rows = await sql.query<{ mime: string; data: string }>(
    `select mime, data from character_looks where tab_id = $1 and look_id = $2 limit 1`,
    [keyOf(id), lookId],
  );
  const row = rows[0];
  if (!row?.data) return null;
  const bytes = b64ToBytes(row.data);
  if (bytes.byteLength < 32) return null;
  return { bytes, type: row.mime || "image/png" };
}

export async function saveCharacterLook(id: string, bytes: Uint8Array, type: string, original: boolean) {
  await ensureLookTable();
  const sql = await getSql();
  const key = keyOf(id);
  const mime = type.split(";")[0] || "image/png";
  if (original) {
    const at = Date.now();
    await sql.query(
      `insert into character_looks (tab_id, look_id, mime, data, created_at)
       values ($1,'original',$2,$3,$4)
       on conflict (tab_id, look_id) do nothing`,
      [key, mime, bytesToB64(bytes), at],
    );
    return { id: "original", at };
  }
  const lookId = `l${Date.now().toString(36)}`;
  const at = Date.now();
  await sql.query(
    `insert into character_looks (tab_id, look_id, mime, data, created_at) values ($1,$2,$3,$4,$5)`,
    [key, lookId, mime, bytesToB64(bytes), at],
  );
  const extra = await sql.query<{ look_id: string }>(
    `select look_id from character_looks
     where tab_id = $1 and look_id <> 'original'
     order by created_at desc offset 9`,
    [key],
  );
  for (const row of extra) {
    await sql.query(`delete from character_looks where tab_id = $1 and look_id = $2`, [key, row.look_id]);
  }
  return { id: lookId, at };
}

export async function deleteCharacterLook(id: string, lookId: string) {
  if (!lookId || lookId === "original") return;
  await ensureLookTable();
  const sql = await getSql();
  await sql.query(`delete from character_looks where tab_id = $1 and look_id = $2 and look_id <> 'original'`, [
    keyOf(id),
    lookId,
  ]);
}
