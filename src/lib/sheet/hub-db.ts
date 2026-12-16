import { getSql } from "../db.ts";
import type { HubEntry, HubState } from "./hub.ts";

function asText(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value ?? {});
}

function parseEntry(raw: unknown): HubEntry | null {
  try {
    const row = JSON.parse(asText(raw)) as HubEntry;
    if (!row?.character || typeof row.character.tabId !== "string") return null;
    return {
      character: row.character,
      updatedAt: Number(row.updatedAt) || 0,
      source: row.source === "play" ? "play" : "sheet",
      sheetAt: Number(row.sheetAt) || 0,
    };
  } catch {
    return null;
  }
}

export async function loadHubFromDb(): Promise<HubState | null> {
  try {
    const sql = await getSql();
    const meta = await sql.query<{
      sheet_open: boolean;
      pulled_at: number;
      play_at: number;
      wipe_at: number;
    }>(
      `select sheet_open, pulled_at, play_at, wipe_at from hub_meta where id = 'hub' limit 1`,
    );
    const rows = await sql.query<{
      tab_id: string;
      entry_json: string;
      updated_at: number;
      sheet_at: number;
      source: string;
    }>(
      `select tab_id, entry_json, updated_at, sheet_at, source from hub_cards`,
    );
    const entries: Record<string, HubEntry> = {};
    for (const row of rows) {
      const parsed = parseEntry(row.entry_json);
      if (!parsed) continue;
      const key = (parsed.character.tabId || row.tab_id).trim().toLowerCase();
      entries[key] = {
        ...parsed,
        updatedAt: Number(row.updated_at) || parsed.updatedAt,
        sheetAt: Number(row.sheet_at) || parsed.sheetAt,
        source: row.source === "play" ? "play" : parsed.source,
      };
    }
    const head = meta[0];
    return {
      sheetOpen: Boolean(head?.sheet_open),
      pulledAt: Number(head?.pulled_at) || 0,
      playAt: Number(head?.play_at) || 0,
      wipeAt: Number(head?.wipe_at) || 0,
      entries,
    };
  } catch {
    return null;
  }
}

export async function upsertHubCard(key: string, row: HubEntry) {
  try {
    const sql = await getSql();
    const tabId = key.trim().toLowerCase();
    await sql.query(
      `insert into hub_cards (tab_id, entry_json, updated_at, sheet_at, source)
       values ($1,$2,$3,$4,$5)
       on conflict (tab_id) do update set
         entry_json = excluded.entry_json,
         updated_at = excluded.updated_at,
         sheet_at = excluded.sheet_at,
         source = excluded.source
       where hub_cards.updated_at <= excluded.updated_at
         and coalesce((excluded.entry_json::jsonb #>> '{character,packRevision}')::bigint, 0)
           >= coalesce((hub_cards.entry_json::jsonb #>> '{character,packRevision}')::bigint, 0)
         and ((hub_cards.entry_json::jsonb #>> '{character,coreRebuild}') is distinct from '1'
           or (excluded.entry_json::jsonb #>> '{character,coreRebuild}') = '1')`,
      [
        tabId,
        JSON.stringify(row),
        Number(row.updatedAt) || 0,
        Number(row.sheetAt) || 0,
        row.source === "play" ? "play" : "sheet",
      ],
    );
  } catch {
    /* table not ready */
  }
}

export async function saveHubMeta(hub: HubState) {
  try {
    const sql = await getSql();
    await sql.query(
      `insert into hub_meta (id, sheet_open, pulled_at, play_at, wipe_at)
       values ('hub',$1,$2,$3,$4)
       on conflict (id) do update set
         sheet_open = excluded.sheet_open,
         pulled_at = excluded.pulled_at,
         play_at = excluded.play_at,
         wipe_at = excluded.wipe_at`,
      [
        Boolean(hub.sheetOpen),
        Number(hub.pulledAt) || 0,
        Number(hub.playAt) || 0,
        Number(hub.wipeAt) || 0,
      ],
    );
  } catch {
    /* table not ready */
  }
}

export async function persistHubToDb(hub: HubState, opts?: { prune?: boolean }) {
  const ids = Object.keys(hub.entries);
  if (ids.length === 0) return;
  try {
    for (const [key, row] of Object.entries(hub.entries)) {
      await upsertHubCard(key, row);
    }
    if (opts?.prune) {
      const sql = await getSql();
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(",");
      await sql.query(
        `delete from hub_cards where lower(tab_id) not in (${placeholders})`,
        ids.map((id) => id.trim().toLowerCase()),
      );
    }
    await saveHubMeta(hub);
  } catch {
    /* table not ready */
  }
}

export async function deleteHubCard(id: string) {
  try {
    const sql = await getSql();
    await sql.query(`delete from hub_cards where lower(tab_id) = $1`, [
      id.trim().toLowerCase(),
    ]);
  } catch {
    /* table not ready */
  }
}

async function ensureDeletedTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists hub_deleted (tab_id text primary key, at bigint not null)`,
  );
}

export async function tombstoneHubCard(id: string) {
  const key = id.trim().toLowerCase();
  const sql = await getSql();
  await ensureDeletedTable();
  await sql.query(
    `insert into hub_deleted (tab_id, at) values ($1, $2)
     on conflict (tab_id) do update set at = excluded.at`,
    [key, Date.now()],
  );
  await sql.query(`delete from hub_cards where lower(tab_id) = $1`, [key]);
}

export async function listDeletedHubCards() {
  const sql = await getSql();
  await ensureDeletedTable();
  const rows = await sql.query<{ tab_id: string }>(`select tab_id from hub_deleted`);
  return rows.map((row) => row.tab_id);
}

export async function wipeHubDb(wipeAt: number) {
  try {
    const sql = await getSql();
    await sql.query(`delete from hub_cards`);
    await sql.query(
      `insert into hub_meta (id, sheet_open, pulled_at, play_at, wipe_at)
       values ('hub', false, 0, 0, $1)
       on conflict (id) do update set
         sheet_open = false,
         pulled_at = 0,
         play_at = 0,
         wipe_at = excluded.wipe_at`,
      [wipeAt],
    );
  } catch {
    /* table not ready */
  }
}
