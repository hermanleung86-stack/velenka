import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ADMIN_PIN } from "../admin-gate.ts";
import { getSql } from "../db.ts";
import { ownsCharacter } from "./account.ts";
import { applyCoreRebuild, needsCoreRebuild } from "./core-rebuild.ts";
import { readCreationFlow } from "./creation-flow.ts";
import { saveCoreRebuild } from "./core-rebuild-persistence.ts";
import { ensureHubLoaded, peekHub, readHubCharacter } from "./hub.ts";
import { loadPlaySnapshots, withLivePlay } from "./play-db.ts";
import { sessionMiddleware } from "./session.ts";
import type { Character } from "./types.ts";

async function archiveTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists character_core_archive (
      tab_id text primary key,
      at bigint not null,
      payload text not null
    )`,
  );
  return sql;
}

const score = z.number().int().min(0).max(12);

export const commitCoreRebuildFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      scores: z.object({
        體術: score,
        靈巧: score,
        感知: score,
        社交: score,
        知識: score,
        精神: score,
      }),
      skill1: z.string().min(1).max(40),
      skill2: z.string().min(1).max(40),
      weak: z.string().min(1).max(40),
    }),
  )
  .handler(async ({ data, context }) => {
    await ensureHubLoaded();
    const row = readHubCharacter(data.id);
    if (!row) throw new Error("找不到角色");
    const { character } = row;
    if (!context.userId || !(await ownsCharacter(context.userId, character.tabId))) {
      throw new Error("只有這個角色的主人能更新檔案");
    }
    if (!needsCoreRebuild(character)) throw new Error("這張角色毋須重整");

    const { steps } = await readCreationFlow();
    const strengths = steps.find((step) => step.id === "skill1")?.choices ?? [];
    const weaknesses = steps.find((step) => step.id === "weak")?.choices ?? [];
    if (![data.skill1, data.skill2].every((skill) => strengths.some((choice) => choice.label === skill))
      || !weaknesses.some((choice) => choice.label === data.weak)) {
      throw new Error("請從清單選擇強項及弱點");
    }

    const key = character.tabId.trim().toLowerCase();
    const snapshots = await loadPlaySnapshots([key]);
    const snapshot = snapshots.get(key);
    const at = Math.max(Date.now(), row.updatedAt + 1, (snapshot?.updatedAt ?? 0) + 1);
    const live = withLivePlay(character, snapshot, peekHub().pulledAt || row.sheetAt || 0);
    const next = applyCoreRebuild({ ...character, items: live.items }, { ...data, at });
    const sql = await archiveTable();
    await sql.query(`create table if not exists session_stress_base (
      tab_id text primary key, base_max integer not null
    )`);
    const saved = await saveCoreRebuild(sql, row, next, at);
    if (!saved) throw new Error("角色已有更新，請重新載入");
    const hub = peekHub();
    if ((hub.entries[key]?.updatedAt ?? 0) < saved.updatedAt) hub.entries[key] = saved;
    return { id: next.tabId, name: next.name };
  });

export const downloadCoreArchiveFn = createServerFn({ method: "POST" })
  .validator(z.object({ clerkPin: z.string().max(12) }))
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以看重整前檔案");
    const sql = await archiveTable();
    const rows = await sql.query<{ tab_id: string; at: number | string; payload: string }>(
      `select tab_id, at, payload from character_core_archive order by tab_id`,
    );
    return {
      count: rows.length,
      files: rows.map((row) => ({
        id: row.tab_id,
        at: Number(row.at) || 0,
        character: JSON.parse(row.payload) as Character,
      })),
    };
  });
