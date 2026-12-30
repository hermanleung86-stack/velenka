-- 每日自動備份 30 格輪流
create table if not exists site_backup (
  day text primary key,
  at bigint not null,
  people integer not null default 0,
  payload text not null,
  slot integer
);
alter table site_backup add column if not exists slot integer;
