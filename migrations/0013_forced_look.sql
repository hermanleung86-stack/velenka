create table if not exists gm_team_look (
  team_code text primary key,
  bg_src text not null default '',
  bg_label text not null default '',
  fx text not null default '',
  applied_at bigint not null default 0
);
