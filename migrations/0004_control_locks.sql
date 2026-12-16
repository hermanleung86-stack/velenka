create table if not exists control_locks (
  tab_id text primary key,
  holder text not null,
  beat bigint not null
);
