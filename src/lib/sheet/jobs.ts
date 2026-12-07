import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";
import type { Character } from "./types.ts";
import { attrScore, knowsBlackMarket, knowsRumor } from "./upgrade.ts";

export type JobOffer = {
  id: string;
  name: string;
  pay: number;
  attr: string;
  need: number;
  unlock: string;
};

export const DEFAULT_JOBS: JobOffer[] = [
  { id: "copy", name: "抄寫員", pay: 1000, attr: "知識", need: 1, unlock: "" },
  { id: "stall", name: "夜市擺攤", pay: 1600, attr: "社交", need: 2, unlock: "" },
  { id: "kitchen", name: "食堂幫廚", pay: 1100, attr: "體術", need: 1, unlock: "" },
  { id: "library", name: "圖書館整理", pay: 1200, attr: "知識", need: 2, unlock: "" },
  { id: "tutor", name: "家教", pay: 2600, attr: "知識", need: 3, unlock: "" },
  { id: "clinic", name: "診所助手", pay: 2200, attr: "精神", need: 2, unlock: "" },
  { id: "bar", name: "酒吧侍應", pay: 1400, attr: "社交", need: 1, unlock: "" },
  { id: "patrol", name: "警備巡邏", pay: 1900, attr: "體術", need: 2, unlock: "" },
  { id: "dock", name: "碼頭卸貨", pay: 2800, attr: "體術", need: 4, unlock: "" },
  { id: "stage", name: "劇場後台", pay: 1500, attr: "靈巧", need: 2, unlock: "" },
  { id: "garden", name: "溫室照料", pay: 1000, attr: "知識", need: 1, unlock: "" },
  { id: "paper", name: "報社跑腿", pay: 1400, attr: "社交", need: 2, unlock: "" },
  { id: "fortune", name: "占卜攤", pay: 2400, attr: "精神", need: 3, unlock: "" },
  { id: "errand", name: "黑市跑腿", pay: 3600, attr: "", need: 0, unlock: "黑市" },
  { id: "detective", name: "調查助手", pay: 4000, attr: "知識", need: 3, unlock: "靈探" },
  { id: "nightwatch", name: "夜班守門", pay: 1800, attr: "精神", need: 2, unlock: "" },
  { id: "clerk", name: "公證抄錄", pay: 2200, attr: "知識", need: 3, unlock: "" },
  { id: "courier", name: "城內信差", pay: 1300, attr: "靈巧", need: 1, unlock: "" },
  { id: "feast", name: "宴席幫廚", pay: 2000, attr: "社交", need: 2, unlock: "" },
  { id: "herbal", name: "藥鋪撿藥", pay: 1700, attr: "知識", need: 2, unlock: "" },
  { id: "mason", name: "工地搬石", pay: 2400, attr: "體術", need: 3, unlock: "" },
  { id: "shrine", name: "神殿雜役", pay: 1500, attr: "精神", need: 1, unlock: "" },
  { id: "tailor", name: "裁縫學徒", pay: 1600, attr: "靈巧", need: 2, unlock: "" },
  { id: "ledger", name: "香戶帳房", pay: 3200, attr: "社交", need: 4, unlock: "" },
  { id: "guide", name: "山路嚮導", pay: 2100, attr: "知識", need: 2, unlock: "" },
];

const OLD_JOB_PAY: Record<string, number[]> = {
  copy: [1, 600],
  stall: [2, 900],
  kitchen: [1, 500],
  library: [1, 550],
  tutor: [2, 1200],
  clinic: [2, 1100],
  bar: [1, 700],
  patrol: [2, 1000],
  dock: [3, 1400],
  stage: [2, 800],
  garden: [1, 500],
  paper: [1, 650],
  fortune: [2, 1000],
  errand: [3, 1600],
  detective: [3, 1800],
};

const Attrs = ["", "體術", "知識", "社交", "精神", "靈巧"] as const;

async function ensureTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists upgrade_jobs (
      id text primary key,
      name text not null,
      pay integer not null,
      attr text not null default '',
      need integer not null default 0,
      unlock text not null default '',
      sort integer not null
    )`,
  );
  const rows = await sql.query<{ n: number }>(`select count(*)::int as n from upgrade_jobs`);
  if (Number(rows[0]?.n) > 0) {
    for (const job of DEFAULT_JOBS) {
      const previous = OLD_JOB_PAY[job.id];
      if (!previous) continue;
      for (const oldPay of previous) {
        await sql.query(`update upgrade_jobs set pay = $2 where id = $1 and pay = $3`, [job.id, job.pay, oldPay]);
      }
    }
    const present = await sql.query<{ id: string }>(`select id from upgrade_jobs`);
    const have = new Set(present.map((row) => row.id));
    const maxRows = await sql.query<{ n: number }>(`select coalesce(max(sort), -1) as n from upgrade_jobs`);
    let sort = Number(maxRows[0]?.n) || 0;
    for (const job of DEFAULT_JOBS) {
      if (have.has(job.id)) continue;
      sort += 1;
      await sql.query(
        `insert into upgrade_jobs (id, name, pay, attr, need, unlock, sort) values ($1,$2,$3,$4,$5,$6,$7)`,
        [job.id, job.name, job.pay, job.attr, job.need, job.unlock, sort],
      );
    }
    return;
  }
  for (let i = 0; i < DEFAULT_JOBS.length; i++) {
    const job = DEFAULT_JOBS[i]!;
    await sql.query(
      `insert into upgrade_jobs (id, name, pay, attr, need, unlock, sort) values ($1,$2,$3,$4,$5,$6,$7)`,
      [job.id, job.name, job.pay, job.attr, job.need, job.unlock, i],
    );
  }
}

function rowJob(row: { id: string; name: string; pay: number; attr: string; need: number; unlock: string }): JobOffer {
  return {
    id: row.id,
    name: row.name,
    pay: Number(row.pay) || 0,
    attr: row.attr || "",
    need: Number(row.need) || 0,
    unlock: row.unlock || "",
  };
}

export const listJobsFn = createServerFn({ method: "GET" }).handler(async () => {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{ id: string; name: string; pay: number; attr: string; need: number; unlock: string }>(
    `select id, name, pay, attr, need, unlock from upgrade_jobs order by sort, name`,
  );
  return rows.map(rowJob);
});

const JobInput = z.object({
  id: z.string().max(40).optional(),
  name: z.string().min(1).max(60),
  pay: z.number().int().min(0).max(9999),
  attr: z.enum(Attrs),
  need: z.number().int().min(0).max(12),
  unlock: z.string().max(40),
});

export const saveJobFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(JobInput)
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    const sql = await getSql();
    const id = data.id?.trim() || `job-${Date.now().toString(36)}`;
    const name = data.name.trim();
    const unlock = data.unlock.trim();
    const found = await sql.query<{ id: string }>(`select id from upgrade_jobs where id = $1`, [id]);
    if (found.length > 0) {
      await sql.query(
        `update upgrade_jobs set name = $2, pay = $3, attr = $4, need = $5, unlock = $6 where id = $1`,
        [id, name, data.pay, data.attr, data.need, unlock],
      );
    } else {
      const maxRows = await sql.query<{ n: number }>(
        `select coalesce(max(sort), -1) + 1 as n from upgrade_jobs`,
      );
      const sort = Number(maxRows[0]?.n) || 0;
      await sql.query(
        `insert into upgrade_jobs (id, name, pay, attr, need, unlock, sort) values ($1,$2,$3,$4,$5,$6,$7)`,
        [id, name, data.pay, data.attr, data.need, unlock, sort],
      );
    }
    return { id };
  });

export const deleteJobFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(40) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    const sql = await getSql();
    await sql.query(`delete from upgrade_jobs where id = $1`, [data.id]);
    return { ok: true };
  });

export function jobOpen(character: Character, job: JobOffer) {
  const unlock = job.unlock.trim();
  if (unlock) {
    const blob = `${character.occupation} ${character.tags.join(" ")} ${character.bio} ${character.affiliation}`;
    const known =
      (unlock === "黑市" && knowsBlackMarket(character).known) ||
      (unlock === "謠言" && knowsRumor(character)) ||
      blob.includes(unlock);
    if (!known) return { open: false, reason: `需要 ${unlock}` };
  }
  if (job.attr && job.need > 0) {
    const score = attrScore(character, job.attr);
    if (score < job.need) return { open: false, reason: `${job.attr} ${score}/${job.need}` };
  }
  return { open: true, reason: `兩星期 +${job.pay} 銀幣` };
}
