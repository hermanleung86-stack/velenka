alter table play_state add column if not exists breaks_json text not null default '{"log":[],"drops":[],"blur":0,"patience":0,"shake":0,"mind":0}';

create table if not exists stress_snap (
  id text primary key,
  token bigint not null default 0,
  fired_at bigint not null default 0,
  from_id text not null default '',
  from_name text not null default '',
  targets text not null default '',
  resolved text not null default '{}'
);
