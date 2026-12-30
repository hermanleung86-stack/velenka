-- 更衣室預設全部上架：舊欄位可能 default 0，令全部項目下架。
alter table wardrobe_designs add column if not exists listed integer not null default 1;
alter table wardrobe_designs alter column listed set default 1;
create table if not exists wardrobe_listed_default_done (id text primary key);
update wardrobe_designs set listed = 1 where listed = 0
  and not exists (select 1 from wardrobe_listed_default_done where id = 'all-listed-v1');
insert into wardrobe_listed_default_done (id) values ('all-listed-v1')
  on conflict (id) do nothing;
