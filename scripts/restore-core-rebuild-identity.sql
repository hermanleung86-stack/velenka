-- Required psql variable: character_id. See restore-core-rebuild-identity.md.
\set ON_ERROR_STOP on
BEGIN;

WITH backup AS (
  SELECT at, payload::jsonb AS original
  FROM character_core_archive
  WHERE lower(tab_id) = lower(:'character_id')
  ORDER BY at
  LIMIT 1
), restored AS (
  SELECT card.tab_id, card.entry_json AS previous,
    greatest(card.updated_at + 1, floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) AS updated_at,
    jsonb_object_agg(field.key, field.value) AS identity
  FROM hub_cards AS card
  CROSS JOIN backup
  CROSS JOIN LATERAL jsonb_each(backup.original) AS field
  WHERE card.tab_id = lower(:'character_id')
    AND lower(backup.original->>'tabId') = card.tab_id
    AND backup.original->>'coreRebuild' IS DISTINCT FROM '1'
    AND card.entry_json::jsonb #>> '{character,coreRebuild}' = '1'
    AND backup.at <= (card.entry_json::jsonb #>> '{character,coreRebuildAt}')::bigint
    AND field.key IN (
      'name', 'gender', 'age', 'height', 'physique', 'origin',
      'alignment', 'legality', 'occupation', 'affiliation', 'wealth', 'bio', 'traits'
    )
  GROUP BY card.tab_id, card.entry_json, card.updated_at
), changed AS (
  UPDATE hub_cards AS card
  SET updated_at = restored.updated_at,
      entry_json = (card.entry_json::jsonb || jsonb_build_object(
        'updatedAt', restored.updated_at,
        'character', (card.entry_json::jsonb->'character') || restored.identity
      ))::text
  FROM restored
  WHERE card.tab_id = restored.tab_id
    AND card.entry_json = restored.previous
    AND EXISTS (
      SELECT 1 FROM jsonb_each(restored.identity) AS field
      WHERE card.entry_json::jsonb->'character'->field.key IS DISTINCT FROM field.value
    )
  RETURNING card.tab_id, restored.identity
)
SELECT changed.tab_id, field.key,
       restored.previous::jsonb->'character'->field.key AS before,
       field.value AS restored
FROM changed JOIN restored USING (tab_id)
CROSS JOIN LATERAL jsonb_each(changed.identity) AS field
WHERE restored.previous::jsonb->'character'->field.key IS DISTINCT FROM field.value
ORDER BY field.key;

\if :{?apply}
  \if :apply
    COMMIT;
  \else
    ROLLBACK;
  \endif
\else
  ROLLBACK;
\endif
