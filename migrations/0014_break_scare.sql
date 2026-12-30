create table if not exists gm_break_scare (
  id text primary key,
  enabled integer not null default 0,
  image text not null default '',
  secs integer not null default 3,
  updated_at bigint not null default 0
);
