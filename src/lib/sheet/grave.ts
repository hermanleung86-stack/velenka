import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";

export type GraveRow = { id: string; at: number };

async function ready() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists character_grave (
      tab_id text primary key,
      at bigint not null
    )`,
  );
  return sql;
}

export async function peekGraveIds(): Promise<string[]> {
  try {
    const sql = await getSql();
    const rows = await sql.query<{ tab_id: string }>(`select tab_id from character_grave`);
    return rows.map((row) => row.tab_id);
  } catch {
    return [];
  }
}

export async function listGraveIds(): Promise<string[]> {
  try {
    const sql = await ready();
    const rows = await sql.query<{ tab_id: string }>(`select tab_id from character_grave order by at desc`);
    return rows.map((row) => row.tab_id);
  } catch {
    return [];
  }
}

export const listGraveFn = createServerFn({ method: "GET" }).handler(async (): Promise<GraveRow[]> => {
  const sql = await ready();
  const rows = await sql.query<{ tab_id: string; at: string | number }>(
    `select tab_id, at from character_grave order by at desc`,
  );
  return rows.map((row) => ({ id: row.tab_id, at: Number(row.at) || 0 }));
});

export const buryCharacterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const sql = await ready();
    const id = data.id.trim();
    await sql.query(
      `insert into character_grave (tab_id, at) values ($1, $2)
       on conflict (tab_id) do update set at = excluded.at`,
      [id, Date.now()],
    );
    return { ok: true as const, id };
  });

export const restoreCharacterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const sql = await ready();
    await sql.query(`delete from character_grave where lower(tab_id) = $1`, [data.id.trim().toLowerCase()]);
    return { ok: true as const };
  });
