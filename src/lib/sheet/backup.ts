import { createServerFn } from "@tanstack/react-start";
import { getSql } from "../db.ts";
import type { Character } from "./types.ts";
import { ensureHubLoaded, listHubCharacters } from "./hub.ts";
import { logAdmin } from "./admin-desks.ts";
import { ADMIN_PIN } from "../admin-gate.ts";
import { z } from "zod";

export type BackupMeta = {
  day: string;
  at: number;
  people: number;
  slot?: number;
};

/** 每日自動備份：30 個 save 格輪流，滿咗覆蓋最舊嗰格。 */
export const BACKUP_SLOTS = 30;

function slotForDay(day: string): number {
  const epochDay = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000);
  return ((epochDay % BACKUP_SLOTS) + BACKUP_SLOTS) % BACKUP_SLOTS + 1;
}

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
      payload text not null,
      slot integer
    )`,
  );
  await sql.query(`alter table site_backup add column if not exists slot integer`);
}

async function sideTables() {
  const sql = await getSql();
  const pack: Record<string, unknown> = {};
  const tables = ["upgrade_jobs", "upgrade_catalog", "spell_book", "game_rules", "scene_folder", "scene_assignment", "mission_flow_link", "gm_team", "gm_team_look"] as const;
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
  await ensureBackupTable();
  const sql = await getSql();
  const day = hktNow().toISOString().slice(0, 10);
  const slot = slotForDay(day);
  if (!force) {
    const existing = await sql.query<{ day: string }>(`select day from site_backup where day = $1`, [day]);
    if (existing.length > 0) return readBackupMeta();
  }
  const people = characters.map(stripCharacter);
  const payload = JSON.stringify({
    day,
    slot,
    characters: people,
    tables: await sideTables(),
  });
  const at = Date.now();
  await sql.query(
    `insert into site_backup (day, at, people, payload, slot) values ($1,$2,$3,$4,$5)
     on conflict (day) do update set at = excluded.at, people = excluded.people, payload = excluded.payload, slot = excluded.slot`,
    [day, at, people.length, payload, slot],
  );
  // 輪流覆蓋：同一格只留最新一日；每日 save 總數封頂 30，最舊自動刪。
  await sql.query(
    `delete from site_backup where slot = $1 and day <> $2 and day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    [slot, day],
  );
  await sql.query(
    `delete from site_backup where day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       and day not in (select day from site_backup
                        where day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                        order by day desc limit ${BACKUP_SLOTS})`,
  );
  return { day, at, people: people.length, slot };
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

let dailyCheckedDay = "";
let dailyInFlight: Promise<unknown> | null = null;

/**
 * 每日自動備份（無排程器版）：當日（香港時間）第一個請求觸發，
 * 之後同日請求直接跳過。任何頁面流量都觸發到，唔使開後臺。
 */
export function ensureDailyBackup(): void {
  const day = hktNow().toISOString().slice(0, 10);
  if (day === dailyCheckedDay || dailyInFlight) return;
  dailyInFlight = (async () => {
    try {
      await ensureHubLoaded();
      await maybeDailyBackup(listHubCharacters());
      dailyCheckedDay = day;
    } catch {
      /* 備份失敗唔擋請求；下一個請求再試 */
    } finally {
      dailyInFlight = null;
    }
  })();
}

export async function readBackupMeta(): Promise<BackupMeta | null> {
  try {
    await ensureBackupTable();
    const sql = await getSql();
    const rows = await sql.query<{ day: string; at: number | string; people: number | string; slot: number | string | null }>(
      `select day, at, people, slot from site_backup
        where day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' order by day desc limit 1`,
    );
    const row = rows[0];
    if (!row) return null;
    return { day: row.day, at: Number(row.at) || 0, people: Number(row.people) || 0, slot: Number(row.slot) || slotForDay(row.day) };
  } catch {
    return null;
  }
}

export const backupStatusFn = createServerFn({ method: "GET" }).handler(async () => readBackupMeta());

export const backupNowFn = createServerFn({ method: "POST" })
  .validator(z.object({ clerkPin: z.string().max(12) }))
  .handler(async ({ data }) => {
  if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以備份");
  await ensureHubLoaded();
  const meta = await writeSiteBackup(listHubCharacters(), true);
  if (meta) await logAdmin("手動備份", `${meta.day} · ${meta.people} 人`);
  return meta;
});

/** 30 格 save 一覽（空格 = null），俾後臺顯示輪流狀態。 */
export const backupSlotsFn = createServerFn({ method: "GET" }).handler(async () => {
  try {
    await ensureBackupTable();
    const sql = await getSql();
    const rows = await sql.query<{ day: string; at: number | string; people: number | string; slot: number | string | null }>(
      `select day, at, people, slot from site_backup
        where day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' order by day desc limit ${BACKUP_SLOTS}`,
    );
    const slots: (BackupMeta | null)[] = Array.from({ length: BACKUP_SLOTS }, () => null);
    for (const row of rows) {
      const slot = Number(row.slot) || slotForDay(row.day);
      if (!slots[slot - 1]) {
        slots[slot - 1] = { day: row.day, at: Number(row.at) || 0, people: Number(row.people) || 0, slot };
      }
    }
    return slots;
  } catch {
    return Array.from({ length: BACKUP_SLOTS }, () => null) as (BackupMeta | null)[];
  }
});
