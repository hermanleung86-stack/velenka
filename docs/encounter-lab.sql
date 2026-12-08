-- Batch 3.5 proposed schema. Do not apply this to the production database.
-- The running lab uses an isolated JSON file, .data/encounter-lab.json.
-- A later approved migration can create these tables in a separate database.

create table if not exists encounter_session (
  id text primary key,
  rev integer not null,
  round integer not null,
  active_id text,
  updated_at bigint not null
);

create table if not exists encounter_actor (
  session_id text not null,
  actor_id text not null,
  rev integer not null,
  owner_id text not null,
  kind text not null,
  zone integer not null,
  card_json text not null,
  turn_json text not null,
  dying_json text not null,
  primary key (session_id, actor_id)
);

create table if not exists encounter_settlement (
  id text primary key,
  session_id text not null,
  actor_id text not null,
  attacker_id text not null,
  target_id text not null,
  rules text not null,
  before_json text not null,
  after_json text not null,
  sources_json text not null,
  created_at bigint not null
);
