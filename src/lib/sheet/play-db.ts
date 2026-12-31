import { getSql } from "@/lib/db";
import type { Character, StressBreakState } from "./types.ts";
import { clampMorale, clampResource, ensureCharacter, normalizeGmChecks, normalizeMoraleAxes } from "./parse.ts";
import { emptyStressBreaks, normalizeStressBreaks } from "./stress-break.ts";
import { writeStressBase } from "./session-boost.ts";

export type PlaySnapshot = {
  tabId: string;
  hp: Character["hp"];
  energy: Character["energy"];
  stress: Character["stress"];
  items: string[];
  weapons: Character["weapons"];
  armors: Character["armors"];
  stressBreaks: StressBreakState;
  stressTemp: number;
  /** Morale 士氣 0..99，冇 max。舊 snapshot 冇呢欄（null）就保留 hub 值，唔清零。 */
  morale?: number;
  /** Morale 四軸（守法／自由／善良／邪惡）。舊 snapshot 冇（null）就保留 hub 值。 */
  moraleAxes?: Character["moraleAxes"];
  /** GM 手動標記 5 格。舊 snapshot 冇（null）就保留 hub 值。 */
  gmChecks?: boolean[];
  updatedAt: number;
};

function asText(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value ?? []);
}

function parseList<T>(raw: unknown, fallback: T[]): T[] {
  try {
    const value = JSON.parse(asText(raw));
    return Array.isArray(value) ? (value as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function parseBreaks(raw: unknown): StressBreakState {
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    return normalizeStressBreaks(value as StressBreakState);
  } catch {
    return emptyStressBreaks();
  }
}

export function applyPlaySnapshot(character: Character, snap: PlaySnapshot): Character {
  const live = ensureCharacter(character);
  return {
    ...live,
    hp: clampResource({ ...live.hp, current: snap.hp.current, max: snap.hp.max }),
    energy: clampResource({ ...live.energy, current: snap.energy.current, max: snap.energy.max }),
    stress: clampResource({ ...live.stress, current: snap.stress.current, max: snap.stress.max }),
    items: snap.items ?? live.items,
    weapons: snap.weapons ?? live.weapons,
    armors: snap.armors ?? live.armors,
    stressBreaks: snap.stressBreaks ?? live.stressBreaks,
    stressTemp: Math.max(0, Math.round(Number(snap.stressTemp) || 0)),
    morale: snap.morale == null ? clampMorale(live.morale) : clampMorale(snap.morale),
    moraleAxes: snap.moraleAxes == null ? normalizeMoraleAxes(live.moraleAxes) : normalizeMoraleAxes(snap.moraleAxes),
    gmChecks: snap.gmChecks == null ? normalizeGmChecks(live.gmChecks) : normalizeGmChecks(snap.gmChecks),
  };
}

export function withLivePlay(
  character: Character,
  snap: PlaySnapshot | undefined,
  pulledAt = 0,
): Character {
  const live = ensureCharacter(character);
  if (!snap) return live;
  if (snap.updatedAt < Math.max(pulledAt, live.coreRebuildAt ?? 0)) return live;
  return applyPlaySnapshot(live, snap);
}

export async function savePlaySnapshot(character: Character, at = Date.now()) {
  try {
    const sql = await getSql();
    const tabId = character.tabId.trim().toLowerCase();
    const hp = clampResource(character.hp);
    const energy = clampResource(character.energy);
    const stress = clampResource(character.stress);
    const breaks = normalizeStressBreaks(character.stressBreaks);
    const stressTemp = Math.max(0, Math.round(Number(character.stressTemp) || 0));
    await sql.query(`alter table play_state add column if not exists breaks_json text`);
    await sql.query(
      `alter table play_state add column if not exists stress_temp integer not null default 0`,
    );
    await sql.query(`alter table play_state add column if not exists morale integer`);
    await sql.query(`alter table play_state add column if not exists morale_axes_json text`);
    await sql.query(`alter table play_state add column if not exists gm_checks_json text`);
    await sql.query(
      `insert into play_state (
         tab_id, hp_current, hp_max, energy_current, energy_max,
         stress_current, stress_max, items_json, weapons_json, armors_json, breaks_json, stress_temp, morale, gm_checks_json, morale_axes_json, updated_at
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       on conflict (tab_id) do update set
         hp_current = excluded.hp_current,
         hp_max = excluded.hp_max,
         energy_current = excluded.energy_current,
         energy_max = excluded.energy_max,
         stress_current = excluded.stress_current,
         stress_max = excluded.stress_max,
         items_json = excluded.items_json,
         weapons_json = excluded.weapons_json,
         armors_json = excluded.armors_json,
         breaks_json = excluded.breaks_json,
         stress_temp = excluded.stress_temp,
         morale = excluded.morale,
         gm_checks_json = excluded.gm_checks_json,
         morale_axes_json = excluded.morale_axes_json,
         updated_at = excluded.updated_at`,
      [
        tabId,
        hp.current,
        hp.max,
        energy.current,
        energy.max,
        stress.current,
        stress.max,
        JSON.stringify(character.items ?? []),
        JSON.stringify(character.weapons ?? []),
        JSON.stringify(character.armors ?? []),
        JSON.stringify(breaks),
        stressTemp,
        clampMorale(character.morale),
        JSON.stringify(normalizeGmChecks(character.gmChecks)),
        JSON.stringify(normalizeMoraleAxes(character.moraleAxes)),
        at,
      ],
    );
    await writeStressBase(
      tabId,
      Number.isFinite(character.nativeStressMax)
        ? Math.max(0, Math.round(Number(character.nativeStressMax) || 0))
        : Math.max(0, stress.max - stressTemp),
    ).catch(() => undefined);
    await sql.query(
      `delete from play_state
        where lower(tab_id) = $1 and tab_id <> $1`,
      [tabId],
    );
  } catch {
    /* preview / first migrate */
  }
}

export async function loadPlaySnapshots(ids: string[]): Promise<Map<string, PlaySnapshot>> {
  const map = new Map<string, PlaySnapshot>();
  if (ids.length === 0) return map;
  try {
    const sql = await getSql();
    await sql.query(`alter table play_state add column if not exists breaks_json text`);
    await sql.query(
      `alter table play_state add column if not exists stress_temp integer not null default 0`,
    );
    await sql.query(`alter table play_state add column if not exists morale integer`);
    await sql.query(`alter table play_state add column if not exists morale_axes_json text`);
    await sql.query(`alter table play_state add column if not exists gm_checks_json text`);
    const keys = [...new Set(ids.map((id) => id.trim().toLowerCase()).filter(Boolean))];
    if (keys.length === 0) return map;
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(",");
    const rows = await sql.query<{
      tab_id: string;
      hp_current: number;
      hp_max: number;
      energy_current: number;
      energy_max: number;
      stress_current: number;
      stress_max: number;
      items_json: string;
      weapons_json: string;
      armors_json: string;
      breaks_json: string | null;
      stress_temp: number | null;
      morale: number | null;
      morale_axes_json: string | null;
      gm_checks_json: string | null;
      updated_at: number;
    }>(
      `select tab_id, hp_current, hp_max, energy_current, energy_max,
              stress_current, stress_max, items_json, weapons_json, armors_json,
              breaks_json, stress_temp, morale, gm_checks_json, morale_axes_json, updated_at
         from play_state
        where lower(tab_id) in (${placeholders})`,
      keys,
    );
    for (const row of rows) {
      const key = row.tab_id.trim().toLowerCase();
      const snap: PlaySnapshot = {
        tabId: row.tab_id,
        hp: clampResource({
          current: Number(row.hp_current) || 0,
          max: Number(row.hp_max) || 0,
          label: "生命",
        }),
        energy: clampResource({
          current: Number(row.energy_current) || 0,
          max: Number(row.energy_max) || 0,
          label: "能量",
        }),
        stress: clampResource({
          current: Number(row.stress_current) || 0,
          max: Number(row.stress_max) || 0,
          label: "壓力",
        }),
        items: parseList<string>(row.items_json, []),
        weapons: parseList(row.weapons_json, []),
        armors: parseList(row.armors_json, []),
        stressBreaks: parseBreaks(row.breaks_json),
        stressTemp: Math.max(0, Math.round(Number(row.stress_temp) || 0)),
        morale: row.morale == null ? undefined : clampMorale(row.morale),
        moraleAxes: row.morale_axes_json == null ? undefined : normalizeMoraleAxes((() => { try { return JSON.parse(row.morale_axes_json); } catch { return null; } })()),
        gmChecks: row.gm_checks_json == null ? undefined : normalizeGmChecks(parseList<boolean>(row.gm_checks_json, [])),
        updatedAt: Number(row.updated_at) || 0,
      };
      const prev = map.get(key);
      if (prev && prev.updatedAt > snap.updatedAt) continue;
      map.set(key, snap);
    }
  } catch {
    /* table not ready */
  }
  return map;
}

export async function clearAllPlaySnapshots() {
  try {
    const sql = await getSql();
    await sql.query(`delete from play_state`);
  } catch {
    /* table not ready */
  }
}

export async function clearPlaySnapshots(ids: string[]) {
  if (ids.length === 0) return;
  try {
    const sql = await getSql();
    const keys = [...new Set(ids.map((id) => id.trim().toLowerCase()).filter(Boolean))];
    if (keys.length === 0) return;
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(",");
    await sql.query(
      `delete from play_state where lower(tab_id) in (${placeholders})`,
      keys,
    );
  } catch {
    /* table not ready */
  }
}
