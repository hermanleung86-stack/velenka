create table if not exists jump_scare (
  id text primary key,
  token bigint not null default 0,
  fired_at bigint not null default 0
);

insert into jump_scare (id, token, fired_at)
values ('live', 0, 0)
on conflict (id) do nothing;
