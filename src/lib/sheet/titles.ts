import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";
import { citizenOf } from "./citizen.ts";
import { ensureHubLoaded, listHubCharacters, writeHubCharacter } from "./hub.ts";
import { downtimeOf } from "./upgrade.ts";

export type TitleCard = { id: string; name: string };

export const SEED_TITLES: TitleCard[] = [
  { id: "loved", name: "人見人愛" },
  { id: "climber", name: "想發達的賤民" },
  { id: "novice", name: "初級術士" },
  { id: "poor-noble", name: "不多錢的貴族" },
  { id: "mystic", name: "熱衷神秘學" },
  { id: "faith", name: "信神不信任" },
  { id: "debt", name: "超。高額負債" },
  { id: "tail", name: "吊車尾畢業生" },
  { id: "dragon", name: "人中之龍" },
  { id: "strong", name: "力大無窮" },
  { id: "charm", name: "受異性歡迎" },
  { id: "enjoy", name: "盡情享受" },
  { id: "casual", name: "生活隨意" },
  { id: "night", name: "夜行客" },
  { id: "record", name: "檔案熟手" },
  { id: "witness", name: "目擊證人" },
];

async function ensureTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists title_catalog (
      id text primary key,
      name text not null,
      sort integer not null
    )`,
  );
  const rows = await sql.query<{ n: number }>(`select count(*)::int as n from title_catalog`);
  if (Number(rows[0]?.n) > 0) return;
  for (let i = 0; i < SEED_TITLES.length; i++) {
    const row = SEED_TITLES[i]!;
    await sql.query(`insert into title_catalog (id, name, sort) values ($1,$2,$3)`, [row.id, row.name, i]);
  }
}

export async function listTitleCards(): Promise<TitleCard[]> {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{ id: string; name: string }>(
    `select id, name from title_catalog order by sort, name`,
  );
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

export const listTitlesFn = createServerFn({ method: "GET" }).handler(async () => {
  await ensureHubLoaded();
  const titles = await listTitleCards();
  const people = listHubCharacters().map((character) => ({
    tabId: character.tabId,
    name: character.name,
    citizenId: citizenOf(character.origin, character.tabId, character.citizenId),
  }));
  return { titles, people };
});

const SaveInput = z.object({
  id: z.string().max(40).optional(),
  name: z.string().min(1).max(24),
});

export const saveTitleFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(SaveInput)
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    await ensureHubLoaded();
    const sql = await getSql();
    const name = data.name.trim();
    const id = data.id?.trim() || `title-${Date.now().toString(36)}`;
    const found = await sql.query<{ name: string }>(`select name from title_catalog where id = $1`, [id]);
    if (found.length > 0) {
      const previous = found[0]?.name ?? "";
      await sql.query(`update title_catalog set name = $2 where id = $1`, [id, name]);
      if (previous && previous !== name) {
        const at = Date.now();
        for (const character of listHubCharacters()) {
          const downtime = downtimeOf(character);
          if (!downtime.titleUnlocked.includes(previous) && !downtime.titleWorn.includes(previous)) continue;
          const next = {
            ...character,
            downtime: {
              ...downtime,
              titleUnlocked: downtime.titleUnlocked.map((row) => (row === previous ? name : row)),
              titleWorn: downtime.titleWorn.map((row) => (row === previous ? name : row)).slice(0, 3),
            },
          };
          writeHubCharacter(next, "play", at, { replaceCard: true });
        }
      }
    } else {
      const maxRows = await sql.query<{ n: number }>(`select coalesce(max(sort), -1) + 1 as n from title_catalog`);
      await sql.query(`insert into title_catalog (id, name, sort) values ($1,$2,$3)`, [
        id,
        name,
        Number(maxRows[0]?.n) || 0,
      ]);
    }
    return { id };
  });

export const deleteTitleFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(40) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    await ensureHubLoaded();
    const sql = await getSql();
    const found = await sql.query<{ name: string }>(`select name from title_catalog where id = $1`, [data.id]);
    const name = found[0]?.name ?? "";
    await sql.query(`delete from title_catalog where id = $1`, [data.id]);
    if (name) {
      const at = Date.now();
      for (const character of listHubCharacters()) {
        const downtime = downtimeOf(character);
        if (!downtime.titleUnlocked.includes(name) && !downtime.titleWorn.includes(name)) continue;
        writeHubCharacter(
          {
            ...character,
            downtime: {
              ...downtime,
              titleUnlocked: downtime.titleUnlocked.filter((row) => row !== name),
              titleWorn: downtime.titleWorn.filter((row) => row !== name),
            },
          },
          "play",
          at,
          { replaceCard: true },
        );
      }
    }
    return { ok: true };
  });

export const grantTitlesFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      title: z.string().min(1).max(24),
      ids: z.array(z.string().min(1).max(80)).min(1).max(40),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureHubLoaded();
    const title = data.title.trim();
    const want = new Set(data.ids.map((id) => id.trim().toLowerCase()));
    const at = Date.now();
    let n = 0;
    for (const character of listHubCharacters()) {
      if (!want.has(character.tabId.trim().toLowerCase())) continue;
      const downtime = downtimeOf(character);
      if (downtime.titleUnlocked.includes(title)) continue;
      writeHubCharacter(
        {
          ...character,
          downtime: { ...downtime, titleUnlocked: [...downtime.titleUnlocked, title].slice(0, 24) },
        },
        "play",
        at,
        { replaceCard: true },
      );
      n += 1;
    }
    return { ok: true, granted: n };
  });
