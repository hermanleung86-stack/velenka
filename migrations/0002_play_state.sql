create table if not exists play_state (
  tab_id text primary key,
  hp_current integer not null,
  hp_max integer not null,
  energy_current integer not null,
  energy_max integer not null,
  stress_current integer not null,
  stress_max integer not null,
  items_json text not null default '[]',
  weapons_json text not null default '[]',
  armors_json text not null default '[]',
  updated_at bigint not null
);
