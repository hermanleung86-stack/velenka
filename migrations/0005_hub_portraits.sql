create table if not exists hub_portraits (
  tab_id text primary key,
  mime text not null default 'image/jpeg',
  data text not null,
  updated_at bigint not null default 0
);
