create table if not exists missions (
  id text primary key,
  title text not null default '',
  detail text not null default '',
  sort_n integer not null default 0,
  created_at bigint not null default 0
);

create table if not exists mission_done (
  mission_id text not null,
  tab_id text not null,
  at bigint not null default 0,
  primary key (mission_id, tab_id)
);
