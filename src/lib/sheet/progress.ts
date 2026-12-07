import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";
import type { Character } from "./types.ts";
import { ensureCharacter } from "./parse.ts";
import { ensureHubLoaded, findHubCharacter, listHubCharacters, writeHubCharacter } from "./hub.ts";
import { savePlaySnapshot } from "./play-db.ts";
import { downtimeOf } from "./upgrade.ts";
import { grantOwnerLook } from "./account.ts";
import { citizenOf } from "./citizen.ts";
import { listNpcBonds, listNpcs, setNpcBond } from "./npc-db.ts";

export type UpgradeSave = { level: number; at: number };
export type PlayerRow = {
  tabId: string;
  name: string;
  citizenId: string;
  charges: number;
  level: number;
  saves: UpgradeSave[];
  unlocked: string[];
};
export type NpcGift = {
  id: string;
  npcId: string;
  minLevel: number;
  kind: "item" | "cash" | "intro";
  payload: string;
  chance: number;
};

async function ensureTables() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists upgrade_charge (
      tab_id text primary key,
      charges integer not null default 0
    )`,
  );
  await sql.query(
    `create table if not exists upgrade_save (
      tab_id text not null,
      level integer not null,
      at bigint not null,
      snapshot text not null,
      primary key (tab_id, level)
    )`,
  );
  await sql.query(
    `create table if not exists npc_gifts (
      id text primary key,
      npc_id text not null,
      min_level integer not null,
      kind text not null,
      payload text not null,
      chance integer not null
    )`,
  );
}

function snapOf(character: Character) {
  return JSON.stringify({
    ...character,
    portrait: null,
    bodyPortrait: null,
    zoomPortrait: null,
    wornBody: null,
    wornZoom: null,
    motionPortrait: null,
  });
}

function restoreCharacter(current: Character, raw: string) {
  const saved = JSON.parse(raw) as Character;
  return ensureCharacter({
    ...current,
    ...saved,
    tabId: current.tabId,
    portrait: current.portrait,
    bodyPortrait: current.bodyPortrait,
    zoomPortrait: current.zoomPortrait,
    wornBody: current.wornBody,
    wornZoom: current.wornZoom,
    motionPortrait: current.motionPortrait,
  });
}

async function chargesOf(tabId: string) {
  const sql = await getSql();
  const rows = await sql.query<{ charges: number | string }>(
    `select charges from upgrade_charge where tab_id = $1`,
    [tabId],
  );
  return Math.max(0, Number(rows[0]?.charges) || 0);
}

async function setCharges(tabId: string, charges: number) {
  const sql = await getSql();
  const next = Math.max(0, Math.round(charges));
  await sql.query(
    `insert into upgrade_charge (tab_id, charges) values ($1,$2)
     on conflict (tab_id) do update set charges = excluded.charges`,
    [tabId, next],
  );
  return next;
}

async function savesOf(tabId: string): Promise<Array<UpgradeSave & { snapshot: string }>> {
  const sql = await getSql();
  const rows = await sql.query<{ level: number | string; at: number | string; snapshot: string }>(
    `select level, at, snapshot from upgrade_save where tab_id = $1 order by level`,
    [tabId],
  );
  return rows.map((row) => ({
    level: Number(row.level) || 0,
    at: Number(row.at) || 0,
    snapshot: row.snapshot || "",
  }));
}

async function putSave(tabId: string, level: number, at: number, snapshot: string) {
  const sql = await getSql();
  await sql.query(
    `insert into upgrade_save (tab_id, level, at, snapshot) values ($1,$2,$3,$4)
     on conflict (tab_id, level) do update set at = excluded.at, snapshot = excluded.snapshot`,
    [tabId, level, at, snapshot],
  );
}

function liveCharacter(id: string) {
  const found = findHubCharacter(id);
  if (!found) return null;
  return ensureCharacter(found);
}

async function writeBack(character: Character) {
  const at = Date.now();
  const stored = writeHubCharacter(character, "play", at, { replaceCard: true });
  await savePlaySnapshot(stored, at);
  return ensureCharacter({ ...stored, playUpdatedAt: at });
}

export async function rollNpcGifts(tabId: string, character: Character) {
  await ensureTables();
  const bonds = await listNpcBonds(tabId);
  const npcs = await listNpcs();
  const gifts = await listNpcGifts();
  const notes: string[] = [];
  let next = character;
  for (const npc of npcs) {
    const bond = bonds.find((row) => row.npcId === npc.id);
    if (!bond) continue;
    const options = gifts.filter((gift) => gift.npcId === npc.id && bond.level >= gift.minLevel);
    const bag = [...options].sort(() => Math.random() - 0.5);
    for (const gift of bag) {
      if (Math.random() * 100 >= gift.chance) continue;
      if (gift.kind === "item" && gift.payload) {
        next = { ...next, items: [...next.items, gift.payload].slice(0, 40) };
        notes.push(`${npc.name} 送來 ${gift.payload}`);
      } else if (gift.kind === "cash") {
        const amount = Math.max(0, Math.round(Number(gift.payload) || 0));
        const downtime = downtimeOf(next);
        next = { ...next, downtime: { ...downtime, cash: downtime.cash + amount } };
        notes.push(`${npc.name} 送來現金 ${amount}`);
      } else if (gift.kind === "intro" && gift.payload) {
        const other = npcs.find((row) => row.id === gift.payload || row.name === gift.payload);
        if (!other || other.id === npc.id) break;
        const known = bonds.some((row) => row.npcId === other.id) || notes.some((line) => line.includes(other.name));
        if (!known) {
          await setNpcBond(tabId, other.id, { level: 1 });
          notes.push(`${npc.name} 介紹了 ${other.name}`);
        }
      }
      break;
    }
  }
  return { character: next, notes };
}

export async function listNpcGifts(): Promise<NpcGift[]> {
  await ensureTables();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string;
    npc_id: string;
    min_level: number | string;
    kind: string;
    payload: string;
    chance: number | string;
  }>(`select id, npc_id, min_level, kind, payload, chance from npc_gifts order by npc_id, min_level`);
  return rows.map((row) => ({
    id: row.id,
    npcId: row.npc_id,
    minLevel: Number(row.min_level) || 0,
    kind: row.kind === "cash" || row.kind === "intro" ? row.kind : "item",
    payload: row.payload || "",
    chance: Math.min(100, Math.max(0, Number(row.chance) || 0)),
  }));
}

async function boardRows(): Promise<PlayerRow[]> {
  await ensureHubLoaded();
  await ensureTables();
  const cards = listHubCharacters();
  const out: PlayerRow[] = [];
  for (const card of cards) {
    const tabId = card.tabId;
    const saves = await savesOf(tabId);
    const look = downtimeOf(card).look;
    out.push({
      tabId,
      name: card.name,
      citizenId: citizenOf(card.origin, tabId, card.citizenId),
      charges: await chargesOf(tabId),
      level: saves.reduce((max, row) => Math.max(max, row.level), 0),
      saves: saves.map((row) => ({ level: row.level, at: row.at })),
      unlocked: look.unlocked ?? [],
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
}

export const listUpgradeBoardFn = createServerFn({ method: "GET" }).handler(async () => boardRows());

export const grantUpgradeFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ ids: z.array(z.string().min(1).max(80)).min(1).max(40) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureHubLoaded();
    await ensureTables();
    const at = Date.now();
    for (const id of data.ids) {
      const character = liveCharacter(id);
      if (!character) continue;
      const tabId = character.tabId;
      const saves = await savesOf(tabId);
      if (!saves.some((row) => row.level === 0)) {
        await putSave(tabId, 0, at, snapOf(character));
      }
      await setCharges(tabId, (await chargesOf(tabId)) + 1);
      const { creditOwnerTokens } = await import("./account.ts");
      await creditOwnerTokens(tabId, 2);
    }
    return boardRows();
  });

export const setPlayerUnlockFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80), unlocked: z.array(z.string().max(80)).max(80) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureHubLoaded();
    const character = liveCharacter(data.id);
    if (!character) return boardRows();
    const downtime = downtimeOf(character);
    const unlocked = [...new Set(data.unlocked.map((row) => row.trim()).filter(Boolean))].slice(0, 80);
    await writeBack({ ...character, downtime: { ...downtime, look: { ...downtime.look, unlocked } } });
    return boardRows();
  });

export const setLookGrantFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80), lookId: z.string().min(1).max(80), on: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureHubLoaded();
    const character = liveCharacter(data.id);
    if (!character) throw new Error("找不到角色");
    const downtime = downtimeOf(character);
    const look = downtime.look;
    const unlocked = new Set(look?.unlocked ?? []);
    const blocked = new Set(look?.blocked ?? []);
    if (data.on) {
      unlocked.add(data.lookId);
      blocked.delete(data.lookId);
    } else {
      unlocked.delete(data.lookId);
      blocked.add(data.lookId);
    }
    await writeBack({
      ...character,
      downtime: { ...downtime, look: { ...look, unlocked: [...unlocked], blocked: [...blocked] } },
    });
    const handle = await grantOwnerLook(character.tabId, data.lookId, data.on);
    return { ok: true as const, handle };
  });

export const revertUpgradeFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80), level: z.number().int().min(0).max(99) }))
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    await ensureTables();
    const character = liveCharacter(data.id);
    if (!character) return boardRows();
    const saves = await savesOf(character.tabId);
    const hit = saves.find((row) => row.level === data.level);
    if (!hit) return boardRows();
    await writeBack(restoreCharacter(character, hit.snapshot));
    const sql = await getSql();
    await sql.query(`delete from upgrade_save where tab_id = $1 and level > $2`, [character.tabId, data.level]);
    return boardRows();
  });

export const finishUpgradeFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80), character: z.object({ tabId: z.string(), name: z.string() }).passthrough() }))
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    await ensureTables();
    const current = liveCharacter(data.id);
    if (!current) throw new Error("找不到角色");
    const charges = await chargesOf(current.tabId);
    if (charges < 1) throw new Error("沒有升級行動");
    const incoming = ensureCharacter(data.character as Character);
    const gifted = await rollNpcGifts(current.tabId, { ...current, ...incoming, tabId: current.tabId });
    const saves = await savesOf(current.tabId);
    const at = Date.now();
    if (!saves.some((row) => row.level === 0)) await putSave(current.tabId, 0, at, snapOf(current));
    const level = saves.reduce((max, row) => Math.max(max, row.level), 0) + 1;
    const stored = await writeBack(gifted.character);
    await putSave(current.tabId, level, at, snapOf(stored));
    const left = await setCharges(current.tabId, charges - 1);
    return { character: stored, notes: gifted.notes, charges: left, level };
  });

export const undoUpgradeFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    await ensureTables();
    const character = liveCharacter(data.id);
    if (!character) throw new Error("找不到角色");
    const saves = await savesOf(character.tabId);
    const level = saves.reduce((max, row) => Math.max(max, row.level), 0);
    if (level <= 0) throw new Error("沒有可退回的等級");
    const prev = saves.find((row) => row.level === level - 1);
    if (!prev) throw new Error("找不到上一級");
    const stored = await writeBack(restoreCharacter(character, prev.snapshot));
    const sql = await getSql();
    await sql.query(`delete from upgrade_save where tab_id = $1 and level >= $2`, [character.tabId, level]);
    const charges = await setCharges(character.tabId, (await chargesOf(character.tabId)) + 1);
    return { character: stored, charges, level: level - 1 };
  });

const GiftInput = z.object({
  id: z.string().max(80).optional(),
  npcId: z.string().min(1).max(80),
  minLevel: z.number().int().min(-8).max(8),
  kind: z.enum(["item", "cash", "intro"]),
  payload: z.string().max(80),
  chance: z.number().int().min(0).max(100),
});

export const listNpcGiftsFn = createServerFn({ method: "GET" }).handler(async () => listNpcGifts());

export const saveNpcGiftFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(GiftInput)
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTables();
    const sql = await getSql();
    const id = (data.id || `${data.npcId}-${Date.now().toString(36)}`).slice(0, 80);
    await sql.query(
      `insert into npc_gifts (id, npc_id, min_level, kind, payload, chance) values ($1,$2,$3,$4,$5,$6)
       on conflict (id) do update set
         npc_id = excluded.npc_id,
         min_level = excluded.min_level,
         kind = excluded.kind,
         payload = excluded.payload,
         chance = excluded.chance`,
      [id, data.npcId, data.minLevel, data.kind, data.payload.trim().slice(0, 80), data.chance],
    );
    return listNpcGifts();
  });

export const deleteNpcGiftFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTables();
    const sql = await getSql();
    await sql.query(`delete from npc_gifts where id = $1`, [data.id]);
    return listNpcGifts();
  });
