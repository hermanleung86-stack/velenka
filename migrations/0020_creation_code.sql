create table if not exists creation_code (
  code text primary key,
  used_at bigint not null default 0,
  created_at bigint not null default 0
);
