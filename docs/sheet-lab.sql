-- Batch 3.6 proposed schema. Do not apply this to the production database.
-- The running sheet lab uses an isolated JSON file, .data/sheet-lab.json.
-- A later approved migration can create these tables in a separate database.
-- Production characters are not copied here and are not auto-migrated.

create table if not exists sheet_lab_card (
  id text primary key,
  owner_id text not null,
  rev integer not null,
  character_json text not null,
  updated_at bigint not null
);

create table if not exists sheet_lab_settlement (
  id text primary key,
  card_id text not null,
  rev integer not null,
  kind text not null,
  before_json text not null,
  after_json text not null,
  created_at bigint not null
);
