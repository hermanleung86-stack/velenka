-- 隊伍：隊伍號碼查詢、任務開始／結束。
create table if not exists gm_team (
  code text primary key,
  name text not null default '',
  member_tab_ids text not null default '[]',
  mission_id text not null default '',
  mission_title text not null default '',
  status text not null default '未開始',
  started_at bigint not null default 0,
  ended_at bigint not null default 0,
  created_at bigint not null default 0,
  updated_at bigint not null default 0
);
