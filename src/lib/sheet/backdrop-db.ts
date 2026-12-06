import { getSql } from "../db.ts";

export type PartyBackdropRow = {
  slot: number;
  url: string | null;
  updatedAt: number;
};

async function ensureBackdropTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists party_backdrops (
      slot integer primary key,
      mime text not null default 'image/jpeg',
      data text not null,
      updated_at bigint not null default 0
    )`,
  );
}

function asSlot(raw: unknown) {
  const n = Math.round(Number(raw) || 0);
  if (n === 9 || (n >= 1 && n <= 8)) return n;
  return null;
}

export function partyBackdropPath(slot: number, version?: number) {
  const path = `/api/party-backdrop/${slot}`;
  return version ? `${path}?v=${version}` : path;
}

export async function listPartyBackdrops(): Promise<PartyBackdropRow[]> {
  try {
    await ensureBackdropTable();
    const sql = await getSql();
    const rows = await sql.query<{ slot: number | string; updated_at: number | string }>(
      `select slot, updated_at from party_backdrops order by slot`,
    );
    const map = new Map<number, number>();
    for (const row of rows) {
      const slot = asSlot(row.slot);
      if (!slot || slot > 8) continue;
      map.set(slot, Number(row.updated_at) || 0);
    }
    return Array.from({ length: 8 }, (_, i) => {
      const slot = i + 1;
      const at = map.get(slot) ?? 0;
      return {
        slot,
        url: at ? partyBackdropPath(slot, at) : null,
        updatedAt: at,
      };
    });
  } catch {
    return Array.from({ length: 8 }, (_, i) => ({
      slot: i + 1,
      url: null,
      updatedAt: 0,
    }));
  }
}

export async function savePartyBackdrop(slotRaw: number, bytes: Uint8Array, mime: string) {
  const slot = asSlot(slotRaw);
  if (!slot) throw new Error("格子要 1 到 8");
  await ensureBackdropTable();
  const sql = await getSql();
  const at = Date.now();
  const b64 = Buffer.from(bytes).toString("base64");
  await sql.query(
    `insert into party_backdrops (slot, mime, data, updated_at)
     values ($1,$2,$3,$4)
     on conflict (slot) do update set
       mime = excluded.mime,
       data = excluded.data,
       updated_at = excluded.updated_at`,
    [slot, mime.split(";")[0] || "image/jpeg", b64, at],
  );
  return { slot, url: partyBackdropPath(slot, at), updatedAt: at };
}

export async function deletePartyBackdrop(slotRaw: number) {
  const slot = asSlot(slotRaw);
  if (!slot) throw new Error("格子要 1 到 8");
  await ensureBackdropTable();
  const sql = await getSql();
  await sql.query(`delete from party_backdrops where slot = $1`, [slot]);
  return { slot };
}

export async function readGachaBackdrop() {
  try {
    await ensureBackdropTable();
    const sql = await getSql();
    const rows = await sql.query<{ updated_at: number | string }>(
      `select updated_at from party_backdrops where slot = 9 limit 1`,
    );
    const at = Number(rows[0]?.updated_at) || 0;
    return { url: at ? partyBackdropPath(9, at) : null };
  } catch {
    return { url: null };
  }
}

export async function servePartyBackdrop(id: string): Promise<Response> {
  const slot = asSlot(id);
  if (!slot) return new Response("Not found", { status: 404 });
  try {
    await ensureBackdropTable();
    const sql = await getSql();
    const rows = await sql.query<{ mime: string; data: string }>(
      `select mime, data from party_backdrops where slot = $1 limit 1`,
      [slot],
    );
    const row = rows[0];
    if (!row?.data) return new Response("Not found", { status: 404 });
    const bytes = Buffer.from(row.data, "base64");
    if (bytes.byteLength < 32) return new Response("Not found", { status: 404 });
    return new Response(bytes, {
      headers: {
        "content-type": row.mime || "image/jpeg",
        "cache-control": "public, max-age=60, must-revalidate",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
