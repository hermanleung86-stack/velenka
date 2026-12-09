import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ADMIN_PIN } from "../admin-gate.ts";
import { getSql } from "../db.ts";
import { ownsCharacter } from "./account.ts";
import { applyCoreRebuild, CORE_REBUILD, type RebuildAnswers } from "./core-rebuild.ts";
import { ensureHubLoaded, findHubCharacter, flushHub, listHubCharacters, writeHubCharacter } from "./hub.ts";
import { savePlaySnapshot } from "./play-db.ts";
import { sessionMiddleware } from "./session.ts";
import { ATTR_NAMES } from "./hp-rules.ts";
import type { Character } from "./types.ts";

function stripArchive(character: Character): Character {
  const copy: Character = {
    ...character,
    portrait: character.portrait?.startsWith("data:") ? null : character.portrait,
    zoomPortrait: null,
    bodyPortrait: null,
    wornBody: null,
    wornZoom: null,
    motionPortrait: null,
  };
  if (copy.downtime?.look?.rendered?.startsWith("data:")) {
    copy.downtime = { ...copy.downtime, look: { ...copy.downtime.look, rendered: "" } };
  }
  return copy;
}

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

/** Snapshot every not-yet-rebuilt card once. Later calls do not overwrite the original. */
export async function ensureCoreArchive() {
  await ensureHubLoaded();
  const sql = await archiveTable();
  const existing = await sql.query<{ tab_id: string }>(`select tab_id from character_core_archive`);
  const have = new Set(existing.map((row) => row.tab_id));
  const at = Date.now();
  for (const character of listHubCharacters()) {
    if (!character.tabId || have.has(character.tabId) || character.coreRebuild === CORE_REBUILD) continue;
    await sql.query(
      `insert into character_core_archive (tab_id, at, payload) values ($1,$2,$3) on conflict (tab_id) do nothing`,
      [character.tabId, at, JSON.stringify(stripArchive(character))],
    );
  }
}

async function archiveCharacter(character: Character) {
  const sql = await archiveTable();
  await sql.query(
    `insert into character_core_archive (tab_id, at, payload) values ($1,$2,$3) on conflict (tab_id) do nothing`,
    [character.tabId, Date.now(), JSON.stringify(stripArchive(character))],
  );
  const rows = await sql.query<{ tab_id: string }>(`select tab_id from character_core_archive where tab_id = $1`, [character.tabId]);
  if (!rows.length) throw new Error("舊檔還沒備份，沒有寫入");
}

const score = z.number().int().min(0).max(12);

export const commitCoreRebuildFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      clerkPin: z.string().max(12).optional(),
      name: z.string().min(1).max(80),
      gender: z.enum(["男", "女"]),
      height: z.string().min(2).max(20),
      physique: z.string().max(40),
      origin: z.string().max(40),
      alignment: z.string().max(20),
      legality: z.string().max(20),
      bio: z.string().max(2000),
      traits: z.array(z.string().max(40)).max(6),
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
    const admin = data.clerkPin === ADMIN_PIN;
    const owns = admin || (Boolean(context.userId) && (await ownsCharacter(context.userId, data.id)));
    if (!owns) throw new Error("只有這個角色的主人能更新檔案");
    await ensureHubLoaded();
    await ensureCoreArchive();
    const character = findHubCharacter(data.id);
    if (!character) throw new Error("找不到角色");
    if (character.coreRebuild === CORE_REBUILD) throw new Error("這張角色已經重整過");
    await archiveCharacter(character);
    const answers: RebuildAnswers = {
      name: data.name,
      gender: data.gender,
      height: data.height,
      physique: data.physique,
      origin: data.origin,
      alignment: data.alignment,
      legality: data.legality,
      bio: data.bio,
      traits: data.traits,
      scores: data.scores,
      skill1: data.skill1,
      skill2: data.skill2,
      weak: data.weak,
    };
    for (const name of ATTR_NAMES) {
      if (!Number.isFinite(answers.scores[name])) throw new Error("六項能力還沒分配完");
    }
    const next = applyCoreRebuild(character, answers);
    if (next.tabId !== character.tabId) throw new Error("角色編號不能改");
    const at = Date.now();
    writeHubCharacter(next, "play", at, { replaceCard: true });
    await savePlaySnapshot(next, at);
    await flushHub();
    return { id: next.tabId, name: next.name };
  });

export const downloadCoreArchiveFn = createServerFn({ method: "POST" })
  .validator(z.object({ clerkPin: z.string().max(12) }))
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以看重整前檔案");
    await ensureCoreArchive();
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
