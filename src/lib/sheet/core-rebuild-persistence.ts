import type { Sql } from "../db.ts";
import type { HubEntry } from "./hub.ts";
import type { Character } from "./types.ts";

export async function saveCoreRebuild(
  sql: Sql,
  previous: HubEntry,
  character: Character,
  at: number,
) {
  const id = character.tabId.trim().toLowerCase();
  const row: HubEntry = { ...previous, character, updatedAt: at, source: "play" };
  const original = previous.character;
  const archive = {
    ...original,
    portrait: original.portrait?.startsWith("data:") ? null : original.portrait,
    zoomPortrait: null,
    bodyPortrait: null,
    wornBody: null,
    wornZoom: null,
    motionPortrait: null,
    downtime: original.downtime?.look?.rendered?.startsWith("data:")
      ? { ...original.downtime, look: { ...original.downtime.look, rendered: "" } }
      : original.downtime,
  };
  // Claim the card and archive/reset its old state in the same database statement.
  const result = await sql.query<{ tab_id: string }>(
    `with saved as (
       insert into hub_cards (tab_id, entry_json, updated_at, sheet_at, source)
       select $1, $2, $3, $4, 'play'
       where not exists (select 1 from hub_deleted where tab_id = $1)
       on conflict (tab_id) do update set
         entry_json = excluded.entry_json, updated_at = excluded.updated_at,
         sheet_at = excluded.sheet_at, source = excluded.source
       where hub_cards.updated_at <= $5
         and (hub_cards.entry_json::jsonb #>> '{character,coreRebuild}') is distinct from '1'
       returning tab_id
     ), archived as (
       insert into character_core_archive (tab_id, at, payload)
       select $6, $3, $7 from saved
       on conflict (tab_id) do nothing
     ), cleared_play as (
       delete from play_state using saved
       where lower(play_state.tab_id) = saved.tab_id and play_state.updated_at < $3
     ), cleared_stress as (
       delete from session_stress_base using saved
       where session_stress_base.tab_id = saved.tab_id
     )
     select tab_id from saved`,
    [id, JSON.stringify(row), at, previous.sheetAt ?? 0, previous.updatedAt, character.tabId, JSON.stringify(archive)],
  );
  return result.length === 1 ? row : null;
}
