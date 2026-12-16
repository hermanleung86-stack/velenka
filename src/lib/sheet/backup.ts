import { createServerFn } from "@tanstack/react-start";
import { getSql } from "../db.ts";
import type { Character } from "./types.ts";
import { ensureHubLoaded, listHubCharacters } from "./hub.ts";

export type BackupMeta = {
  day: string;
  at: number;
  people: number;
};

function hktNow() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000);
}

function stripCharacter(character: Character): Character {
  const copy: Character = {
    ...character,
    portrait: character.portrait?.startsWith("data:") ? null : character.portrait,
    zoomPortrait: null,
    bodyPortrait: null,
    wornBody: null,
    wornZoom: null,
    motionPortrait: null,
  };
  if (copy.downtime?.look?.rendered) {
    copy.downtime = {
      ...copy.downtime,
      look: { ...copy.downtime.look, rendered: "" },
    };
  }
  return copy;
}

async function ensureBackupTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists site_backup (
      day text primary key,
      at bigint not null,
      people integer not null default 0,
      payload text not null
    )`,
  );
}

async function sideTables() {
  const sql = await getSql();
  const pack: Record<string, unknown> = {};
  const tables = ["upgrade_jobs", "upgrade_catalog", "spell_book", "game_rules"] as const;
  for (const table of tables) {
    try {
      pack[table] = await sql.query(`select * from ${table}`);
    } catch {
      pack[table] = [];
    }
  }
  return pack;
}

export async function writeSiteBackup(characters: Character[], force = false): Promise<BackupMeta | null> {
  const hkt = hktNow();
  if (!force && hkt.getUTCHours() < 10) return null;
  await ensureBackupTable();
  const sql = await getSql();
  const day = hkt.toISOString().slice(0, 10);
  if (!force) {
    const existing = await sql.query<{ day: string }>(`select day from site_backup where day = $1`, [day]);
    if (existing.length > 0) return readBackupMeta();
  }
  const people = characters.map(stripCharacter);
  const payload = JSON.stringify({
    day,
    characters: people,
    tables: await sideTables(),
  });
  const at = Date.now();
  await sql.query(
    `insert into site_backup (day, at, people, payload) values ($1,$2,$3,$4)
     on conflict (day) do update set at = excluded.at, people = excluded.people, payload = excluded.payload`,
    [day, at, people.length, payload],
  );
  return { day, at, people: people.length };
}

export async function writeMigrationBackup(characters: Character[]): Promise<BackupMeta> {
  await ensureBackupTable();
  const sql = await getSql();
  const at = Date.now();
  const day = `migrate-${at}`;
  const people = characters.map(stripCharacter);
  const payload = JSON.stringify({ day, characters: people, tables: await sideTables() });
  await sql.query(
    `insert into site_backup (day, at, people, payload) values ($1,$2,$3,$4)
     on conflict (day) do update set at = excluded.at, people = excluded.people, payload = excluded.payload`,
    [day, at, people.length, payload],
  );
  return { day, at, people: people.length };
}

export async function maybeDailyBackup(characters: Character[]) {
  return writeSiteBackup(characters, false);
}

export async function readBackupMeta(): Promise<BackupMeta | null> {
  try {
    await ensureBackupTable();
    const sql = await getSql();
    const rows = await sql.query<{ day: string; at: number | string; people: number | string }>(
      `select day, at, people from site_backup order by day desc limit 1`,
    );
    const row = rows[0];
    if (!row) return null;
    return { day: row.day, at: Number(row.at) || 0, people: Number(row.people) || 0 };
  } catch {
    return null;
  }
}

export const backupStatusFn = createServerFn({ method: "GET" }).handler(async () => readBackupMeta());

export const backupNowFn = createServerFn({ method: "POST" }).handler(async () => {
  await ensureHubLoaded();
  const meta = await writeSiteBackup(listHubCharacters(), true);
  return meta;
});
