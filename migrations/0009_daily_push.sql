create table if not exists sheet_daily_push (
  id text primary key,
  day text not null,
  pushed_at bigint not null default 0
);
