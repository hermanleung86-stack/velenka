-- GM 房間新櫃檯：場次報名、怪談審批、操作紀錄、帳號停用。
create table if not exists gm_session (
  id text primary key,
  starts_at text not null,
  script text not null default '',
  capacity integer not null default 5,
  min_players integer not null default 3,
  note text not null default '',
  created_at bigint not null default 0
);
create table if not exists gm_signup (
  id text primary key,
  session_id text not null references gm_session (id) on delete cascade,
  name text not null,
  contact text not null default '',
  created_at bigint not null default 0
);
create index if not exists gm_signup_session_idx on gm_signup (session_id);
create table if not exists kaidan_submission (
  id text primary key,
  title text not null,
  place text not null default '',
  content text not null,
  nickname text not null default '',
  status text not null default 'pending',
  created_at bigint not null default 0,
  decided_at bigint not null default 0
);
create index if not exists kaidan_status_idx on kaidan_submission (status, created_at desc);
create table if not exists admin_audit (
  id text primary key,
  action text not null,
  detail text not null default '',
  at bigint not null default 0
);
create index if not exists admin_audit_at_idx on admin_audit (at desc);
create table if not exists player_profile (
  user_id text primary key,
  handle text not null unique,
  email text not null default '',
  ledger text not null default ''
);
alter table player_profile add column if not exists disabled integer not null default 0;
