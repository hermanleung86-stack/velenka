import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
import { ADMIN_PIN } from "../admin-gate.ts";
import { isSeriesBaseSrc } from "../scenes.ts";
import { COUPON_BY_RARITY, couponPriceFor } from "@/lib/gacha-coupon";
import { authMiddleware } from "../auth/middleware.ts";

// GM 房間新櫃檯後端：場次報名、怪談審批、操作紀錄、帳號管理補完。
// 除怪談投稿外，全部要 GM 密碼（同 seedOldPlayerAccountsFn 一樣驗 clerkPin）。

function requireGm(clerkPin: string) {
  if (clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以做這件事");
}

const Pin = z.object({ clerkPin: z.string().max(12) });

export async function ensureAdminDeskTables() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists gm_session (
      id text primary key, starts_at text not null, script text not null default '',
      capacity integer not null default 5, min_players integer not null default 3,
      note text not null default '', created_at bigint not null default 0)`,
  );
  await sql.query(
    `create table if not exists gm_signup (
      id text primary key, session_id text not null references gm_session (id) on delete cascade,
      name text not null, contact text not null default '', created_at bigint not null default 0)`,
  );
  await sql.query(
    `create table if not exists kaidan_submission (
      id text primary key, title text not null, place text not null default '',
      content text not null, nickname text not null default '',
      status text not null default 'pending', created_at bigint not null default 0,
      decided_at bigint not null default 0)`,
  );
  await sql.query(
    `create table if not exists admin_audit (
      id text primary key, action text not null, detail text not null default '',
      at bigint not null default 0)`,
  );
  await sql.query(
    `create table if not exists player_profile (
      user_id text primary key, handle text not null unique,
      email text not null default '', ledger text not null default '')`,
  );
  await sql.query(`alter table player_profile add column if not exists disabled integer not null default 0`);
  await sql.query(`alter table player_profile add column if not exists display_handle text not null default ''`);
  await sql.query(
    `create table if not exists gm_team (
      code text primary key, name text not null default '',
      member_tab_ids text not null default '[]',
      mission_id text not null default '', mission_title text not null default '',
      status text not null default '未開始',
      started_at bigint not null default 0, ended_at bigint not null default 0,
      created_at bigint not null default 0, updated_at bigint not null default 0)`,
  );
  await sql.query(
    `create table if not exists character_bg_unlock (
      tab_id text not null, bg_src text not null,
      bg_label text not null default '', unlocked_at bigint not null default 0,
      primary key (tab_id, bg_src))`,
  );
  await sql.query(
    `create table if not exists creation_code (
      code text primary key, used_at bigint not null default 0,
      created_at bigint not null default 0)`,
  );
  await sql.query(
    `create table if not exists gm_team_look (
      team_code text primary key,
      bg_src text not null default '', bg_label text not null default '',
      fx text not null default '', applied_at bigint not null default 0)`,
  );
}

/** 寫一筆操作紀錄。失敗不擋主流程。 */
export async function logAdmin(action: string, detail = "") {
  try {
    await ensureAdminDeskTables();
    const sql = await getSql();
    await sql.query(`insert into admin_audit (id, action, detail, at) values ($1, $2, $3, $4)`, [
      crypto.randomUUID(),
      action.slice(0, 60),
      detail.slice(0, 300),
      Date.now(),
    ]);
  } catch {
    // 紀錄寫不到也不要擋住 GM 的操作
  }
}

export type AuditRow = { id: string; action: string; detail: string; at: number };

export const listAuditFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }): Promise<AuditRow[]> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const rows = await sql.query<{ id: string; action: string; detail: string; at: number | string }>(
      `select id, action, detail, at from admin_audit order by at desc limit 200`,
    );
    return rows.map((row) => ({ ...row, at: Number(row.at) || 0 }));
  });

export type GmSession = {
  id: string;
  startsAt: string;
  script: string;
  capacity: number;
  minPlayers: number;
  note: string;
  signups: { id: string; name: string; contact: string; at: number }[];
};

export const listSessionsFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }): Promise<GmSession[]> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const sessions = await sql.query<{
      id: string; starts_at: string; script: string;
      capacity: number | string; min_players: number | string; note: string;
    }>(`select id, starts_at, script, capacity, min_players, note from gm_session order by starts_at asc`);
    const signups = await sql.query<{
      id: string; session_id: string; name: string; contact: string; created_at: number | string;
    }>(`select id, session_id, name, contact, created_at from gm_signup order by created_at asc`);
    return sessions.map((row) => ({
      id: row.id,
      startsAt: row.starts_at,
      script: row.script,
      capacity: Number(row.capacity) || 5,
      minPlayers: Number(row.min_players) || 3,
      note: row.note,
      signups: signups
        .filter((signup) => signup.session_id === row.id)
        .map((signup) => ({ id: signup.id, name: signup.name, contact: signup.contact, at: Number(signup.created_at) || 0 })),
    }));
  });

export const createSessionFn = createServerFn({ method: "POST" })
  .validator(
    Pin.extend({
      startsAt: z.string().min(4).max(40),
      script: z.string().max(80),
      capacity: z.number().int().min(1).max(20),
      minPlayers: z.number().int().min(1).max(20),
      note: z.string().max(200),
    }),
  )
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    if (!data.startsAt.trim()) throw new Error("請填日期時間");
    if (data.minPlayers > data.capacity) throw new Error("成團人數不能多過人數上限");
    await ensureAdminDeskTables();
    const sql = await getSql();
    const id = crypto.randomUUID();
    await sql.query(
      `insert into gm_session (id, starts_at, script, capacity, min_players, note, created_at)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, data.startsAt.trim(), data.script.trim(), data.capacity, data.minPlayers, data.note.trim(), Date.now()],
    );
    await logAdmin("開場次", `${data.startsAt.trim()} ${data.script.trim()}`.trim());
    return { id };
  });

export const deleteSessionFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ id: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const rows = await sql.query<{ starts_at: string; script: string }>(
      `delete from gm_session where id = $1 returning starts_at, script`,
      [data.id],
    );
    if (rows[0]) await logAdmin("刪場次", `${rows[0].starts_at} ${rows[0].script}`.trim());
    return { ok: true as const };
  });

export const addSignupFn = createServerFn({ method: "POST" })
  .validator(
    Pin.extend({
      sessionId: z.string().min(1).max(80),
      name: z.string().min(1).max(40),
      contact: z.string().max(80),
    }),
  )
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    if (!data.name.trim()) throw new Error("請填報名者名字");
    await ensureAdminDeskTables();
    const sql = await getSql();
    const sessions = await sql.query<{ capacity: number | string; script: string; starts_at: string }>(
      `select capacity, script, starts_at from gm_session where id = $1`,
      [data.sessionId],
    );
    if (!sessions[0]) throw new Error("找不到這個場次");
    const count = await sql.query<{ n: number | string }>(
      `select count(*) as n from gm_signup where session_id = $1`,
      [data.sessionId],
    );
    if ((Number(count[0]?.n) || 0) >= (Number(sessions[0].capacity) || 5)) throw new Error("這個場次已經滿了");
    await sql.query(
      `insert into gm_signup (id, session_id, name, contact, created_at) values ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), data.sessionId, data.name.trim(), data.contact.trim(), Date.now()],
    );
    await logAdmin("加報名", `${data.name.trim()} → ${sessions[0].starts_at} ${sessions[0].script}`.trim());
    return { ok: true as const };
  });

export const removeSignupFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ id: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const rows = await sql.query<{ name: string }>(
      `delete from gm_signup where id = $1 returning name`,
      [data.id],
    );
    if (rows[0]) await logAdmin("移除報名", rows[0].name);
    return { ok: true as const };
  });

export type KaidanRow = {
  id: string; title: string; place: string; content: string;
  nickname: string; status: string; at: number; decidedAt: number;
};

/** 市民投稿（公開）。內容至少 50 字，同首頁表單規則一致。 */
export async function submitKaidan(input: { title: string; place: string; content: string; nickname: string }) {
  const title = input.title.trim().slice(0, 60);
  const place = input.place.trim().slice(0, 60);
  const content = input.content.trim().slice(0, 4000);
  const nickname = input.nickname.trim().slice(0, 30);
  if (!title || !place) throw new Error("請填標題和地點");
  if (Array.from(content.replace(/\s/g, "")).length < 50) throw new Error("內容至少 50 字");
  await ensureAdminDeskTables();
  const sql = await getSql();
  const pending = await sql.query<{ n: number | string }>(
    `select count(*) as n from kaidan_submission where status = 'pending'`,
  );
  if ((Number(pending[0]?.n) || 0) >= 500) throw new Error("投稿暫時太多了，請稍後再試");
  const id = crypto.randomUUID();
  await sql.query(
    `insert into kaidan_submission (id, title, place, content, nickname, status, created_at)
     values ($1, $2, $3, $4, $5, 'pending', $6)`,
    [id, title, place, content, nickname, Date.now()],
  );
  return { id };
}

export const submitKaidanFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      title: z.string().min(1).max(60),
      place: z.string().min(1).max(60),
      content: z.string().min(50).max(4000),
      nickname: z.string().max(30),
    }),
  )
  .handler(async ({ data }) => submitKaidan(data));

export const listKaidanFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }): Promise<KaidanRow[]> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const rows = await sql.query<{
      id: string; title: string; place: string; content: string; nickname: string;
      status: string; created_at: number | string; decided_at: number | string;
    }>(
      `select id, title, place, content, nickname, status, created_at, decided_at
       from kaidan_submission order by (status = 'pending') desc, created_at desc limit 200`,
    );
    return rows.map((row) => ({
      id: row.id, title: row.title, place: row.place, content: row.content,
      nickname: row.nickname, status: row.status,
      at: Number(row.created_at) || 0, decidedAt: Number(row.decided_at) || 0,
    }));
  });

export const decideKaidanFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ id: z.string().min(1).max(80), approve: z.boolean() }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const rows = await sql.query<{ title: string }>(
      `update kaidan_submission set status = $2, decided_at = $3 where id = $1 returning title`,
      [data.id, data.approve ? "approved" : "rejected", Date.now()],
    );
    if (!rows[0]) throw new Error("找不到這則投稿");
    await logAdmin(data.approve ? "批准怪談" : "退回怪談", rows[0].title);
    return { ok: true as const };
  });

export type AdminAccountRow = {
  handle: string; display: string; email: string;
  lastLogin: number; disabled: boolean;
};

export const listAdminAccountsFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }): Promise<AdminAccountRow[]> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const rows = await sql.query<{
      handle: string; display_handle: string; email: string;
      disabled: number | string | null; last_login: string | null;
    }>(
      `select p.handle, coalesce(p.display_handle, '') as display_handle, p.email,
              coalesce(p.disabled, 0) as disabled,
              (select max(s."createdAt")::text from "session" s where s."userId" = p.user_id) as last_login
       from player_profile p order by p.handle`,
    );
    return rows.map((row) => ({
      handle: row.handle,
      display: row.display_handle || row.handle,
      email: row.email,
      lastLogin: row.last_login ? new Date(row.last_login).getTime() || 0 : 0,
      disabled: Number(row.disabled) === 1,
    }));
  });

function cleanHandleLocal(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16);
}

export const resetAccountPasswordFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ handle: z.string().min(2).max(16), password: z.string().min(8).max(72) }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    if (!/[A-Za-z]/.test(data.password) || !/[0-9]/.test(data.password)) {
      throw new Error("密碼至少 8 位，要有英文字和數字");
    }
    await ensureAdminDeskTables();
    const sql = await getSql();
    const handle = cleanHandleLocal(data.handle);
    const profiles = await sql.query<{ user_id: string }>(
      `select user_id from player_profile where handle = $1`,
      [handle],
    );
    const userId = profiles[0]?.user_id;
    if (!userId) throw new Error("找不到這個帳號");
    const { hashPassword } = await import("better-auth/crypto");
    const hash = await hashPassword(data.password);
    const updated = await sql.query<{ id: string }>(
      `update "account" set "password" = $1, "updatedAt" = now()
       where "userId" = $2 and "providerId" = 'credential' returning id`,
      [hash, userId],
    );
    if (!updated[0]) {
      await sql.query(
        `insert into "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
         values ($1, $2, 'credential', $2, $3, now(), now())`,
        [crypto.randomUUID(), userId, hash],
      );
    }
    await sql.query(`delete from "session" where "userId" = $1`, [userId]);
    await logAdmin("重設密碼", handle);
    return { ok: true as const };
  });

export const setAccountDisabledFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ handle: z.string().min(2).max(16), disabled: z.boolean() }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const handle = cleanHandleLocal(data.handle);
    const rows = await sql.query<{ user_id: string }>(
      `update player_profile set disabled = $2 where handle = $1 returning user_id`,
      [handle, data.disabled ? 1 : 0],
    );
    if (!rows[0]) throw new Error("找不到這個帳號");
    if (data.disabled) {
      await sql.query(`delete from "session" where "userId" = $1`, [rows[0].user_id]);
    }
    await logAdmin(data.disabled ? "停用帳號" : "啟用帳號", handle);
    return { ok: true as const, disabled: data.disabled };
  });

export const adminOverviewFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const players = await sql.query<{ n: number | string }>(`select count(*) as n from player_profile`);
    const pendingKaidan = await sql.query<{ n: number | string }>(
      `select count(*) as n from kaidan_submission where status = 'pending'`,
    );
    const sessions = await sql.query<{ n: number | string }>(`select count(*) as n from gm_session`);
    const signups = await sql.query<{ n: number | string }>(`select count(*) as n from gm_signup`);
    // 今場 session 快速狀態：當前模組＋進行中隊伍（表未建好時唔好拖冧總覽）。
    let currentModule = "";
    let activeTeams: { code: string; name: string; missionTitle: string; members: number }[] = [];
    try {
      const teams = await sql.query<{
        code: string; name: string; member_tab_ids: string; mission_title: string;
      }>(
        `select code, name, member_tab_ids, mission_title from gm_team
         where status = '進行中' order by started_at desc limit 8`,
      );
      activeTeams = teams.map((row) => {
        let members = 0;
        try {
          const parsed = JSON.parse(row.member_tab_ids || "[]") as unknown;
          members = Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string").length : 0;
        } catch { members = 0; }
        return { code: /^\d+$/.test(row.code) ? row.code.padStart(4, "0") : row.code, name: row.name, missionTitle: row.mission_title, members };
      });
    } catch { activeTeams = []; }
    try {
      const rows = await sql.query<{ title: string }>(
        `select m.title from party_current_mission p
         join missions m on m.id = p.mission_id where p.k = 'live' limit 1`,
      );
      currentModule = rows[0]?.title?.trim() ?? "";
    } catch { currentModule = ""; }
    if (!currentModule && activeTeams[0]?.missionTitle) currentModule = activeTeams[0].missionTitle;
    return {
      players: Number(players[0]?.n) || 0,
      pendingKaidan: Number(pendingKaidan[0]?.n) || 0,
      sessions: Number(sessions[0]?.n) || 0,
      signups: Number(signups[0]?.n) || 0,
      currentModule,
      activeTeams,
    };
  });

export async function listApprovedKaidan() {
  await ensureAdminDeskTables();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string; title: string; place: string; content: string; nickname: string;
    decided_at: number | string;
  }>(
    `select id, title, place, content, nickname, decided_at from kaidan_submission
     where status = 'approved' order by decided_at desc limit 100`,
  );
  return rows.map((row) => ({
    id: row.id, title: row.title, place: row.place, content: row.content,
    nickname: row.nickname || "匿名市民", at: Number(row.decided_at) || 0,
  }));
}

// ── 隊伍（隊伍號碼查詢＋任務開始） ─────────────────────────────

export type GmTeam = {
  code: string; name: string; memberTabIds: string[];
  missionId: string; missionTitle: string; status: string;
  startedAt: number; endedAt: number; createdAt: number; updatedAt: number;
};

type TeamRow = {
  code: string; name: string; member_tab_ids: string;
  mission_id: string; mission_title: string; status: string;
  started_at: number | string; ended_at: number | string;
  created_at: number | string; updated_at: number | string;
};

const TEAM_COLS = "code, name, member_tab_ids, mission_id, mission_title, status, started_at, ended_at, created_at, updated_at";

function toTeam(row: TeamRow): GmTeam {
  let members: string[] = [];
  try {
    const parsed = JSON.parse(row.member_tab_ids || "[]");
    if (Array.isArray(parsed)) members = parsed.filter((item) => typeof item === "string");
  } catch { members = []; }
  return {
    code: /^\d+$/.test(row.code) ? row.code.padStart(4, "0") : row.code,
    name: row.name, memberTabIds: members,
    missionId: row.mission_id, missionTitle: row.mission_title, status: row.status,
    startedAt: Number(row.started_at) || 0, endedAt: Number(row.ended_at) || 0,
    createdAt: Number(row.created_at) || 0, updatedAt: Number(row.updated_at) || 0,
  };
}

/** 隊伍號碼四位數字：輸入 1 / 01 / 001 / 0001 都查到 0001（舊三位號碼照查到）。 */
async function findTeamRow(codeRaw: string): Promise<TeamRow | null> {
  const sql = await getSql();
  const code = codeRaw.trim();
  const numeric = /^\d+$/.test(code);
  const padded4 = numeric ? code.padStart(4, "0") : code;
  const padded3 = numeric ? code.padStart(3, "0") : code;
  const rows = await sql.query<TeamRow>(
    `select ${TEAM_COLS} from gm_team
     where lower(code) = lower($1) or lower(code) = lower($2) or lower(code) = lower($3)
     order by length(code) desc limit 1`,
    [code, padded4, padded3],
  );
  return rows[0] ?? null;
}

const MemberIds = z.array(z.string().min(1).max(40)).max(12);

function cleanMembers(ids: string[]): string[] {
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
}

export const listTeamsFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }): Promise<GmTeam[]> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const rows = await sql.query<TeamRow>(
      `select ${TEAM_COLS} from gm_team order by created_at asc`,
    );
    return rows.map(toTeam);
  });

export const getTeamFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ code: z.string().regex(/^\d{1,4}$/, "隊伍號碼要係四位數字") }))
  .handler(async ({ data }): Promise<GmTeam | null> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    // 任何四位數字都可以係一隊；未用過嘅號碼回 null，前端顯示空隊伍俾 GM 即刻建立。
    const row = await findTeamRow(data.code);
    return row ? toTeam(row) : null;
  });

export const createTeamFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({
    code: z.string().max(12),
    name: z.string().max(40),
    memberTabIds: MemberIds,
  }))
  .handler(async ({ data }): Promise<GmTeam> => {
    requireGm(data.clerkPin);
    const members = cleanMembers(data.memberTabIds);
    if (members.length === 0) throw new Error("請至少揀一個隊員");
    await ensureAdminDeskTables();
    const sql = await getSql();
    let code = data.code.trim();
    if (code) {
      if (!/^\d{1,4}$/.test(code)) throw new Error("隊伍號碼要係四位數字，例如 0001");
      code = code.padStart(4, "0");
      if (await findTeamRow(code)) throw new Error(`隊伍號碼「${code}」已經有人用`);
    } else {
      const rows = await sql.query<{ code: string }>(`select code from gm_team`);
      const used = new Set(rows.filter((row) => /^\d+$/.test(row.code)).map((row) => Number(row.code)));
      let next = 1;
      while (used.has(next)) next += 1;
      if (next > 9999) throw new Error("隊伍號碼已用完（0001–9999）");
      code = String(next).padStart(4, "0");
    }
    const now = Date.now();
    try {
      await sql.query(
        `insert into gm_team (code, name, member_tab_ids, created_at, updated_at)
         values ($1, $2, $3, $4, $4)`,
        [code, data.name.trim(), JSON.stringify(members), now],
      );
    } catch (error) {
      if (await findTeamRow(code)) throw new Error(`隊伍號碼「${code}」已經有人用`);
      throw error;
    }
    await logAdmin("開隊伍", `${code}${data.name.trim() ? ` ${data.name.trim()}` : ""}（${members.length} 人）`);
    const row = await findTeamRow(code);
    return toTeam(row!);
  });

export const updateTeamFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({
    code: z.string().min(1).max(12),
    name: z.string().max(40),
    memberTabIds: MemberIds,
  }))
  .handler(async ({ data }): Promise<GmTeam> => {
    requireGm(data.clerkPin);
    const members = cleanMembers(data.memberTabIds);
    if (members.length === 0) throw new Error("請至少揀一個隊員");
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const sql = await getSql();
    await sql.query(
      `update gm_team set name = $2, member_tab_ids = $3, updated_at = $4 where code = $1`,
      [existing.code, data.name.trim(), JSON.stringify(members), Date.now()],
    );
    await logAdmin("改隊伍", `${existing.code}（${members.length} 人）`);
    return toTeam((await findTeamRow(existing.code))!);
  });

export const deleteTeamFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ code: z.string().min(1).max(12) }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const sql = await getSql();
    await sql.query(`delete from gm_team where code = $1`, [existing.code]);
    await sql.query(`delete from gm_team_look where team_code = $1`, [existing.code]);
    const team = toTeam(existing);
    if (team.missionId) {
      const { getPartyMissionId, setPartyMissionId } = await import("./mission-db.ts");
      if ((await getPartyMissionId()) === team.missionId) await setPartyMissionId("");
    }
    await logAdmin("刪隊伍", existing.code);
    return { ok: true as const };
  });

/** 全隊休息：同角色卡「休息」一樣，逐隊員回滿生命／能量、壓力清零。 */
export const restTeamFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ code: z.string().min(1).max(12) }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const team = toTeam(existing);
    if (team.memberTabIds.length === 0) throw new Error("這隊還沒有隊員");
    const { restTeamMembers } = await import("./server.ts");
    const rested = await restTeamMembers(team.memberTabIds);
    await logAdmin("全隊休息", `${team.code}；休息 ${rested.filter((r) => r.ok).length}/${rested.length} 人`);
    return { rested };
  });

/** 全隊解鎖：更衣室物品／Theme／特效，一次過俾晒全隊每個人（角色＋主賬號）。 */
export const unlockTeamItemsFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({
    code: z.string().min(1).max(12),
    ids: z.array(z.string().min(1).max(80)).min(1).max(60),
    labels: z.array(z.string().max(60)).max(60).optional(),
  }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const team = toTeam(existing);
    if (team.memberTabIds.length === 0) throw new Error("這隊還沒有隊員");
    const ids = [...new Set(data.ids.map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0) throw new Error("未揀任何物品");
    const { ensureHubLoaded, findHubCharacter, writeHubCharacter } = await import("./hub.ts");
    const { ensureCharacter } = await import("./parse.ts");
    const { downtimeOf } = await import("./upgrade.ts");
    const { savePlaySnapshot } = await import("./play-db.ts");
    const { grantOwnerLook } = await import("./account.ts");
    await ensureHubLoaded();
    const results: { tabId: string; ok: boolean; error?: string }[] = [];
    for (const tabId of team.memberTabIds) {
      try {
        const found = findHubCharacter(tabId);
        if (!found) throw new Error("找不到角色");
        const character = ensureCharacter(found);
        const downtime = downtimeOf(character);
        const unlocked = new Set(downtime.look?.unlocked ?? []);
        const blocked = new Set(downtime.look?.blocked ?? []);
        for (const id of ids) { unlocked.add(id); blocked.delete(id); }
        const at = Date.now();
        const stored = writeHubCharacter(
          { ...character, downtime: { ...downtime, look: { ...downtime.look, unlocked: [...unlocked], blocked: [...blocked] } } },
          "play", at, { replaceCard: true },
        );
        await savePlaySnapshot(stored, at);
        let ownerFailed = false;
        for (const id of ids) {
          try { await grantOwnerLook(character.tabId, id, true); } catch { ownerFailed = true; }
        }
        // Theme 只認主賬號 ledger：主賬號寫唔到就唔算成功，唔好報假成功。
        if (ownerFailed && ids.some((id) => id.startsWith("theme:"))) {
          results.push({ tabId, ok: false, error: "無主賬號，Theme 解鎖唔到" });
        } else {
          results.push({ tabId, ok: true, ...(ownerFailed ? { error: "角色已解鎖，主賬號未同步" } : {}) });
        }
      } catch (error) {
        results.push({ tabId, ok: false, error: error instanceof Error ? error.message : "解鎖失敗" });
      }
    }
    const ok = results.filter((r) => r.ok).length;
    await logAdmin("全隊解鎖", `${team.code}；${(data.labels ?? ids).join("、").slice(0, 180)}；${ok}/${results.length} 人`);
    return { results, count: ids.length };
  });


export type GachaPrize = { id: string; label: string; category: "wardrobe" | "theme" | "fx"; rarity: "N" | "R" | "SR" | "SSR"; src: string; swatch: string[] };


/** 隊伍真餘額：逐隊員成長點／抽獎次數（角色）／優惠券（賬號銀包＋角色舊餘額）。隊伍頁展開區顯示用。 */
export const getTeamRewardsFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ code: z.string().min(1).max(12) }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const team = toTeam(existing);
    const { ensureHubLoaded, findHubCharacter } = await import("./hub.ts");
    const { ensureCharacter } = await import("./parse.ts");
    const { downtimeOf } = await import("./upgrade.ts");
    const { ownerCouponBalance } = await import("./account.ts");
    await ensureHubLoaded();
    const members: { tabId: string; growthPoints: number; gachaDraws: number; couponBalance: number }[] = [];
    for (const tabId of team.memberTabIds) {
      const found = findHubCharacter(tabId);
      const downtime = found ? downtimeOf(ensureCharacter(found)) : null;
      const legacy = downtime?.couponBalance ?? 0;
      const account = await ownerCouponBalance(tabId).catch(() => null);
      members.push({
        tabId,
        growthPoints: downtime?.growthPoints ?? 0,
        gachaDraws: downtime?.gachaDraws ?? 0,
        couponBalance: (account ?? 0) + legacy,
      });
    }
    return { code: team.code, members };
  });

/** GM 派獎：通關成長點＋抽獎次數＋優惠券，俾全隊或指定隊員。抽獎次數同時入玩家賬號抽獎幣，玩家自己抽；優惠券入賬號銀包（同賬號只入一次），無賬號留角色。 */
export const grantTeamRewardsFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({
    code: z.string().min(1).max(12),
    tabId: z.string().max(80).optional(),
    growth: z.number().int().min(-99).max(99).default(0),
    draws: z.number().int().min(-99).max(99).default(0),
    coupons: z.number().int().min(-999).max(999).default(0),
  }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    if (data.growth === 0 && data.draws === 0 && data.coupons === 0) throw new Error("未填成長點、抽獎次數或優惠券");
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const team = toTeam(existing);
    const targets = data.tabId ? team.memberTabIds.filter((id) => id === data.tabId) : team.memberTabIds;
    if (targets.length === 0) throw new Error("這隊還沒有隊員");
    const { ensureHubLoaded, findHubCharacter, writeHubCharacter } = await import("./hub.ts");
    const { ensureCharacter } = await import("./parse.ts");
    const { downtimeOf } = await import("./upgrade.ts");
    const { savePlaySnapshot } = await import("./play-db.ts");
    const { creditOwnerTokens, creditOwnerCoupons, ownerHandleForTab } = await import("./account.ts");
    await ensureHubLoaded();
    const results: { tabId: string; ok: boolean; growthPoints?: number; gachaDraws?: number; couponBalance?: number; error?: string }[] = [];
    const couponCredited = new Set<string>();
    for (const tabId of targets) {
      try {
        const found = findHubCharacter(tabId);
        if (!found) throw new Error("找不到角色");
        const character = ensureCharacter(found);
        const downtime = downtimeOf(character);
        const growthPoints = Math.max(0, (downtime.growthPoints ?? 0) + data.growth);
        const gachaDraws = Math.max(0, (downtime.gachaDraws ?? 0) + data.draws);
        // 優惠券：入賬號銀包（角色舊餘額一併併入、同賬號只入一次）；無賬號先留角色。
        let couponBalance = downtime.couponBalance ?? 0;
        if (data.coupons !== 0) {
          const legacy = downtime.couponBalance ?? 0;
          const handle = await ownerHandleForTab(tabId).catch(() => "");
          if (handle && couponCredited.has(handle)) {
            couponBalance = legacy;
          } else {
            const accountBalance = await creditOwnerCoupons(tabId, legacy + data.coupons).catch(() => null);
            if (handle) couponCredited.add(handle);
            couponBalance = accountBalance === null ? Math.max(0, legacy + data.coupons) : 0;
          }
        }
        const at = Date.now();
        const stored = writeHubCharacter(
          { ...character, downtime: { ...downtime, growthPoints, gachaDraws, couponBalance } },
          "play", at, { replaceCard: true },
        );
        await savePlaySnapshot(stored, at);
        if (data.draws !== 0) await creditOwnerTokens(character.tabId, data.draws);
        results.push({ tabId, ok: true, growthPoints, gachaDraws, couponBalance });
      } catch (error) {
        results.push({ tabId, ok: false, error: error instanceof Error ? error.message : "派不到" });
      }
    }
    await logAdmin("派獎", `${team.code}；成長 ${data.growth >= 0 ? "+" : ""}${data.growth}、抽獎 ${data.draws >= 0 ? "+" : ""}${data.draws}、優惠券 ${data.coupons >= 0 ? "+" : ""}$${data.coupons}；${results.filter((r) => r.ok).length}/${results.length} 人`);
    return { results };
  });

/** GM 抽獎：更衣室／Theme／特效，抽中即解鎖俾全隊或指定隊員。 */
export const drawTeamGachaFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({
    code: z.string().min(1).max(12),
    pool: z.enum(["all", "wardrobe", "theme", "fx"]).default("all"),
    tabId: z.string().max(80).optional(),
  }))
  .handler(async ({ data }): Promise<{ prize: GachaPrize; results: { tabId: string; ok: boolean; error?: string }[] }> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const team = toTeam(existing);
    const targets = data.tabId ? team.memberTabIds.filter((id) => id === data.tabId) : team.memberTabIds;
    if (targets.length === 0) throw new Error("這隊還沒有隊員");
    const { ensureHubLoaded, findHubCharacter, writeHubCharacter } = await import("./hub.ts");
    const { ensureCharacter } = await import("./parse.ts");
    const { downtimeOf } = await import("./upgrade.ts");
    const { savePlaySnapshot } = await import("./play-db.ts");
    const { grantOwnerLook, ownerUnlockedIds, ownerHandleForTab, creditOwnerCoupons } = await import("./account.ts");
    await ensureHubLoaded();
    const owned: Set<string>[] = [];
    for (const tabId of targets) {
      const found = findHubCharacter(tabId);
      const set = new Set(found ? (downtimeOf(ensureCharacter(found)).look?.unlocked ?? []) : []);
      for (const id of await ownerUnlockedIds(tabId)) set.add(id);
      owned.push(set);
    }
    const freshForAll = (id: string) => owned.every((set) => !set.has(id));
    const pools: Record<GachaPrize["category"], Omit<GachaPrize, "rarity">[]> = { wardrobe: [], theme: [], fx: [] };
    if (data.pool === "all" || data.pool === "wardrobe") {
      const { listWardrobeFn, wardrobePath } = await import("./wardrobe.ts");
      const rows = await listWardrobeFn();
      pools.wardrobe = rows
        .filter((row) => row.listed && row.ready && row.kind !== "背景" && row.unlock === "扭蛋")
        .map((row) => ({ id: row.id, label: `${row.kind} · ${row.name}`, category: "wardrobe" as const, src: row.src || wardrobePath(row.id, true, row.updatedAt), swatch: [] }));
    }
    if (data.pool === "all" || data.pool === "theme") {
      pools.theme = [
        { id: "theme:sky", label: "Theme · 晴雨", category: "theme", src: "", swatch: ["#c5d3e2", "#2a5474", "#152433"] },
        { id: "theme:rose", label: "Theme · 夜薔薇", category: "theme", src: "", swatch: ["#e2c2c8", "#8a3048", "#2c141c"] },
        { id: "theme:paper", label: "Theme · 卷宗", category: "theme", src: "", swatch: ["#e6decc", "#3a3530", "#1a1712"] },
      ];
    }
    if (data.pool === "all" || data.pool === "fx") {
      pools.fx = [["rain","下雨"],["snow","雪花"],["ice","冰封"],["wind","大風"],["spot","射燈"],["stars","星星"],["petals","花"],["bolt","雷電"],["cute","可愛"],["mist","薄霧"]]
        .map(([id, label]) => ({ id: `fx:${id}`, label: `特效 · ${label}`, category: "fx" as const, src: "", swatch: [] }))
;
    }
    const available = (Object.keys(pools) as GachaPrize["category"][]).filter((key) => pools[key].length > 0);
    if (available.length === 0) throw new Error("呢個獎池已經抽晒");
    let category = available[0]!;
    if (data.pool === "all" && available.length > 1) {
      const weights: Record<string, number> = { wardrobe: 70, theme: 15, fx: 15 };
      let roll = Math.random() * available.reduce((sum, key) => sum + weights[key]!, 0);
      for (const key of available) { roll -= weights[key]!; if (roll <= 0) { category = key; break; } }
    }
    const bag = pools[category];
    const picked = bag[Math.floor(Math.random() * bag.length)]!;
    const rarityRoll = Math.random() * 100;
    const rarity: GachaPrize["rarity"] = rarityRoll < 3 ? "SSR" : rarityRoll < 12 ? "SR" : rarityRoll < 40 ? "R" : "N";
    const duplicate = owned.every((set) => set.has(picked.id));
    const prize: GachaPrize = duplicate ? { ...picked, rarity, label: `優惠券 $${COUPON_BY_RARITY[rarity]}（重複：${picked.label}）` } : { ...picked, rarity };
    const results: { tabId: string; ok: boolean; error?: string }[] = [];
    const couponCredited = new Set<string>();
    for (const tabId of targets) {
      try {
        const found = findHubCharacter(tabId);
        if (!found) throw new Error("找不到角色");
        const character = ensureCharacter(found);
        const downtime = downtimeOf(character);
        const unlocked = new Set(downtime.look?.unlocked ?? []);
        const blocked = new Set(downtime.look?.blocked ?? []);
        unlocked.add(prize.id); blocked.delete(prize.id);
        // 優惠券入賬號銀包（同賬號只入一次）；角色舊餘額一併併入，無賬號先留角色。
        const legacy = downtime.couponBalance ?? 0;
        const handle = await ownerHandleForTab(tabId);
        const credit = legacy + (duplicate && !(handle && couponCredited.has(handle)) ? COUPON_BY_RARITY[rarity] : 0);
        const accountBalance = credit > 0 ? await creditOwnerCoupons(tabId, credit) : null;
        if (handle && duplicate) couponCredited.add(handle);
        const at = Date.now();
        const stored = writeHubCharacter(
          { ...character, downtime: { ...downtime, couponBalance: accountBalance === null ? legacy + (duplicate ? COUPON_BY_RARITY[rarity] : 0) : 0, look: { ...downtime.look, unlocked: [...unlocked], blocked: [...blocked] } } },
          "play", at, { replaceCard: true },
        );
        await savePlaySnapshot(stored, at);
        try { await grantOwnerLook(character.tabId, prize.id, true); } catch { /* 無主賬號都照解鎖角色 */ }
        results.push({ tabId, ok: true });
      } catch (error) {
        results.push({ tabId, ok: false, error: error instanceof Error ? error.message : "解鎖失敗" });
      }
    }
    await logAdmin("抽獎", `${team.code}；${rarity} ${prize.label}；${results.filter((r) => r.ok).length}/${results.length} 人`);
    return { prize, results };
  });


/** 玩家角色卡抽獎：扣角色抽獎次數，獎品解鎖俾全隊所有人。 */
export const drawCharacterGachaFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({
    tabId: z.string().min(1).max(80),
    pool: z.enum(["all", "wardrobe", "theme", "fx"]).default("all"),
  }))
  .handler(async ({ data, context }): Promise<{ prize: GachaPrize; drawsLeft: number; couponsLeft: number; teamCode: string; results: { tabId: string; ok: boolean }[] }> => {
    const { ownsCharacter } = await import("./account.ts");
    if (!await ownsCharacter(context.userId, data.tabId)) throw new Error("只可以抽自己角色");
    await ensureAdminDeskTables();
    const { ensureHubLoaded, findHubCharacter, writeHubCharacter } = await import("./hub.ts");
    const { ensureCharacter } = await import("./parse.ts");
    const { downtimeOf } = await import("./upgrade.ts");
    const { savePlaySnapshot } = await import("./play-db.ts");
    const { grantOwnerLook, creditOwnerTokens, ownerUnlockedIds, creditOwnerCoupons, ownerCouponBalance } = await import("./account.ts");
    await ensureHubLoaded();
    const me = findHubCharacter(data.tabId);
    if (!me) throw new Error("找不到角色");
    const myDowntime = downtimeOf(ensureCharacter(me));
    if ((myDowntime.gachaDraws ?? 0) < 1) throw new Error("沒有抽獎次數");
    const sql = await getSql();
    const teamRows = await sql.query<{ code: string; member_tab_ids: string }>(`select code, member_tab_ids from gm_team order by updated_at desc`);
    let teamCode = "";
    let members = [data.tabId];
    for (const row of teamRows) {
      try {
        const ids = JSON.parse(row.member_tab_ids) as string[];
        if (ids.includes(data.tabId)) { teamCode = row.code; members = ids; break; }
      } catch { /* skip */ }
    }
    const owned: Set<string>[] = [];
    for (const tabId of members) {
      const found = findHubCharacter(tabId);
      const set = new Set(found ? (downtimeOf(ensureCharacter(found)).look?.unlocked ?? []) : []);
      for (const id of await ownerUnlockedIds(tabId)) set.add(id);
      owned.push(set);
    }
    const missingSomewhere = (id: string) => owned.some((set) => !set.has(id));
    const pools: Record<GachaPrize["category"], Omit<GachaPrize, "rarity">[]> = { wardrobe: [], theme: [], fx: [] };
    if (data.pool === "all" || data.pool === "wardrobe") {
      const { listWardrobeFn, wardrobePath } = await import("./wardrobe.ts");
      pools.wardrobe = (await listWardrobeFn())
        .filter((row) => row.listed && row.ready && row.kind !== "背景" && row.unlock === "扭蛋")
        .map((row) => ({ id: row.id, label: `${row.kind} · ${row.name}`, category: "wardrobe" as const, src: row.src || wardrobePath(row.id, true, row.updatedAt), swatch: [] }));
    }
    if (data.pool === "all" || data.pool === "theme") {
      pools.theme = [
        { id: "theme:sky", label: "Theme · 晴雨", category: "theme", src: "", swatch: ["#c5d3e2", "#2a5474", "#152433"] },
        { id: "theme:rose", label: "Theme · 夜薔薇", category: "theme", src: "", swatch: ["#e2c2c8", "#8a3048", "#2c141c"] },
        { id: "theme:paper", label: "Theme · 卷宗", category: "theme", src: "", swatch: ["#e6decc", "#3a3530", "#1a1712"] },
      ];
    }
    if (data.pool === "all" || data.pool === "fx") {
      pools.fx = [["rain","下雨"],["snow","雪花"],["ice","冰封"],["wind","大風"],["spot","射燈"],["stars","星星"],["petals","花"],["bolt","雷電"],["cute","可愛"],["mist","薄霧"]]
        .map(([id, label]) => ({ id: `fx:${id}`, label: `特效 · ${label}`, category: "fx" as const, src: "", swatch: [] }))
;
    }
    const available = (Object.keys(pools) as GachaPrize["category"][]).filter((key) => pools[key].length > 0);
    if (available.length === 0) throw new Error("呢個獎池已經抽晒");
    let category = available[0]!;
    if (data.pool === "all" && available.length > 1) {
      const weights: Record<string, number> = { wardrobe: 70, theme: 15, fx: 15 };
      let roll = Math.random() * available.reduce((sum, key) => sum + weights[key]!, 0);
      for (const key of available) { roll -= weights[key]!; if (roll <= 0) { category = key; break; } }
    }
    const bag = pools[category];
    const picked = bag[Math.floor(Math.random() * bag.length)]!;
    const rarityRoll = Math.random() * 100;
    const rarity: GachaPrize["rarity"] = rarityRoll < 3 ? "SSR" : rarityRoll < 12 ? "SR" : rarityRoll < 40 ? "R" : "N";
    const duplicate = owned.every((set) => set.has(picked.id));
    const prize: GachaPrize = duplicate ? { ...picked, rarity, label: `優惠券 $${COUPON_BY_RARITY[rarity]}（重複：${picked.label}）` } : { ...picked, rarity };
    const results: { tabId: string; ok: boolean }[] = [];
    let drawsLeft = (myDowntime.gachaDraws ?? 0) - 1;
    for (const tabId of members) {
      try {
        const found = findHubCharacter(tabId);
        if (!found) throw new Error("找不到角色");
        const character = ensureCharacter(found);
        const downtime = downtimeOf(character);
        const unlocked = new Set(downtime.look?.unlocked ?? []);
        const blocked = new Set(downtime.look?.blocked ?? []);
        unlocked.add(prize.id); blocked.delete(prize.id);
        const nextDowntime = { ...downtime, look: { ...downtime.look, unlocked: [...unlocked], blocked: [...blocked] } };
        if (tabId === data.tabId) { nextDowntime.gachaDraws = drawsLeft; nextDowntime.couponBalance = 0; }
        const at = Date.now();
        const stored = writeHubCharacter({ ...character, downtime: nextDowntime }, "play", at, { replaceCard: true });
        await savePlaySnapshot(stored, at);
        try { await grantOwnerLook(character.tabId, prize.id, true); } catch { /* 無主賬號都照解鎖角色 */ }
        results.push({ tabId, ok: true });
      } catch { results.push({ tabId, ok: false }); }
    }
    if (!results.find((r) => r.tabId === data.tabId)?.ok) throw new Error("抽獎失敗，次數未扣");
    // 優惠券入抽獎者賬號銀包，角色舊餘額一併併入；無賬號先留角色。
    const legacy = myDowntime.couponBalance ?? 0;
    const credit = legacy + (duplicate ? COUPON_BY_RARITY[rarity] : 0);
    let couponsLeft = credit > 0 ? await creditOwnerCoupons(data.tabId, credit) : await ownerCouponBalance(data.tabId);
    if (couponsLeft === null) {
      couponsLeft = legacy + (duplicate ? COUPON_BY_RARITY[rarity] : 0);
      const meNow = findHubCharacter(data.tabId);
      if (meNow) {
        const character = ensureCharacter(meNow);
        const downtime = downtimeOf(character);
        const at = Date.now();
        const stored = writeHubCharacter({ ...character, downtime: { ...downtime, couponBalance: couponsLeft } }, "play", at, { replaceCard: true });
        await savePlaySnapshot(stored, at);
      }
    }
    try { await creditOwnerTokens(data.tabId, -1); } catch { /* 賬號幣同步失敗唔影響角色次數 */ }
    await logAdmin("玩家抽獎", `${data.tabId}；${rarity} ${prize.label}；全隊 ${results.filter((r) => r.ok).length}/${results.length} 人`);
    return { prize, drawsLeft, couponsLeft, teamCode, results };
  });


/** 優惠券兌換：按件定價（N $10／R $20／SR $50／SSR $100）扣券，解鎖俾全隊。 */
export const redeemCouponFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ tabId: z.string().min(1).max(80), prizeId: z.string().min(1).max(80), label: z.string().max(80).default("") }))
  .handler(async ({ data, context }) => {
    await ensureAdminDeskTables();
    const { ensureHubLoaded, findHubCharacter, writeHubCharacter } = await import("./hub.ts");
    const { ensureCharacter } = await import("./parse.ts");
    const { downtimeOf } = await import("./upgrade.ts");
    const { savePlaySnapshot } = await import("./play-db.ts");
    const { grantOwnerLook, ownerUnlockedIds, spendOwnerCoupons, ownerCouponBalance, ownsCharacter } = await import("./account.ts");
    if (!await ownsCharacter(context.userId, data.tabId)) throw new Error("只可以兌換自己角色");
    await ensureHubLoaded();
    const me = findHubCharacter(data.tabId);
    if (!me) throw new Error("找不到角色");
    const price = couponPriceFor(data.prizeId).price;
    const legacy = downtimeOf(ensureCharacter(me)).couponBalance ?? 0;
    const accountBalance = await ownerCouponBalance(data.tabId);
    if ((accountBalance ?? 0) + legacy < price) throw new Error(`優惠券唔夠，呢樣要 $${price}，賬號得 $${(accountBalance ?? 0) + legacy}`);
    const validTheme = ["theme:sky", "theme:rose", "theme:paper"].includes(data.prizeId);
    const validFx = ["rain","snow","ice","wind","spot","stars","petals","bolt","cute","mist"].some((id) => data.prizeId === `fx:${id}`);
    if (!validTheme && !validFx) {
      const { listWardrobeFn } = await import("./wardrobe.ts");
      const row = (await listWardrobeFn()).find((item) => item.id === data.prizeId);
      if (!row || !row.listed || !row.ready || row.kind === "背景" || row.unlock !== "扭蛋") throw new Error("呢樣兌換唔到");
    }
    const sql = await getSql();
    const teamRows = await sql.query<{ code: string; member_tab_ids: string }>(`select code, member_tab_ids from gm_team order by updated_at desc`);
    let members = [data.tabId];
    for (const row of teamRows) {
      try { const ids = JSON.parse(row.member_tab_ids) as string[]; if (ids.includes(data.tabId)) { members = ids; break; } } catch { /* skip */ }
    }
    let alreadyAll = true;
    for (const tabId of members) {
      const found = findHubCharacter(tabId);
      const has = (found ? (downtimeOf(ensureCharacter(found)).look?.unlocked ?? []).includes(data.prizeId) : false)
        || (await ownerUnlockedIds(tabId)).has(data.prizeId);
      if (!has) { alreadyAll = false; break; }
    }
    if (alreadyAll) throw new Error("全隊已經解鎖咗呢樣，唔使再換");
    let couponsLeft = (accountBalance ?? 0) + legacy - price;
    const results: { tabId: string; ok: boolean }[] = [];
    for (const tabId of members) {
      try {
        const found = findHubCharacter(tabId);
        if (!found) throw new Error("找不到角色");
        const character = ensureCharacter(found);
        const downtime = downtimeOf(character);
        const unlocked = new Set(downtime.look?.unlocked ?? []);
        const blocked = new Set(downtime.look?.blocked ?? []);
        unlocked.add(data.prizeId); blocked.delete(data.prizeId);
        const next = { ...downtime, look: { ...downtime.look, unlocked: [...unlocked], blocked: [...blocked] } };
        if (tabId === data.tabId) next.couponBalance = accountBalance === null ? couponsLeft : 0;
        const at = Date.now();
        const stored = writeHubCharacter({ ...character, downtime: next }, "play", at, { replaceCard: true });
        await savePlaySnapshot(stored, at);
        try { await grantOwnerLook(character.tabId, data.prizeId, true); } catch { /* ignore */ }
        results.push({ tabId, ok: true });
      } catch { results.push({ tabId, ok: false }); }
    }
    if (!results.find((r) => r.tabId === data.tabId)?.ok) throw new Error("兌換失敗，優惠券未扣");
    // 解鎖成功先扣賬號優惠券（連角色舊餘額併入）。
    if (accountBalance !== null) couponsLeft = await spendOwnerCoupons(data.tabId, price, legacy) ?? couponsLeft;
    await logAdmin("優惠券兌換", `${data.tabId}；$${price} ${data.label || data.prizeId}；全隊 ${results.filter((r) => r.ok).length}/${results.length} 人`);
    return { couponsLeft, price, results };
  });

/** 舊名相容。 */
export const redeemChoiceTokenFn = redeemCouponFn;

/** 任務開始：set 隊伍任務＋進行中、寫 party_current_mission（玩家畫面讀呢個）、全隊自動休息。 */
export const startTeamMissionFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({
    code: z.string().min(1).max(12),
    missionId: z.string().min(1).max(40),
  }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const team = toTeam(existing);
    if (team.memberTabIds.length === 0) throw new Error("這隊還沒有隊員");
    const { listMissions, setPartyMissionId } = await import("./mission-db.ts");
    const mission = (await listMissions()).find((item) => item.id === data.missionId);
    if (!mission) throw new Error("找不到這個模組");
    const title = mission.title.trim() || "未命名模組";
    const now = Date.now();
    const sql = await getSql();
    await sql.query(
      `update gm_team set mission_id = $2, mission_title = $3, status = '進行中',
         started_at = $4, ended_at = 0, updated_at = $4 where code = $1`,
      [existing.code, mission.id, title, now],
    );
    await setPartyMissionId(mission.id);
    const { restTeamMembers } = await import("./server.ts");
    const rested = await restTeamMembers(team.memberTabIds, true);
    await logAdmin("開始模組", `${team.code} → ${title}；休息 ${rested.filter((r) => r.ok).length}/${rested.length} 人`);
    return { team: toTeam((await findTeamRow(team.code))!), rested };
  });

export const endTeamMissionFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ code: z.string().min(1).max(12) }))
  .handler(async ({ data }) => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const existing = await findTeamRow(data.code);
    if (!existing) throw new Error("找不到這隊");
    const team = toTeam(existing);
    const now = Date.now();
    const sql = await getSql();
    await sql.query(
      `update gm_team set status = '完成', ended_at = $2, updated_at = $2 where code = $1`,
      [existing.code, now],
    );
    const { getPartyMissionId, setPartyMissionId } = await import("./mission-db.ts");
    if (team.missionId && (await getPartyMissionId()) === team.missionId) {
      await setPartyMissionId("");
    }
    await logAdmin("結束模組", `${team.code} → ${team.missionTitle || team.missionId}`);
    return { team: toTeam((await findTeamRow(team.code))!) };
  });


// ── GM 強制場景背景＋特效（按隊伍存，暫時取代全隊角色卡，唔郁玩家自己設定） ──
// 加隊員自動生效、離隊自動還原、刪隊自動清除；直到 GM 停為止，冇到期。

export type ForcedLook = { bgSrc: string; bgLabel: string; fx: string; teamCode: string; appliedAt: number };

const FX_IDS = ["rain", "snow", "ice", "wind", "spot", "stars", "petals", "bolt", "cute", "mist"];

type LookRow = { team_code: string; bg_src: string; bg_label: string; fx: string; applied_at: number | string };
const toLook = (row: LookRow): ForcedLook => ({
  bgSrc: row.bg_src, bgLabel: row.bg_label, fx: row.fx,
  teamCode: row.team_code, appliedAt: Number(row.applied_at) || 0,
});

async function teamOrThrow(code: string) {
  const row = await findTeamRow(code);
  if (!row) throw new Error("查不到呢隊");
  // look 以 DB 實際存嘅 code 為 key（舊三位號碼唔好同顯示嘅四位對唔上）
  return { ...toTeam(row), rawCode: row.code };
}

/** 到訪解鎖：GM 強制背景／跟播放中場景，全隊去過嗰個地點，之後自己揀得返。 */
async function unlockBackgrounds(tabIds: string[], bgSrc: string, bgLabel: string) {
  const src = String(bgSrc ?? "").trim();
  if (!src || tabIds.length === 0 || isSeriesBaseSrc(src)) return;
  const sql = await getSql();
  for (const tabId of tabIds) {
    await sql.query(
      `insert into character_bg_unlock (tab_id, bg_src, bg_label, unlocked_at)
       values ($1, $2, $3, $4) on conflict (tab_id, bg_src) do update set bg_label = case
         when character_bg_unlock.bg_label in ('', '跟播放中場景') then excluded.bg_label
         else character_bg_unlock.bg_label end`,
      [tabId, src, String(bgLabel ?? "").slice(0, 60), Date.now()],
    );
  }
}

export type BgUnlock = { src: string; label: string; at: number };

export const getBgUnlocksFn = createServerFn({ method: "POST" })
  .validator(z.object({ tabId: z.string().min(1).max(40) }))
  .handler(async ({ data }): Promise<BgUnlock[]> => {
    try {
      await ensureAdminDeskTables();
      const sql = await getSql();
      const { accountTabIds } = await import("./account.ts");
      const ids = await accountTabIds(data.tabId);
      const rows = await sql.query<{ bg_src: string; bg_label: string; unlocked_at: number | string }>(
        `select bg_src, bg_label, unlocked_at from character_bg_unlock where lower(tab_id) = any($1) order by unlocked_at asc`,
        [ids],
      );
      const seen = new Set<string>();
      return rows.filter((row) => !isSeriesBaseSrc(row.bg_src) && !seen.has(row.bg_src) && seen.add(row.bg_src))
        .map((row) => ({ src: row.bg_src, label: row.bg_label, at: Number(row.unlocked_at) || 0 }));
    } catch {
      return [];
    }
  });

export const getTeamForcedLookFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ code: z.string().regex(/^\d{1,4}$/) }))
  .handler(async ({ data }): Promise<{ look: ForcedLook | null; count: number }> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const team = await teamOrThrow(data.code);
    const sql = await getSql();
    const rows = await sql.query<LookRow>(
      `select team_code, bg_src, bg_label, fx, applied_at from gm_team_look where team_code = $1`,
      [team.rawCode],
    );
    const row = rows[0];
    const look = row && (row.bg_src || row.fx) ? toLook(row) : null;
    return { look, count: look ? team.memberTabIds.length : 0 };
  });

export const applyTeamForcedLookFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({
    code: z.string().regex(/^\d{1,4}$/),
    bgSrc: z.string().max(300).optional(),
    bgLabel: z.string().max(60).optional(),
    fx: z.string().max(20).optional(),
  }))
  .handler(async ({ data }): Promise<{ count: number }> => {
    requireGm(data.clerkPin);
    if (data.bgSrc === undefined && data.fx === undefined) throw new Error("未揀背景或特效");
    if (data.fx !== undefined && data.fx !== "" && !FX_IDS.includes(data.fx)) throw new Error("特效唔正確");
    if (data.bgSrc && !/^(\/api\/party-backdrop\/|\/api\/wardrobe\/|\/scenes\/districts\/|https:\/\/)/.test(data.bgSrc)) throw new Error("背景圖唔正確");
    await ensureAdminDeskTables();
    const team = await teamOrThrow(data.code);
    if (team.memberTabIds.length === 0) throw new Error("呢隊仲未有隊員");
    const sql = await getSql();
    await sql.query(
      `insert into gm_team_look (team_code, bg_src, bg_label, fx, applied_at)
       values ($1, $2, $3, $4, $5)
       on conflict (team_code) do update set
         bg_src = case when $6 then excluded.bg_src else gm_team_look.bg_src end,
         bg_label = case when $6 then excluded.bg_label else gm_team_look.bg_label end,
         fx = case when $7 then excluded.fx else gm_team_look.fx end,
         applied_at = excluded.applied_at`,
      [team.rawCode, data.bgSrc ?? "", data.bgLabel ?? "", data.fx ?? "", Date.now(),
       data.bgSrc !== undefined, data.fx !== undefined],
    );
    if (data.bgSrc) { try { await unlockBackgrounds(team.memberTabIds, data.bgSrc, data.bgLabel ?? ""); } catch { /* 讀卡時補解鎖 */ } }
    await logAdmin("強制場景", `隊伍 ${team.code}（${team.memberTabIds.length} 人）${data.bgSrc !== undefined ? `背景：${data.bgLabel || data.bgSrc || "清除"}` : ""}${data.fx !== undefined ? ` 特效：${data.fx || "清除"}` : ""}`);
    return { count: team.memberTabIds.length };
  });

export const clearTeamForcedLookFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({
    code: z.string().regex(/^\d{1,4}$/),
    part: z.enum(["bg", "fx", "all"]),
  }))
  .handler(async ({ data }): Promise<{ count: number }> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const team = await teamOrThrow(data.code);
    const sql = await getSql();
    if (data.part === "all") {
      await sql.query(`delete from gm_team_look where team_code = $1`, [team.rawCode]);
    } else if (data.part === "bg") {
      await sql.query(`update gm_team_look set bg_src = '', bg_label = '' where team_code = $1`, [team.rawCode]);
      await sql.query(`delete from gm_team_look where team_code = $1 and bg_src = '' and fx = ''`, [team.rawCode]);
    } else {
      await sql.query(`update gm_team_look set fx = '' where team_code = $1`, [team.rawCode]);
      await sql.query(`delete from gm_team_look where team_code = $1 and bg_src = '' and fx = ''`, [team.rawCode]);
    }
    await logAdmin("還原場景", `隊伍 ${team.code} 清除${data.part === "all" ? "背景＋特效" : data.part === "bg" ? "背景" : "特效"}`);
    return { count: team.memberTabIds.length };
  });

/** 角色卡讀取：所屬隊伍嘅 GM 強制背景／特效（多隊取最新套用）。玩家設定唔受影響。 */
export const getForcedLookFn = createServerFn({ method: "POST" })
  .validator(z.object({ tabId: z.string().min(1).max(40) }))
  .handler(async ({ data }): Promise<ForcedLook | null> => {
    try {
      await ensureAdminDeskTables();
      const sql = await getSql();
      const rows = await sql.query<LookRow>(
        `select l.team_code, l.bg_src, l.bg_label, l.fx, l.applied_at
         from gm_team_look l join gm_team t on t.code = l.team_code
         where t.member_tab_ids like $1 escape '\' 
         order by l.applied_at desc`,
        [`%"${data.tabId.replace(/[\\%_]/g, (ch) => `\\${ch}`)}"%`],
      );
      const row = rows.find((item) => item.bg_src || item.fx);
      if (row?.bg_src) await unlockBackgrounds([data.tabId], row.bg_src, row.bg_label);
      return row ? toLook(row) : null;
    } catch {
      return null;
    }
  });


// 開卡密碼：後臺一次生成 6 組，每組用一次。重新生成會作廢未用舊碼。
export type CreationCode = { code: string; usedAt: number; createdAt: number };

function makeCreationCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const raw = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export const listCreationCodesFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }): Promise<CreationCode[]> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const rows = await sql.query<{ code: string; used_at: number | string; created_at: number | string }>(
      `select code, used_at, created_at from creation_code order by created_at asc, code asc`,
    );
    return rows.map((r) => ({ code: r.code, usedAt: Number(r.used_at) || 0, createdAt: Number(r.created_at) || 0 }));
  });

export const generateCreationCodesFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }): Promise<CreationCode[]> => {
    requireGm(data.clerkPin);
    await ensureAdminDeskTables();
    const sql = await getSql();
    const codes = new Set<string>();
    while (codes.size < 6) codes.add(makeCreationCode());
    const now = Date.now();
    const list = [...codes];
    await sql.query(
      `with cleared as (delete from creation_code returning code)
       insert into creation_code (code, used_at, created_at)
       select unnest($1::text[]), 0, $2`,
      [list, now],
    );
    await logAdmin("生成開卡密碼", "6 組");
    return [...codes].map((code) => ({ code, usedAt: 0, createdAt: now }));
  });

const redeemAttempts = new Map<string, { n: number; until: number }>();

export async function redeemCreationCode(raw: string) {
  const nowMs = Date.now();
  const attempt = redeemAttempts.get("all");
  if (attempt && attempt.until > nowMs && attempt.n >= 30) throw new Error("試得太多次，請稍後再試");
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) throw new Error("開卡密碼格式不對");
  await ensureAdminDeskTables();
  const sql = await getSql();
  const rows = await sql.query<{ code: string }>(
    `update creation_code set used_at = $2 where code = $1 and used_at = 0 returning code`,
    [code, Date.now()],
  );
  if (!rows[0]) {
    const prev = redeemAttempts.get("all");
    redeemAttempts.set("all", { n: prev && prev.until > nowMs ? prev.n + 1 : 1, until: nowMs + 60_000 });
    throw new Error("開卡密碼不正確或已用過，請向 GM 索取新密碼");
  }
  return { ok: true as const };
}
