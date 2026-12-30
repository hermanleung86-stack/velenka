-- 場景圖資料夾：主城區（九區）／舊城區（地區）／學院／城郊。
-- 主城九區 locked=1 只可改名；舊城區起始地區可改名／加／刪。
create table if not exists scene_folder (
  id text primary key, parent_id text not null default '',
  name text not null, locked integer not null default 0,
  sort integer not null default 0, created_at bigint not null default 0
);
create table if not exists scene_assignment (
  scene_key text primary key, folder_id text not null,
  updated_at bigint not null default 0
);
create table if not exists scene_recent (
  scene_key text primary key, used_at bigint not null default 0
);
insert into scene_folder (id, parent_id, name, locked, sort, created_at) values
  ('main', '', '主城區', 1, 0, 0),
  ('old', '', '舊城區', 1, 1, 0),
  ('academy', '', '學院', 1, 2, 0),
  ('suburb', '', '城郊', 1, 3, 0),
  ('main-central', 'main', '中央區', 1, 0, 0),
  ('main-guizu', 'main', '貴族區', 1, 1, 0),
  ('main-xinghua', 'main', '星華區', 1, 2, 0),
  ('main-xiqiao', 'main', '西橋區', 1, 3, 0),
  ('main-wenyuan', 'main', '文苑區', 1, 4, 0),
  ('main-zhenglv', 'main', '正律區', 1, 5, 0),
  ('main-nancheng', 'main', '南城區', 1, 6, 0),
  ('main-baiting', 'main', '白庭區', 1, 7, 0),
  ('main-jinwu', 'main', '金梧區', 1, 8, 0),
  ('old-residential', 'old', '老住宅區', 0, 0, 0),
  ('old-shops', 'old', '商店街', 0, 1, 0),
  ('old-temple', 'old', '宗教建築', 0, 2, 0),
  ('old-clocktower', 'old', '鐘樓一帶', 0, 3, 0)
on conflict (id) do nothing;
