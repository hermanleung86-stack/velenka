import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";
import type { Grid } from "./parse.ts";
import type { Armor, Character, Weapon } from "./types.ts";

export type EquipCatalog = {
  weapons: Weapon[];
  armors: Armor[];
  items: string[];
};

export const EMPTY_WEAPON: Weapon = {
  name: "",
  range: "",
  damage: "",
  maxDamage: "",
  req: "",
  law: "",
};

export const EMPTY_ARMOR: Armor = {
  name: "",
  armor: "0",
  req: "",
  law: "",
  slot: "body",
};

export function emptyArmor(slot: "body" | "shield"): Armor {
  return { name: "", armor: "0", req: "", law: "", slot };
}

export function isShieldPiece(armor: Armor) {
  return armor.slot === "shield" || /盾/.test(armor.name);
}

export function normalizeArmorSlots(armors: Armor[]): Armor[] {
  const body = armors.find((row) => row.slot !== "shield") ?? emptyArmor("body");
  const shield = armors.find((row) => row.slot === "shield") ?? emptyArmor("shield");
  return [
    { ...emptyArmor("body"), ...body, slot: "body" },
    { ...emptyArmor("shield"), ...shield, slot: "shield" },
  ];
}

function reqNum(value: string) {
  const n = Number(String(value ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function wornPiece(piece: Armor) {
  return Boolean(piece?.name) && !/無護甲|無盾/.test(piece.name);
}

export function armorPenalty(armors: Armor[]) {
  return armors.reduce((sum, piece) => (wornPiece(piece) ? sum + reqNum(piece.req) : sum), 0);
}

export function armorAffectsSkill(skill: string) {
  return /體術|靈巧/.test(skill);
}

export function effectiveSkill(skill: string, value: number, penalty: number) {
  const base = Math.round(Number(value) || 0);
  return armorAffectsSkill(skill) ? base + penalty : base;
}

export function effectiveInitiative(initiative: number, penalty: number) {
  return Math.round(Number(initiative) || 0) + penalty;
}

export function formatPenalty(n: number) {
  const value = Math.round(Number(n) || 0);
  if (!value) return "0";
  return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
}

export function withArmorTotal(character: Character): Character {
  const slots = normalizeArmorSlots(character.armors);
  const armor = slots.reduce((sum, piece) => {
    if (!wornPiece(piece)) return sum;
    const n = Number(piece.armor);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
  return { ...character, armors: slots, armor };
}

export function parseEquipCatalog(grid: Grid): EquipCatalog {
  const weapons: Weapon[] = [];
  const armors: Armor[] = [];
  const items: string[] = [];
  const seenW = new Set<string>();
  const seenA = new Set<string>();
  const seenI = new Set<string>();
  for (const row of grid) {
    const name = String(row[0] ?? "").trim();
    const damage = String(row[2] ?? "").trim();
    if (name && /d\d/i.test(damage) && !seenW.has(name)) {
      seenW.add(name);
      weapons.push({
        name,
        range: String(row[1] ?? "").trim(),
        damage,
        maxDamage: String(row[3] ?? "").trim(),
        law: String(row[4] ?? "").trim(),
        req: String(row[5] ?? "").trim(),
      });
    }
    const armorName = String(row[6] ?? "").trim();
    if (armorName && !seenA.has(armorName)) {
      seenA.add(armorName);
      armors.push({
        name: armorName,
        armor: String(row[7] ?? "0").trim() || "0",
        req: String(row[8] ?? "").trim(),
        law: String(row[9] ?? "").trim(),
        slot: "body",
      });
    }
    const shieldName = String(row[11] ?? "").trim();
    if (shieldName && !seenA.has(`s:${shieldName}`)) {
      seenA.add(`s:${shieldName}`);
      armors.push({
        name: shieldName,
        armor: String(row[12] ?? "0").trim() || "0",
        req: String(row[13] ?? "").trim(),
        law: String(row[14] ?? "").trim(),
        slot: "shield",
      });
    }
    const item = String(row[16] ?? "").trim();
    if (item && item.length <= 16 && !seenI.has(item)) {
      seenI.add(item);
      items.push(item);
    }
  }
  return { weapons, armors, items };
}

export type CatalogKind = "craft" | "shop" | "surgery";

export type CatalogItem = {
  id: string;
  kind: CatalogKind;
  name: string;
  category: string;
  price: number;
  need: number;
  recipe: string;
};

export const SHOP_CATS = ["食物", "飲品", "日用", "裝備", "票券"] as const;

const CRAFT = [
  ["bandage", "普通物品", "繃帶", 15, 0, ""],
  ["ration", "普通物品", "乾糧", 8, 0, ""],
  ["rope", "普通物品", "繩索", 18, 0, ""],
  ["notebook", "普通物品", "空白筆記本", 12, 0, ""],
  ["salve", "藥劑", "止血藥", 50, 2, "止血配方"],
  ["tonic", "藥劑", "提神劑", 40, 3, "提神配方"],
  ["antidote", "藥劑", "解毒劑", 80, 4, "解毒配方"],
  ["cell", "科技物品", "備用電池", 40, 2, "電池圖"],
  ["bug", "科技物品", "簡易竊聽器", 100, 4, "竊聽圖"],
  ["talisman", "術力物品", "符紙", 30, 3, "符紙圖"],
  ["charge", "術力物品", "充能石", 150, 5, "充能圖"],
  ["papers", "特殊物品", "偽造證件", 200, 4, "證件圖"],
  ["salt", "神秘學物品", "封印鹽", 40, 4, "鹽圖"],
  ["bones", "神秘學物品", "骨籤", 60, 5, "骨籤圖"],
] as const;

const SHOP = [
  ["bread", "麵包", 15, "食物"],
  ["water", "水", 5, "飲品"],
  ["ticket", "車票", 40, "票券"],
  ["bandage-s", "繃帶", 30, "日用"],
  ["lamp", "手電筒", 200, "裝備"],
  ["wine", "藥酒", 100, "飲品"],
  ["coat", "大衣", 800, "裝備"],
  ["umbrella", "傘", 35, "日用"],
  ["burger", "漢堡", 40, "食物"],
  ["cola", "可樂", 10, "飲品"],
  ["rice", "白飯", 20, "食物"],
  ["bun", "饅頭", 12, "食物"],
  ["roast", "燒味飯", 80, "食物"],
  ["tart", "蛋撻", 25, "食物"],
  ["tea", "熱茶", 8, "飲品"],
  ["milk", "牛奶", 15, "飲品"],
  ["coffee", "咖啡", 20, "飲品"],
  ["soap", "肥皂", 12, "日用"],
  ["towel", "毛巾", 25, "日用"],
  ["needle", "針線", 18, "日用"],
  ["candle", "蠟燭", 8, "日用"],
  ["knife", "小刀", 180, "裝備"],
  ["boots", "皮靴", 450, "裝備"],
  ["bag", "布袋", 60, "裝備"],
  ["glove", "手套", 90, "裝備"],
  ["ferry", "渡船票", 60, "票券"],
  ["inn", "旅店一晚", 200, "票券"],
  ["show", "戲票", 80, "票券"],
] as const;

const OLD_SHOP_PRICE: Record<string, number[]> = {
  bread: [1, 20],
  water: [1, 8],
  ticket: [1, 30],
  "bandage-s": [1, 25],
  lamp: [2, 120],
  wine: [2, 80],
  coat: [3, 350],
  umbrella: [2, 45],
};

async function ensureTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists upgrade_catalog (
      id text primary key,
      kind text not null,
      name text not null,
      category text not null default '',
      price integer not null default 0,
      need integer not null default 0,
      sort integer not null
    )`,
  );
  await sql.query(`alter table upgrade_catalog add column if not exists recipe text not null default ''`);
  const rows = await sql.query<{ n: number }>(`select count(*)::int as n from upgrade_catalog`);
  if (Number(rows[0]?.n) > 0) {
    for (const [id, previous] of Object.entries(OLD_SHOP_PRICE)) {
      const next = SHOP.find((row) => row[0] === id);
      if (!next) continue;
      for (const oldPrice of previous) {
        await sql.query(`update upgrade_catalog set price = $2 where id = $1 and kind = 'shop' and price = $3`, [
          id,
          next[2],
          oldPrice,
        ]);
      }
    }
    for (const oldPrice of [3, 300]) {
      await sql.query(`update upgrade_catalog set price = 2000 where id = 'surgery' and kind = 'surgery' and price = $1`, [
        oldPrice,
      ]);
    }
    await sql.query(`create table if not exists upgrade_catalog_flag (id text primary key)`);
    const flagged = await sql.query<{ id: string }>(`select id from upgrade_catalog_flag where id = 'craft-v1'`);
    if (flagged.length === 0) {
      for (const row of CRAFT) {
        await sql.query(
          `update upgrade_catalog set price = $2 where id = $1 and kind = 'craft' and price = 0`,
          [row[0], row[3]],
        );
        await sql.query(
          `update upgrade_catalog set recipe = $2 where id = $1 and kind = 'craft' and recipe = ''`,
          [row[0], row[5]],
        );
      }
      for (const row of SHOP) {
        await sql.query(
          `update upgrade_catalog set category = $2 where id = $1 and kind = 'shop' and category = ''`,
          [row[0], row[3]],
        );
      }
      await sql.query(`insert into upgrade_catalog_flag (id) values ('craft-v1')`);
    }
    const present = await sql.query<{ id: string }>(`select id from upgrade_catalog`);
    const have = new Set(present.map((row) => row.id));
    const maxRows = await sql.query<{ n: number }>(`select coalesce(max(sort), 0) as n from upgrade_catalog`);
    let sort = Number(maxRows[0]?.n) || 0;
    for (const row of SHOP) {
      if (have.has(row[0])) continue;
      sort += 1;
      await sql.query(
        `insert into upgrade_catalog (id, kind, name, category, price, need, sort, recipe) values ($1,'shop',$2,$3,$4,0,$5,'')`,
        [row[0], row[1], row[3], row[2], sort],
      );
    }
    return;
  }
  let sort = 0;
  for (const row of CRAFT) {
    await sql.query(
      `insert into upgrade_catalog (id, kind, name, category, price, need, sort, recipe) values ($1,'craft',$2,$3,$4,$5,$6,$7)`,
      [row[0], row[2], row[1], row[3], row[4], sort, row[5]],
    );
    sort += 1;
  }
  for (const row of SHOP) {
    await sql.query(
      `insert into upgrade_catalog (id, kind, name, category, price, need, sort, recipe) values ($1,'shop',$2,$3,$4,0,$5,'')`,
      [row[0], row[1], row[3], row[2], sort],
    );
    sort += 1;
  }
  await sql.query(
    `insert into upgrade_catalog (id, kind, name, category, price, need, sort, recipe) values ('surgery','surgery','整容','',2000,0,$1,'')`,
    [sort],
  );
}

function mapRow(row: {
  id: string;
  kind: string;
  name: string;
  category: string;
  price: number;
  need: number;
  recipe?: string | null;
}): CatalogItem {
  const kind = row.kind === "shop" || row.kind === "surgery" ? row.kind : "craft";
  return {
    id: row.id,
    kind,
    name: row.name,
    category: row.category || "",
    price: Number(row.price) || 0,
    need: Number(row.need) || 0,
    recipe: String(row.recipe ?? ""),
  };
}

export const listCatalogFn = createServerFn({ method: "GET" }).handler(async () => {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string;
    kind: string;
    name: string;
    category: string;
    price: number;
    need: number;
    recipe: string | null;
  }>(`select id, kind, name, category, price, need, recipe from upgrade_catalog order by sort, name`);
  return rows.map(mapRow);
});

const Input = z.object({
  id: z.string().max(40).optional(),
  kind: z.enum(["craft", "shop", "surgery"]),
  name: z.string().min(1).max(60),
  category: z.string().max(24),
  price: z.number().int().min(0).max(9999),
  need: z.number().int().min(0).max(12),
  recipe: z.string().max(40).optional(),
});

export const saveCatalogFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(Input)
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    const sql = await getSql();
    const id = data.id?.trim() || `${data.kind}-${Date.now().toString(36)}`;
    const name = data.name.trim();
    const category = data.category.trim();
    const recipe = (data.recipe ?? "").trim();
    const found = await sql.query<{ id: string }>(`select id from upgrade_catalog where id = $1`, [id]);
    if (found.length > 0) {
      await sql.query(
        `update upgrade_catalog set kind = $2, name = $3, category = $4, price = $5, need = $6, recipe = $7 where id = $1`,
        [id, data.kind, name, category, data.price, data.need, recipe],
      );
    } else {
      const maxRows = await sql.query<{ n: number }>(
        `select coalesce(max(sort), -1) + 1 as n from upgrade_catalog`,
      );
      const sort = Number(maxRows[0]?.n) || 0;
      await sql.query(
        `insert into upgrade_catalog (id, kind, name, category, price, need, sort, recipe) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, data.kind, name, category, data.price, data.need, sort, recipe],
      );
    }
    return { id };
  });

export const deleteCatalogFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(40) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureTable();
    const sql = await getSql();
    await sql.query(`delete from upgrade_catalog where id = $1`, [data.id]);
    return { ok: true };
  });
