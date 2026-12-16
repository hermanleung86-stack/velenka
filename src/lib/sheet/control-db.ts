import { getSql } from "../db.ts";
import type { ControlLock } from "./control-lock.ts";

export async function loadControlLock(tabId: string): Promise<ControlLock | undefined> {
  try {
    const sql = await getSql();
    const rows = await sql.query<{ tab_id: string; holder: string; beat: number }>(
      `select tab_id, holder, beat from control_locks where lower(tab_id) = $1 limit 1`,
      [tabId.trim().toLowerCase()],
    );
    const row = rows[0];
    if (!row?.holder) return undefined;
    return {
      tabId: row.tab_id,
      holder: row.holder,
      beat: Number(row.beat) || 0,
    };
  } catch {
    return undefined;
  }
}

export async function saveControlLock(lock: ControlLock) {
  try {
    const sql = await getSql();
    await sql.query(
      `insert into control_locks (tab_id, holder, beat)
       values ($1,$2,$3)
       on conflict (tab_id) do update set
         holder = excluded.holder,
         beat = excluded.beat`,
      [lock.tabId.trim().toLowerCase(), lock.holder, lock.beat],
    );
  } catch {
    /* table not ready */
  }
}

export async function deleteControlLock(tabId: string) {
  try {
    const sql = await getSql();
    await sql.query(`delete from control_locks where lower(tab_id) = $1`, [
      tabId.trim().toLowerCase(),
    ]);
  } catch {
    /* table not ready */
  }
}
