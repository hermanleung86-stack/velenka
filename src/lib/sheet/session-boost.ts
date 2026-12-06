import { getSql } from "@/lib/db";
import type { Character } from "./types.ts";

export function spiritAttribute(character: Character): number | null {
  const block = character.attributes?.find(
    (row) => row.skillName.includes("精神") || row.name.includes("精神"),
  );
  if (!block) return null;
  return Math.round(Number(block.value) || 0);
}

export function stressMaxBonus(spirit: number) {
  return (spirit - 2) * 2;
}

async function ensureBoostTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists session_stress_base (
      tab_id text primary key,
      base_max integer not null
    )`,
  );
}

export async function readStressBase(tabId: string): Promise<number | null> {
  await ensureBoostTable();
  const sql = await getSql();
  const rows = await sql.query<{ base_max: number }>(
    `select base_max from session_stress_base where tab_id = $1 limit 1`,
    [tabId.trim().toLowerCase()],
  );
  const row = rows[0];
  if (!row) return null;
  return Math.max(0, Math.round(Number(row.base_max) || 0));
}

export async function writeStressBase(tabId: string, base: number) {
  await ensureBoostTable();
  const sql = await getSql();
  await sql.query(
    `insert into session_stress_base (tab_id, base_max) values ($1, $2)
     on conflict (tab_id) do update set base_max = excluded.base_max`,
    [tabId.trim().toLowerCase(), Math.max(0, Math.round(base))],
  );
}
