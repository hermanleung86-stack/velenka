-- 模組 ↔ 流程對應（流程 module 名來自 Sheet 分頁，唔一定等於模組名）。
create table if not exists mission_flow_link (
  mission_id text primary key,
  flow_module text not null default '',
  updated_at bigint not null default 0
);
