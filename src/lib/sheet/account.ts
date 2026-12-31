import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
import { authMiddleware } from "../auth/middleware.ts";
import { ensureHubLoaded, listHubCharacters } from "./hub.ts";
import { sessionMiddleware } from "./session.ts";
import { emptyLedger, normalizeLedger, type PlayerLedger } from "../player-ledger.ts";
import { COUPON_BY_RARITY } from "@/lib/gacha-coupon";
import { starterSuitId } from "@/lib/starter-suit";
import { listGachaPrizes } from "./wardrobe.ts";
import { HP_FIGURES, figureKept } from "./figures.ts";
import { readGameRules } from "./rules.ts";
import { ADMIN_PIN } from "../admin-gate.ts";
import { sendResetCode } from "../mail.ts";
import { logAdmin } from "./admin-desks.ts";

export type AccountView = {
  userId: string;
  handle: string;
  display: string;
  email: string;
  whatsapp: string;
  birthday: string;
  ledger: PlayerLedger;
  owned: string[];
};

export function folderKey(tabId: string) {
  const raw = tabId.trim().toLowerCase();
  const match = raw.match(/^(.*?)[-_ ]+\d+$/);
  return (match?.[1] || raw).trim();
}

export function cleanHandle(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 16);
}

export function cleanBirthday(value: string | undefined) {
  const match = (value ?? "").trim().match(/^(?:\d{4}-)?(\d{1,2})-(\d{1,2})$/);
  if (!match) return "";
  const month = Number(match[1]);
  const day = Number(match[2]);
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (!max || day < 1 || day > max) return "";
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function showBirthday(value: string) {
  const match = value.match(/(\d{2})-(\d{2})$/);
  if (!match) return "";
  return `${Number(match[1])}月${Number(match[2])}日`;
}

export function validHandle(value: string) {
  return /^[a-z][a-z0-9]{1,15}$/.test(value);
}

function digitsOf(value: string) {
  return value.replace(/\D/g, "");
}

function normalizeAnswer(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

async function emailOfLogin(login: string) {
  const text = login.trim();
  await ensureAccountTables();
  const sql = await getSql();
  await sql.query(`alter table player_profile add column if not exists disabled integer not null default 0`);
  if (text.includes("@")) {
    const email = text.toLowerCase();
    const rows = await sql.query<{ disabled: number | string | null }>(
      `select coalesce(disabled, 0) as disabled from player_profile where lower(email) = $1 limit 1`,
      [email],
    );
    if (rows[0] && Number(rows[0].disabled) === 1) throw new Error("這個帳號已被停用，請聯絡 GM");
    return email;
  }
  const handle = cleanHandle(text);
  if (!validHandle(handle)) throw new Error("找不到這個用戶ID");
  const rows = await sql.query<{ email: string; disabled: number | string | null }>(
    `select email, coalesce(disabled, 0) as disabled from player_profile where handle = $1`,
    [handle],
  );
  if (rows[0] && Number(rows[0].disabled) === 1) throw new Error("這個帳號已被停用，請聯絡 GM");
  const email = rows[0]?.email?.trim().toLowerCase() ?? "";
  if (email) return email;
  throw new Error("找不到這個用戶ID");
}

async function setCredentialPassword(email: string, password: string) {
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) throw new Error("密碼至少 8 位，要有英文字和數字");
  const sql = await getSql();
  const users = await sql.query<{ id: string }>(`select id from "user" where lower(email) = $1 limit 1`, [email]);
  const userId = users[0]?.id;
  if (!userId) throw new Error("找不到這個電郵");
  const { hashPassword } = await import("better-auth/crypto");
  const hash = await hashPassword(password);
  await sql.query(
    `update "account" set "password" = $1, "updatedAt" = now() where "userId" = $2 and "providerId" = 'credential'`,
    [hash, userId],
  );
}

function ledgerOf(raw: string): PlayerLedger {
  try {
    return normalizeLedger(JSON.parse(raw));
  } catch {
    return emptyLedger();
  }
}

function shownHandle(display: string, handle: string) {
  const text = display.trim();
  if (text && cleanHandle(text) === handle) return text;
  return handle;
}

async function ensureAccountTables() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists player_profile (
      user_id text primary key,
      handle text not null unique,
      email text not null default '',
      ledger text not null default ''
    )`,
  );
  await sql.query(
    `create table if not exists character_owner (
      tab_id text primary key,
      handle text not null default ''
    )`,
  );
  await sql.query(`alter table player_profile add column if not exists display_handle text not null default ''`);
  await sql.query(`alter table player_profile add column if not exists whatsapp text not null default ''`);
  await sql.query(`alter table player_profile add column if not exists birthday text not null default ''`);
  await sql.query(`alter table player_profile add column if not exists recovery text not null default ''`);
  await sql.query(`alter table player_profile add column if not exists recovery_q text not null default ''`);
  await sql.query(`alter table player_profile add column if not exists recovery_a text not null default ''`);
  await sql.query(
    `create table if not exists password_reset (
      email text primary key,
      code text not null,
      expires bigint not null
    )`,
  );
  await sql.query(
    `create table if not exists player_mail (
      id text primary key,
      to_handle text not null,
      title text not null,
      body text not null,
      at bigint not null,
      seen integer not null default 0
    )`,
  );
}

async function readProfile(userId: string) {
  await ensureAccountTables();
  const sql = await getSql();
  const rows = await sql.query<{
    user_id: string;
    handle: string;
    email: string;
    ledger: string;
    display_handle: string;
    whatsapp: string;
    birthday: string;
  }>(
    `select user_id, handle, email, ledger, display_handle, whatsapp, birthday from player_profile where user_id = $1`,
    [userId],
  );
  return rows[0] ?? null;
}

async function grants() {
  await ensureAccountTables();
  const sql = await getSql();
  const rows = await sql.query<{ tab_id: string; handle: string }>(`select tab_id, handle from character_owner`);
  const map = new Map<string, string>();
  for (const row of rows) {
    map.set(row.tab_id.trim().toLowerCase(), cleanHandle(row.handle));
  }
  return map;
}

export async function ownsCharacter(userId: string, tabId: string) {
  if (!userId || !tabId) return false;
  const profile = await readProfile(userId);
  if (!profile || !validHandle(profile.handle)) return false;
  const assigned = (await grants()).get(tabId.trim().toLowerCase());
  const owner = assigned === undefined ? folderKey(tabId) : assigned;
  return Boolean(owner) && owner === profile.handle;
}

async function ownedIds(handle: string) {
  await ensureHubLoaded();
  const assigned = await grants();
  return listHubCharacters()
    .filter((character) => {
      const id = character.tabId.trim().toLowerCase();
      const owner = assigned.has(id) ? assigned.get(id) : folderKey(character.tabId);
      return owner === handle;
    })
    .map((character) => character.tabId.trim().toLowerCase());
}

function sheetPrefix(handle: string, display: string, ids: string[]) {
  for (const id of ids) {
    const match = id.trim().match(/^(.*?)[-_ ]+\d+$/);
    if (match && cleanHandle(match[1]) === handle) return match[1];
  }
  const shown = display.trim();
  if (shown && cleanHandle(shown) === handle) return shown;
  return handle.charAt(0).toUpperCase() + handle.slice(1);
}

export function nextSheetId(handle: string, display: string, ids: string[]) {
  let max = 0;
  for (const id of ids) {
    const match = id.trim().match(/^(.*?)[-_ ]+(\d+)$/);
    if (!match || cleanHandle(match[1]) !== handle) continue;
    max = Math.max(max, Number(match[2]) || 0);
  }
  return `${sheetPrefix(handle, display, ids)}-${String(max + 1).padStart(2, "0")}`;
}

export const nextSheetFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }) => {
    const profile = await readProfile(context.userId);
    if (!profile || !validHandle(profile.handle)) throw new Error("先選定用戶ID");
    await ensureHubLoaded();
    const ids = listHubCharacters().map((character) => character.tabId);
    return { sheet: nextSheetId(profile.handle, profile.display_handle, ids), handle: profile.handle };
  });

export const claimOwnSheetFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const profile = await readProfile(context.userId);
    if (!profile || !validHandle(profile.handle)) throw new Error("先選定用戶ID");
    if (folderKey(data.id) !== profile.handle) throw new Error("這個用戶ID不是你的帳號");
    await ensureAccountTables();
    const sql = await getSql();
    await sql.query(
      `insert into character_owner (tab_id, handle) values ($1, $2)
       on conflict (tab_id) do update set handle = excluded.handle`,
      [data.id.trim().toLowerCase(), profile.handle],
    );
    return { ok: true as const, sheet: data.id.trim() };
  });

export const getAccountFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }): Promise<AccountView | null> => {
    if (!context.userId) return null;
    const profile = await readProfile(context.userId);
    if (!profile) {
      return { userId: context.userId, handle: "", display: "", email: context.email || "", whatsapp: "", birthday: "", ledger: emptyLedger(), owned: [] };
    }
    const handle = validHandle(profile.handle) ? profile.handle : "";
    return {
      userId: context.userId,
      handle,
      display: handle ? shownHandle(profile.display_handle, handle) : "",
      email: profile.email || context.email || "",
      whatsapp: profile.whatsapp || "",
      birthday: profile.birthday || "",
      ledger: await (async () => {
        const ledger = ledgerOf(profile.ledger);
        if (handle) {
          const ids = await ownedIds(handle);
          if (ids[0]) ledger.looks = [...await ownerUnlockedIds(ids[0])];
        }
        return ledger;
      })(),
      owned: handle ? await ownedIds(handle) : [],
    };
  });

export const setHandleFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      handle: z.string().min(2).max(16),
      email: z.string().email().max(120),
      whatsapp: z.string().max(24).optional(),
      birthday: z.string().max(10).optional(),
      recovery: z.enum(["phone", "question", ""]).optional(),
      question: z.string().max(40).optional(),
      answer: z.string().max(40).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const handle = cleanHandle(data.handle);
    if (!validHandle(handle)) throw new Error("用戶ID要 2 到 16 位，英文字開頭");
    const display = shownHandle(data.handle, handle);
    const whatsapp = (data.whatsapp ?? "").trim().slice(0, 24);
    const birthday = cleanBirthday(data.birthday);
    const recovery = data.recovery === "phone" || data.recovery === "question" ? data.recovery : "";
    if ((recovery === "phone" || whatsapp) && whatsapp.replace(/\D/g, "").length < 6) throw new Error("請填電話號碼");
    let question = "";
    let answerHash = "";
    if (recovery === "question") {
      question = data.question?.trim().slice(0, 40) || "";
      const answer = normalizeAnswer(data.answer || "");
      if (question.length < 2 || answer.length < 2) throw new Error("請填安全問題和答案，至少 2 個字");
      const { hashPassword } = await import("better-auth/crypto");
      answerHash = await hashPassword(answer);
    }
    await ensureAccountTables();
    const sql = await getSql();
    const taken = await sql.query<{ user_id: string }>(
      `select user_id from player_profile where handle = $1 and user_id <> $2`,
      [handle, context.userId],
    );
    if (taken.length) throw new Error("這個用戶ID已經有人用");
    const email = data.email.trim().toLowerCase();
    await sql.query(
      `insert into player_profile (user_id, handle, email, ledger, display_handle, whatsapp, birthday, recovery, recovery_q, recovery_a)
       values ($1, $2, $3, '', $4, $5, $6, $7, $8, $9)
       on conflict (user_id) do update set handle = excluded.handle, email = excluded.email, display_handle = excluded.display_handle, whatsapp = excluded.whatsapp, birthday = excluded.birthday,
         recovery = case when excluded.recovery = '' then player_profile.recovery else excluded.recovery end,
         recovery_q = case when excluded.recovery = '' then player_profile.recovery_q when excluded.recovery = 'phone' then '' else excluded.recovery_q end,
         recovery_a = case when excluded.recovery = '' then player_profile.recovery_a when excluded.recovery = 'phone' then '' else excluded.recovery_a end`,
      [context.userId, handle, email, display, whatsapp, birthday, recovery, question, answerHash],
    );
    return { handle, display };
  });

export const resolveLoginFn = createServerFn({ method: "POST" })
  .validator(z.object({ login: z.string().min(1).max(80) }))
  .handler(async ({ data }) => ({ email: await emailOfLogin(data.login) }));

export const lookupRecoveryFn = createServerFn({ method: "POST" })
  .validator(z.object({ login: z.string().min(1).max(120) }))
  .handler(async ({ data }) => {
    const email = await emailOfLogin(data.login);
    await ensureAccountTables();
    const sql = await getSql();
    const rows = await sql.query<{ recovery: string; recovery_q: string; whatsapp: string }>(
      `select recovery, recovery_q, whatsapp from player_profile where lower(email) = $1 limit 1`,
      [email],
    );
    const row = rows[0];
    const phone = row?.recovery === "phone" && digitsOf(row.whatsapp).length >= 6;
    const question = row?.recovery === "question" ? row.recovery_q.trim() : "";
    return {
      email,
      method: phone ? ("phone" as const) : question ? ("question" as const) : ("admin" as const),
      question,
    };
  });

export const resetByRecoveryFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      email: z.string().email().max(120),
      password: z.string().min(8).max(72),
      phone: z.string().max(24).optional(),
      answer: z.string().max(40).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    await ensureAccountTables();
    const sql = await getSql();
    const rows = await sql.query<{ recovery: string; recovery_a: string; whatsapp: string }>(
      `select recovery, recovery_a, whatsapp from player_profile where lower(email) = $1 limit 1`,
      [email],
    );
    const row = rows[0];
    if (!row) throw new Error("找不到這個電郵");
    await sql.query(`alter table player_profile add column if not exists disabled integer not null default 0`);
    const disabledRows = await sql.query<{ disabled: number | string | null }>(
      `select coalesce(disabled, 0) as disabled from player_profile where lower(email) = $1 limit 1`,
      [email],
    );
    if (disabledRows[0] && Number(disabledRows[0].disabled) === 1) throw new Error("這個帳號已被停用，請聯絡 GM");
    if (row.recovery === "phone") {
      const given = digitsOf(data.phone || "");
      const stored = digitsOf(row.whatsapp);
      if (given.length < 6 || given !== stored) throw new Error("電話不對");
    } else if (row.recovery === "question") {
      const answer = normalizeAnswer(data.answer || "");
      if (answer.length < 2 || !row.recovery_a) throw new Error("答案不對");
      const { verifyPassword } = await import("better-auth/crypto");
      const ok = await verifyPassword({ hash: row.recovery_a, password: answer });
      if (!ok) throw new Error("答案不對");
    } else {
      throw new Error("這個帳號只能向 GM 領取安全碼");
    }
    await setCredentialPassword(email, data.password);
    await sql.query(`delete from password_reset where email = $1`, [email]);
    return { ok: true as const };
  });

const LedgerInput = z.object({
  meows: z.number().int().min(0).max(9999),
  titles: z.array(z.string().max(24)).max(12),
  goodwill: z.number().int().min(0).max(99).optional(),
  catUnlocked: z.boolean().optional(),
});

export const saveLedgerFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(LedgerInput)
  .handler(async ({ data, context }) => {
    await ensureAccountTables();
    const sql = await getSql();
    const rows = await sql.query<{ ledger: string }>(`select ledger from player_profile where user_id = $1`, [context.userId]);
    if (!rows[0]) return { ok: true as const };
    const prev = ledgerOf(rows[0].ledger);
    const ledger = JSON.stringify(
      normalizeLedger({
        ...prev,
        meows: data.meows,
        titles: data.titles,
        goodwill: prev.goodwill,
        catUnlocked: prev.catUnlocked,
      }),
    );
    await sql.query(`update player_profile set ledger = $2 where user_id = $1`, [context.userId, ledger]);
    return { ok: true as const };
  });

export const setOwnerFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80), handle: z.string().max(16) }))
  .handler(async ({ data }) => {
    await ensureAccountTables();
    const sql = await getSql();
    const tabId = data.id.trim().toLowerCase();
    const handle = cleanHandle(data.handle);
    if (!handle) {
      await sql.query(
        `insert into character_owner (tab_id, handle) values ($1, '')
         on conflict (tab_id) do update set handle = ''`,
        [tabId],
      );
      return { ok: true as const, handle: "" };
    }
    if (!validHandle(handle)) throw new Error("用戶ID要 2 到 16 位，英文字開頭");
    await sql.query(
      `insert into character_owner (tab_id, handle) values ($1, $2)
       on conflict (tab_id) do update set handle = excluded.handle`,
      [tabId, handle],
    );
    return { ok: true as const, handle };
  });

export const listOwnersFn = createServerFn({ method: "GET" }).handler(async () => {
  const map = await grants();
  return [...map.entries()].map(([tabId, handle]) => ({ tabId, handle }));
});

export const listAccountCastFn = createServerFn({ method: "GET" }).handler(async () => {
  await ensureHubLoaded();
  return listHubCharacters()
    .map((character) => ({ tabId: character.tabId.trim(), name: character.name.trim() }))
    .filter((row) => row.tabId)
    .sort((a, b) => a.tabId.localeCompare(b.tabId));
});

export const matchAccountSheetsFn = createServerFn({ method: "POST" })
  .validator(z.object({ handle: z.string().min(2).max(16) }))
  .handler(async ({ data }) => {
    const handle = cleanHandle(data.handle);
    if (!validHandle(handle)) throw new Error("用戶ID不對");
    await ensureHubLoaded();
    const assigned = await grants();
    const sql = await getSql();
    let matched = 0;
    for (const character of listHubCharacters()) {
      const tabId = character.tabId.trim().toLowerCase();
      if (!tabId || folderKey(tabId) !== handle) continue;
      const current = assigned.get(tabId);
      if (current) continue;
      await sql.query(
        `insert into character_owner (tab_id, handle) values ($1, $2)
         on conflict (tab_id) do update set handle = excluded.handle`,
        [tabId, handle],
      );
      matched += 1;
    }
    return { ok: true as const, matched };
  });

export const updateAccountPhoneFn = createServerFn({ method: "POST" })
  .validator(z.object({ handle: z.string().min(2).max(16), whatsapp: z.string().max(24) }))
  .handler(async ({ data }) => {
    const handle = cleanHandle(data.handle);
    if (!validHandle(handle)) throw new Error("用戶ID不對");
    const whatsapp = data.whatsapp.trim().slice(0, 24);
    if (whatsapp && whatsapp.replace(/\D/g, "").length < 6) throw new Error("電話至少 6 個數字");
    await ensureAccountTables();
    const sql = await getSql();
    const rows = await sql.query<{ handle: string }>(
      `update player_profile set whatsapp = $2 where handle = $1 returning handle`,
      [handle, whatsapp],
    );
    if (!rows[0]) throw new Error("找不到這個帳號");
    return { ok: true as const };
  });

export const deleteAccountFn = createServerFn({ method: "POST" })
  .validator(z.object({ handle: z.string().min(2).max(16) }))
  .handler(async ({ data }) => {
    const handle = cleanHandle(data.handle);
    if (!validHandle(handle)) throw new Error("用戶ID不對");
    await ensureAccountTables();
    const sql = await getSql();
    const rows = await sql.query<{ user_id: string; email: string }>(
      `select user_id, email from player_profile where handle = $1`,
      [handle],
    );
    const profile = rows[0];
    if (!profile) throw new Error("找不到這個帳號");
    await sql.query(`delete from character_owner where handle = $1`, [handle]);
    if (profile.email) await sql.query(`delete from password_reset where lower(email) = $1`, [profile.email.toLowerCase()]);
    await sql.query(`delete from player_profile where user_id = $1`, [profile.user_id]);
    await sql.query(`delete from "user" where id = $1`, [profile.user_id]);
    return { ok: true as const };
  });

async function profileByHandle(handle: string) {
  await ensureAccountTables();
  const sql = await getSql();
  const rows = await sql.query<{ user_id: string; handle: string; ledger: string }>(
    `select user_id, handle, ledger from player_profile where handle = $1`,
    [handle],
  );
  return rows[0] ?? null;
}

async function writeLedger(userId: string, ledger: PlayerLedger) {
  const sql = await getSql();
  await sql.query(`update player_profile set ledger = $2 where user_id = $1`, [userId, JSON.stringify(normalizeLedger(ledger))]);
}

export async function userTokenCount(userId: string) {
  const profile = await readProfile(userId);
  if (!profile) return 0;
  return ledgerOf(profile.ledger).tokens;
}

export async function spendUserToken(userId: string) {
  const profile = await readProfile(userId);
  if (!profile) throw new Error("先登入");
  const ledger = ledgerOf(profile.ledger);
  if (ledger.tokens < 1) throw new Error("沒有 Token");
  ledger.tokens -= 1;
  await writeLedger(profile.user_id, ledger);
  return ledger.tokens;
}

export async function grantOwnerLook(tabId: string, lookId: string, on: boolean) {
  await ensureAccountTables();
  const assigned = (await grants()).get(tabId.trim().toLowerCase());
  const handle = assigned || folderKey(tabId);
  if (!validHandle(handle)) throw new Error("找不到主賬號");
  const profile = await profileByHandle(handle);
  if (!profile) throw new Error("找不到主賬號");
  const ledger = ledgerOf(profile.ledger);
  const looks = new Set(ledger.looks);
  const blocked = new Set(ledger.blockedLooks);
  if (on) {
    looks.add(lookId);
    blocked.delete(lookId);
  } else {
    looks.delete(lookId);
    blocked.add(lookId);
  }
  ledger.looks = [...looks];
  ledger.blockedLooks = [...blocked];
  await writeLedger(profile.user_id, ledger);
  return handle;
}


/** 角色所屬賬號 handle（character_owner 指派優先，否則檔名前綴）。 */
export async function ownerHandleForTab(tabId: string): Promise<string> {
  await ensureAccountTables();
  const assigned = (await grants()).get(tabId.trim().toLowerCase());
  const handle = assigned || folderKey(tabId);
  return validHandle(handle) ? handle : "";
}

/** 同一賬號全部角色 tabId（小寫），解鎖／背景共享用。 */
export async function accountTabIds(tabId: string): Promise<string[]> {
  const handle = await ownerHandleForTab(tabId);
  if (!handle) return [tabId.trim().toLowerCase()];
  const ids = await ownedIds(handle);
  return ids.length ? ids : [tabId.trim().toLowerCase()];
}

/** 賬號共享解鎖：ledger looks ＋同賬號全部角色已解鎖（舊角色級解鎖都共享）。 */
export async function ownerUnlockedIds(tabId: string): Promise<Set<string>> {
  const handle = await ownerHandleForTab(tabId);
  const out = new Set<string>();
  if (!handle) return out;
  const profile = await profileByHandle(handle);
  const ledger = profile ? ledgerOf(profile.ledger) : null;
  for (const id of ledger?.looks ?? []) out.add(id);
  const ids = new Set(await ownedIds(handle));
  await ensureHubLoaded();
  for (const character of listHubCharacters()) {
    if (!ids.has(character.tabId.trim().toLowerCase())) continue;
    for (const id of character.downtime?.look?.unlocked ?? []) out.add(id);
  }
  for (const id of ledger?.blockedLooks ?? []) out.delete(id);
  return out;
}

/** 優惠券係賬號銀包；無賬號回 null（呼叫方用角色舊餘額兜底）。 */
export async function ownerCouponBalance(tabId: string): Promise<number | null> {
  const handle = await ownerHandleForTab(tabId);
  if (!handle) return null;
  const profile = await profileByHandle(handle);
  return profile ? ledgerOf(profile.ledger).coupons : null;
}

export async function creditOwnerCoupons(tabId: string, amount: number): Promise<number | null> {
  const handle = await ownerHandleForTab(tabId);
  if (!handle) return null;
  const profile = await profileByHandle(handle);
  if (!profile) return null;
  const ledger = ledgerOf(profile.ledger);
  ledger.coupons = Math.max(0, ledger.coupons + Math.round(amount));
  await writeLedger(profile.user_id, ledger);
  return ledger.coupons;
}

/** 扣賬號優惠券；legacy 係角色舊餘額，一併併入賬號再扣。無賬號回 null。 */
export async function spendOwnerCoupons(tabId: string, price: number, legacy = 0): Promise<number | null> {
  const handle = await ownerHandleForTab(tabId);
  if (!handle) return null;
  const profile = await profileByHandle(handle);
  if (!profile) return null;
  const ledger = ledgerOf(profile.ledger);
  const available = ledger.coupons + Math.max(0, Math.round(legacy));
  if (available < price) throw new Error(`優惠券唔夠，呢樣要 $${price}，賬號得 $${available}`);
  ledger.coupons = available - price;
  await writeLedger(profile.user_id, ledger);
  return ledger.coupons;
}

export const ownerLooksFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    await ensureAccountTables();
    const assigned = (await grants()).get(data.id.trim().toLowerCase());
    const handle = assigned || folderKey(data.id);
    if (!validHandle(handle)) return { looks: [] as string[], blockedLooks: [] as string[], coupons: 0 };
    const profile = await profileByHandle(handle);
    if (!profile) return { looks: [] as string[], blockedLooks: [] as string[], coupons: 0 };
    const ledger = ledgerOf(profile.ledger);
    // 新角色起始 N 套裝：按階層＋性別入賬號共享；已經有就照舊，唔折優惠券。
    await ensureHubLoaded();
    const character = listHubCharacters().find((row) => row.tabId.trim().toLowerCase() === data.id.trim().toLowerCase());
    if (character && context.userId && await ownsCharacter(context.userId, data.id)) {
      const suitId = starterSuitId(character.origin, character.gender);
      if (!ledger.looks.includes(suitId) && !ledger.blockedLooks.includes(suitId)) {
        ledger.looks = [...ledger.looks, suitId];
        await writeLedger(profile.user_id, ledger);
      }
    }
    return { looks: [...await ownerUnlockedIds(data.id)], blockedLooks: ledger.blockedLooks, coupons: 0 };
  });

export async function creditOwnerTokens(tabId: string, amount: number) {
  if (!amount) return;
  await ensureAccountTables();
  const assigned = (await grants()).get(tabId.trim().toLowerCase());
  const handle = assigned || folderKey(tabId);
  if (!validHandle(handle)) return;
  const profile = await profileByHandle(handle);
  if (!profile) return;
  const ledger = ledgerOf(profile.ledger);
  ledger.tokens = Math.max(0, ledger.tokens + amount);
  await writeLedger(profile.user_id, ledger);
}

export const setDisplayFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ display: z.string().min(2).max(16) }))
  .handler(async ({ data, context }) => {
    const profile = await readProfile(context.userId);
    if (!profile || !validHandle(profile.handle)) throw new Error("還沒有用戶ID");
    const display = shownHandle(data.display, profile.handle);
    if (cleanHandle(data.display) !== profile.handle) throw new Error("只能改大小寫，不能改成另一個用戶ID");
    const sql = await getSql();
    await sql.query(`update player_profile set display_handle = $2 where user_id = $1`, [context.userId, display]);
    return { display };
  });

export const setAvatarFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().max(80) }))
  .handler(async ({ data, context }) => {
    const profile = await readProfile(context.userId);
    if (!profile || !validHandle(profile.handle)) throw new Error("還沒有用戶ID");
    const id = data.id.trim().toLowerCase();
    if (id) {
      const mine = await ownedIds(profile.handle);
      if (!mine.includes(id)) throw new Error("這不是你的角色");
    }
    const ledger = ledgerOf(profile.ledger);
    ledger.avatar = id;
    await writeLedger(profile.user_id, ledger);
    return { avatar: id };
  });

export const grantTokensFn = createServerFn({ method: "POST" })
  .validator(z.object({ handle: z.string().min(2).max(16), amount: z.number().int().min(-99).max(99) }))
  .handler(async ({ data }) => {
    const handle = cleanHandle(data.handle);
    const profile = await profileByHandle(handle);
    if (!profile) throw new Error("找不到這個玩家");
    const ledger = ledgerOf(profile.ledger);
    ledger.tokens = Math.max(0, ledger.tokens + data.amount);
    await writeLedger(profile.user_id, ledger);
    return { tokens: ledger.tokens };
  });

export const setGoodwillFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ goodwill: z.number().int().min(0).max(5) }))
  .handler(async ({ data, context }) => {
    const profile = await readProfile(context.userId);
    if (!profile || !validHandle(profile.handle)) throw new Error("先選定用戶ID");
    const ledger = ledgerOf(profile.ledger);
    ledger.goodwill = data.goodwill;
    await writeLedger(profile.user_id, ledger);
    return { goodwill: ledger.goodwill };
  });

export const setCatMissionFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      handle: z.string().min(2).max(16),
      done: z.boolean(),
      unlocked: z.boolean().optional(),
      goodwill: z.number().int().min(0).max(5).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const profile = await profileByHandle(cleanHandle(data.handle));
    if (!profile) throw new Error("找不到這個玩家");
    const ledger = ledgerOf(profile.ledger);
    ledger.catDone = data.done;
    if (typeof data.unlocked === "boolean") ledger.catUnlocked = data.unlocked;
    if (typeof data.goodwill === "number") ledger.goodwill = data.goodwill;
    await writeLedger(profile.user_id, ledger);
    return { ok: true as const };
  });

export const drawGachaFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const profile = await readProfile(context.userId);
    if (!profile || !validHandle(profile.handle)) throw new Error("先選定用戶ID");
    const ledger = ledgerOf(profile.ledger);
    if (ledger.tokens < 1) throw new Error("沒有抽獎幣");
    const prizes = await listGachaPrizes();
    const rules = await readGameRules();
    const allowed = new Set(rules.gachaKinds);
    const open = new Set(rules.hpOpen);
    const bag: Array<{ kind: "look" | "figure"; id: string; name: string }> = [
      ...prizes
        .filter((row) => allowed.has(row.kind))
        .map((row) => ({ kind: "look" as const, id: row.id, name: `${row.kind} · ${row.name}` })),
      ...[["theme:sky", "Theme · 晴雨"], ["theme:rose", "Theme · 夜薔薇"], ["theme:paper", "Theme · 卷宗"], ["fx:rain", "特效 · 下雨"], ["fx:snow", "特效 · 雪花"], ["fx:ice", "特效 · 冰封"], ["fx:wind", "特效 · 大風"], ["fx:spot", "特效 · 射燈"],
          ["fx:stars", "特效 · 星星"], ["fx:petals", "特效 · 花"], ["fx:bolt", "特效 · 雷電"], ["fx:cute", "特效 · 可愛"], ["fx:mist", "特效 · 薄霧"]]
        .map(([id, name]) => ({ kind: "look" as const, id: id!, name: name! })),
      ...(allowed.has("人仔")
        ? HP_FIGURES.flatMap((fig, index) =>
            index > 0 && figureKept(index) && open.has(index) ? [{ kind: "figure" as const, id: String(index), name: fig.label }] : [],
          )
        : []),
    ];
    if (bag.length === 0) throw new Error("還沒有可以扭的東西");
    const usable = bag.filter((item) => item.kind !== "look" || !ledger.blockedLooks.includes(item.id));
    if (usable.length === 0) throw new Error("還沒有可以扭的東西");
    const picked = usable[Math.floor(Math.random() * usable.length)]!;
    const sharedLooks = picked.kind === "look" ? await (async () => {
      const ids = await ownedIds(profile.handle);
      return ids[0] ? await ownerUnlockedIds(ids[0]) : new Set(ledger.looks);
    })() : new Set<string>();
    const duplicate = picked.kind === "look" ? sharedLooks.has(picked.id) : ledger.figures.includes(Number(picked.id));
    const rarityRoll = Math.random() * 100;
    const rarity = rarityRoll < 3 ? "SSR" : rarityRoll < 12 ? "SR" : rarityRoll < 40 ? "R" : "N";
    const couponValue = duplicate ? COUPON_BY_RARITY[rarity] : 0;
    const prize = duplicate ? { ...picked, rarity, couponValue, name: `優惠券 $${couponValue}（重複：${picked.name}）` } : { ...picked, rarity, couponValue };
    ledger.tokens -= 1;
    if (duplicate) ledger.coupons += couponValue;
    else if (prize.kind === "look") ledger.looks = [...ledger.looks, prize.id];
    else ledger.figures = [...ledger.figures, Number(prize.id)];
    await writeLedger(profile.user_id, ledger);
    return { tokens: ledger.tokens, prize, ledger, duplicate, coupons: ledger.coupons, exchange: ledger.exchange };
  });

export type PlayerRow = {
  handle: string;
  display: string;
  email: string;
  whatsapp: string;
  birthday: string;
  tokens: number;
  exchange: number;
  goodwill: number;
  catUnlocked: boolean;
  catDone: boolean;
  resetCode: string;
  recovery: string;
};

export const listPlayersFn = createServerFn({ method: "GET" }).handler(async (): Promise<PlayerRow[]> => {
  await ensureAccountTables();
  const sql = await getSql();
  const rows = await sql.query<{
    handle: string;
    display_handle: string;
    email: string;
    whatsapp: string;
    birthday: string;
    ledger: string;
    recovery: string;
  }>(`select handle, display_handle, email, whatsapp, birthday, ledger, recovery from player_profile order by handle`);
  const resets = await sql.query<{ email: string; code: string; expires: number | string }>(
    `select email, code, expires from password_reset`,
  );
  const codes = new Map(resets.filter((row) => Number(row.expires) > Date.now()).map((row) => [row.email, row.code]));
  return rows
    .filter((row) => validHandle(row.handle))
    .map((row) => {
      const ledger = ledgerOf(row.ledger);
      return {
        handle: row.handle,
        display: shownHandle(row.display_handle, row.handle),
        email: row.email,
        whatsapp: row.whatsapp,
        birthday: row.birthday,
        tokens: ledger.tokens,
        exchange: ledger.exchange,
        goodwill: ledger.goodwill,
        catUnlocked: ledger.catUnlocked,
        catDone: ledger.catDone,
        resetCode: codes.get(row.email.toLowerCase()) || "",
        recovery: row.recovery === "phone" || row.recovery === "question" ? row.recovery : "",
      };
    });
});

export const requestResetFn = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().email().max(120) }))
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    await ensureAccountTables();
    const sql = await getSql();
    const users = await sql.query<{ id: string }>(`select id from "user" where lower(email) = $1 limit 1`, [email]);
    if (users[0]) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      await sql.query(
        `insert into password_reset (email, code, expires) values ($1, $2, $3)
         on conflict (email) do update set code = excluded.code, expires = excluded.expires`,
        [email, code, Date.now() + 30 * 60 * 1000],
      );
      const mailed = await sendResetCode(email, code);
      return { ok: true as const, mailed };
    }
    return { ok: true as const, mailed: false };
  });

export const confirmResetFn = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().email().max(120), code: z.string().min(6).max(6), password: z.string().min(8).max(72) }))
  .handler(async ({ data }) => {
    if (!/[A-Za-z]/.test(data.password) || !/[0-9]/.test(data.password)) throw new Error("密碼至少 8 位，要有英文字和數字");
    const email = data.email.trim().toLowerCase();
    await ensureAccountTables();
    const sql = await getSql();
    const rows = await sql.query<{ code: string; expires: number | string }>(
      `select code, expires from password_reset where email = $1`,
      [email],
    );
    const row = rows[0];
    if (!row || row.code !== data.code.trim() || Number(row.expires) < Date.now()) throw new Error("重設碼不對或已過期");
    await sql.query(`alter table player_profile add column if not exists disabled integer not null default 0`);
    const disabledRows = await sql.query<{ disabled: number | string | null }>(
      `select coalesce(disabled, 0) as disabled from player_profile where lower(email) = $1 limit 1`,
      [email],
    );
    if (disabledRows[0] && Number(disabledRows[0].disabled) === 1) throw new Error("這個帳號已被停用，請聯絡 GM");
    await setCredentialPassword(email, data.password);
    await sql.query(`delete from password_reset where email = $1`, [email]);
    return { ok: true as const };
  });

export type MailNote = {
  id: string;
  title: string;
  body: string;
  at: number;
  seen: boolean;
};

export const listMailFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<MailNote[]> => {
    const profile = await readProfile(context.userId);
    if (!profile || !validHandle(profile.handle)) return [];
    await ensureAccountTables();
    const sql = await getSql();
    const rows = await sql.query<{ id: string; title: string; body: string; at: number | string; seen: number | string }>(
      `select id, title, body, at, seen from player_mail where to_handle = $1 order by at desc limit 40`,
      [profile.handle],
    );
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      at: Number(row.at) || 0,
      seen: Number(row.seen) === 1,
    }));
  });

export const readMailFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().min(4).max(40) }))
  .handler(async ({ data, context }) => {
    const profile = await readProfile(context.userId);
    if (!profile || !validHandle(profile.handle)) throw new Error("先選定用戶ID");
    await ensureAccountTables();
    const sql = await getSql();
    await sql.query(`update player_mail set seen = 1 where id = $1 and to_handle = $2`, [data.id, profile.handle]);
    return { ok: true as const };
  });

export const sendMailFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      clerkPin: z.string().max(12),
      handle: z.string().min(1).max(16),
      title: z.string().min(1).max(40),
      body: z.string().min(1).max(400),
    }),
  )
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以發信息");
    await ensureAccountTables();
    const sql = await getSql();
    const title = data.title.trim().slice(0, 40);
    const body = data.body.trim().slice(0, 400);
    const targets =
      data.handle === "*"
        ? (await sql.query<{ handle: string }>(`select handle from player_profile`)).map((row) => cleanHandle(row.handle)).filter((row) => validHandle(row))
        : [cleanHandle(data.handle)];
    if (!targets.length || targets.some((row) => !validHandle(row))) throw new Error("找不到這個玩家");
    const at = Date.now();
    for (const handle of targets) {
      const id = `m${at.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      await sql.query(
        `insert into player_mail (id, to_handle, title, body, at, seen) values ($1, $2, $3, $4, $5, 0)`,
        [id, handle, title, body, at],
      );
    }
    return { sent: targets.length };
  });



export const seedOldPlayerAccountsFn = createServerFn({ method: "POST" })
  .validator(z.object({ clerkPin: z.string().max(12) }))
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以開帳號");
    await ensureAccountTables();
    await ensureHubLoaded();
    const sql = await getSql();
    const groups = new Map<string, { display: string; tabs: string[] }>();
    const skipped: string[] = [];
    // 舊玩家 + 28 filler（display 名跟角色卡 name 逐個對）。
    const fillerDisplay: Record<string, string> = {
      aaron: "張浩然",
      adrian: "陸承宇",
      amara: "Amara Okafor",
      arjun: "Arjun Mehta",
      bella: "劉芷晴",
      caleb: "陳柏謙",
      clara: "沈若嵐",
      daisy: "楊樂怡",
      diego: "Diego Fuentes",
      elias: "Elias Vorn",
      ethan: "王俊熙",
      evelyn: "顧晚晴",
      fiona: "李穎彤",
      hazel: "林小滿",
      kayla: "林嘉穎",
      maya: "Maya Reyes",
      noah: "陳子朗",
      nora: "葉思澄",
      oscar: "高志遠",
      pearl: "蘇玉珍",
      ruth: "鄧慧敏",
      simon: "馬國強",
      tessa: "蔡詠詩",
      victor: "羅啟明",
      walter: "馮德昌",
      yusuf: "Yusuf Haddad",
      yvonne: "謝安瑜",
      zachary: "郭子豪",
    };
    for (const character of listHubCharacters()) {
      const tabId = character.tabId.trim();
      if (!tabId) continue;
      let handle = cleanHandle(folderKey(tabId));
      if (handle === "gary") handle = "bobby";
      if (!validHandle(handle) || handle.length > 11) {
        skipped.push(tabId);
        continue;
      }
      if (!["amy", "bobby", "kristen", "md", "venus", ...Object.keys(fillerDisplay)].includes(handle)) continue;
      const group = groups.get(handle) ?? { display: fillerDisplay[handle] ?? handle.charAt(0).toUpperCase() + handle.slice(1), tabs: [] };
      group.tabs.push(tabId.toLowerCase());
      groups.set(handle, group);
    }
    const { hashPassword } = await import("better-auth/crypto");
    const created: string[] = [];
    const existing: string[] = [];
    async function assignOwners(handle: string, tabs: string[]) {
      for (const tabId of tabs) {
        await sql.query(
          `insert into character_owner (tab_id, handle) values ($1, $2)
           on conflict (tab_id) do update set handle = excluded.handle where character_owner.handle = ''`,
          [tabId, handle],
        );
      }
    }
    for (const [handle, group] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      try {
        const profile = await profileByHandle(handle);
        if (profile) {
          await assignOwners(profile.handle, group.tabs);
          existing.push(handle);
          continue;
        }
        const email = `${handle}@players.velenka.xyz`;
        const users = await sql.query<{ id: string }>(`select id from "user" where lower(email) = $1 limit 1`, [email]);
        let userId = users[0]?.id;
        if (!userId) {
          userId = crypto.randomUUID();
          await sql.query(
            `insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt") values ($1, $2, $3, false, now(), now())`,
            [userId, group.display, email],
          );
        }
        const accounts = await sql.query<{ id: string }>(
          `select id from "account" where "userId" = $1 and "providerId" = 'credential' limit 1`,
          [userId],
        );
        if (!accounts[0]) {
          await sql.query(
            `insert into "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt") values ($1, $2, 'credential', $2, $3, now(), now())`,
            [crypto.randomUUID(), userId, await hashPassword("00000000")],
          );
        }
        await sql.query(
          `insert into player_profile (user_id, handle, email, ledger, display_handle) values ($1, $2, $3, '', $4)
           on conflict (user_id) do nothing`,
          [userId, handle, email, group.display],
        );
        await assignOwners(handle, group.tabs);
        created.push(handle);
      } catch {
        skipped.push(handle);
      }
    }
    await logAdmin("開舊玩家帳號", `新開 ${created.join("、") || "無"}；已有 ${existing.join("、") || "無"}`);
    return { created, existing, skipped };
  });
