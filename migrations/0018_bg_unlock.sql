create table if not exists character_bg_unlock (
  tab_id text not null,
  bg_src text not null,
  bg_label text not null default '',
  unlocked_at bigint not null default 0,
  primary key (tab_id, bg_src)
);
