create table if not exists hub_meta (
  id text primary key,
  sheet_open boolean not null default false,
  pulled_at bigint not null default 0,
  play_at bigint not null default 0,
  wipe_at bigint not null default 0
);

create table if not exists hub_cards (
  tab_id text primary key,
  entry_json text not null,
  updated_at bigint not null default 0,
  sheet_at bigint not null default 0,
  source text not null default 'sheet'
);
