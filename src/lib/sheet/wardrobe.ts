import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
import { EXTRA_LOOKS, gachaLook } from "./look-catalog.ts";
import { LOOK_RENAMES } from "./look-color.ts";

export type WardrobeGender = "男" | "女" | "通用";

export type WardrobeKind = "表情" | "髮型" | "帽子" | "衣服" | "外套" | "動作" | "鞋子" | "飾物" | "套裝" | "背景" | "動態";

export type WardrobeCard = {
  id: string;
  name: string;
  gender: WardrobeGender;
  kind: WardrobeKind;
  note: string;
  unlock: string;
  src: string;
  /** On the player shelf. Unlisted items stay in the GM desk only. */
  listed: boolean;
  ready: boolean;
  updatedAt: number;
};

const Gender = z.enum(["男", "女", "通用"]);
const Kind = z.enum(["表情", "髮型", "帽子", "衣服", "外套", "動作", "鞋子", "飾物", "套裝", "背景", "動態"]);

export const BASIC_LOOKS: Array<{
  kind: WardrobeKind;
  name: string;
  gender: WardrobeGender;
  unlock: string;
  src?: string;
  note?: string;
}> = [
  { kind: "衣服", name: "深藍男校服", gender: "男", unlock: "" },
  { kind: "衣服", name: "深藍女校服", gender: "女", unlock: "" },
  { kind: "衣服", name: "黑色紳士服", gender: "男", unlock: "" },
  { kind: "衣服", name: "米色淑女服", gender: "女", unlock: "" },
  { kind: "衣服", name: "卡其便服", gender: "通用", unlock: "" },
  { kind: "衣服", name: "灰色運動服", gender: "通用", unlock: "" },
  { kind: "衣服", name: "白色睡衣", gender: "通用", unlock: "" },
  { kind: "衣服", name: "深灰大衣", gender: "通用", unlock: "" },
  { kind: "髮型", name: "黑色齊耳短髮", gender: "通用", unlock: "" },
  { kind: "髮型", name: "深棕層次短髮", gender: "通用", unlock: "" },
  { kind: "髮型", name: "棕色側分短髮", gender: "通用", unlock: "" },
  { kind: "髮型", name: "黑色寸頭", gender: "通用", unlock: "" },
  { kind: "髮型", name: "金色精靈短髮", gender: "通用", unlock: "" },
  { kind: "髮型", name: "黑色直長髮", gender: "通用", unlock: "" },
  { kind: "髮型", name: "棕色大波浪", gender: "通用", unlock: "" },
  { kind: "髮型", name: "深棕齊腰長髮", gender: "通用", unlock: "" },
  { kind: "髮型", name: "淺棕低髻", gender: "通用", unlock: "" },
  { kind: "髮型", name: "白色高髻", gender: "通用", unlock: "" },
  { kind: "髮型", name: "淺棕高馬尾", gender: "通用", unlock: "" },
  { kind: "髮型", name: "淺棕低馬尾", gender: "通用", unlock: "" },
  { kind: "髮型", name: "淺棕側編", gender: "通用", unlock: "" },
  { kind: "髮型", name: "淺棕雙麻花", gender: "通用", unlock: "" },
  { kind: "髮型", name: "赤色長髮", gender: "通用", unlock: "改變外觀" },
  { kind: "動作", name: "站立", gender: "通用", unlock: "" },
  { kind: "動作", name: "坐著", gender: "通用", unlock: "" },
  { kind: "動作", name: "行走", gender: "通用", unlock: "" },
  { kind: "動作", name: "奔跑", gender: "通用", unlock: "" },
  { kind: "動作", name: "揮手", gender: "通用", unlock: "" },
  { kind: "動作", name: "持械", gender: "通用", unlock: "武器" },
  { kind: "表情", name: "微笑", gender: "通用", unlock: "" },
  { kind: "表情", name: "冷臉", gender: "通用", unlock: "" },
  { kind: "表情", name: "生氣", gender: "通用", unlock: "" },
  { kind: "表情", name: "驚訝", gender: "通用", unlock: "" },
  { kind: "表情", name: "傷心", gender: "通用", unlock: "" },
  { kind: "帽子", name: "深藍棒球帽", gender: "通用", unlock: "" },
  { kind: "帽子", name: "黑色禮帽", gender: "通用", unlock: "" },
  { kind: "帽子", name: "紅色毛線帽", gender: "通用", unlock: "" },
  { kind: "帽子", name: "深灰兜帽", gender: "通用", unlock: "" },
  { kind: "鞋子", name: "皮鞋", gender: "通用", unlock: "" },
  { kind: "鞋子", name: "靴", gender: "通用", unlock: "" },
  { kind: "鞋子", name: "運動鞋", gender: "通用", unlock: "" },
  { kind: "鞋子", name: "涼鞋", gender: "通用", unlock: "" },
  { kind: "飾物", name: "黑色眼鏡", gender: "通用", unlock: "" },
  { kind: "飾物", name: "金色耳環", gender: "通用", unlock: "" },
  { kind: "飾物", name: "金色項鍊", gender: "通用", unlock: "" },
  { kind: "飾物", name: "紅色圍巾", gender: "通用", unlock: "" },
  { kind: "動態", name: "揮手", gender: "通用", unlock: "" },
  { kind: "動態", name: "點頭", gender: "通用", unlock: "" },
  { kind: "動態", name: "鞠躬", gender: "通用", unlock: "" },
  { kind: "背景", name: "學校", gender: "通用", unlock: "", src: "/scenes/school.jpg" },
  { kind: "背景", name: "餐廳", gender: "通用", unlock: "", src: "/scenes/restaurant.jpg" },
  { kind: "背景", name: "戰場", gender: "通用", unlock: "", src: "/scenes/battlefield.jpg" },
  { kind: "背景", name: "廢墟", gender: "通用", unlock: "", src: "/scenes/ruins.jpg" },
  { kind: "背景", name: "鬧市", gender: "通用", unlock: "", src: "/scenes/downtown.jpg" },
  { kind: "背景", name: "鬼屋", gender: "通用", unlock: "", src: "/scenes/haunted.jpg" },
  { kind: "背景", name: "教室", gender: "通用", unlock: "", src: "/scenes/classroom.jpg" },
  { kind: "背景", name: "夜景", gender: "通用", unlock: "", src: "/scenes/night.jpg" },
  { kind: "背景", name: "山林", gender: "通用", unlock: "", src: "/scenes/forest.jpg" },
  { kind: "背景", name: "貧民區", gender: "通用", unlock: "", src: "/scenes/slum.jpg" },
  { kind: "背景", name: "宴會", gender: "通用", unlock: "", src: "/scenes/banquet.jpg" },
  { kind: "背景", name: "水墨夜城", gender: "通用", unlock: "", src: "/scenes/ink-night.jpg", note: "水墨" },
  { kind: "背景", name: "油畫碼頭", gender: "通用", unlock: "", src: "/scenes/oil-dock.jpg", note: "油畫" },
  { kind: "背景", name: "水彩雨巷", gender: "通用", unlock: "", src: "/scenes/watercolor-lane.jpg", note: "水彩" },
  { kind: "背景", name: "像素街道", gender: "通用", unlock: "", src: "/scenes/pixel-street.jpg", note: "像素" },
  { kind: "背景", name: "霓虹巷", gender: "通用", unlock: "", src: "/scenes/neon-alley.jpg", note: "賽博" },
  { kind: "背景", name: "黑白諾爾", gender: "通用", unlock: "", src: "/scenes/noir-hall.jpg", note: "黑白電影" },
  { kind: "背景", name: "浮世繪港", gender: "通用", unlock: "", src: "/scenes/ukiyoe-port.jpg", note: "浮世繪" },
  { kind: "背景", name: "繪本校園", gender: "通用", unlock: "", src: "/scenes/storybook-school.jpg", note: "繪本" },
  { kind: "背景", name: "漫畫街頭", gender: "通用", unlock: "", src: "/scenes/comic-street.jpg", note: "漫畫" },
  { kind: "背景", name: "低多邊形廣場", gender: "通用", unlock: "", src: "/scenes/lowpoly-plaza.jpg", note: "低多邊形" },
  { kind: "背景", name: "鉛筆天台", gender: "通用", unlock: "", src: "/scenes/pencil-roof.jpg", note: "鉛筆" },
  { kind: "背景", name: "版畫教堂", gender: "通用", unlock: "", src: "/scenes/etch-chapel.jpg", note: "版畫" },
  { kind: "背景", name: "動畫黃昏", gender: "通用", unlock: "", src: "/scenes/anime-dusk.jpg", note: "動畫" },
  { kind: "背景", name: "印象公園", gender: "通用", unlock: "", src: "/scenes/impression-park.jpg", note: "印象派" },
  { kind: "背景", name: "紙雕室內", gender: "通用", unlock: "", src: "/scenes/paper-room.jpg", note: "紙雕" },
];

function newId() {
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Two plain starters in each category. Outfits stay locked. */
const BASIC_FOR_ALL: Array<[WardrobeKind, string]> = [
  ["衣服", "卡其便服"],
  ["衣服", "白色睡衣"],
  ["髮型", "黑色齊耳短髮"],
  ["髮型", "黑色直長髮"],
  ["帽子", "深藍棒球帽"],
  ["帽子", "紅色毛線帽"],
  ["鞋子", "運動鞋"],
  ["鞋子", "皮鞋"],
  ["飾物", "黑色眼鏡"],
  ["飾物", "紅色圍巾"],
  ["表情", "微笑"],
  ["表情", "冷臉"],
  ["動作", "站立"],
  ["動作", "行走"],
  ["動態", "點頭"],
  ["動態", "揮手"],
  ["外套", "短外套"],
  ["外套", "風衣"],
  ["背景", "學校"],
  ["背景", "教室"],
];

async function ensureTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists wardrobe_designs (
      id text primary key,
      name text not null,
      gender text not null,
      note text not null default '',
      mime text not null,
      data text not null,
      icon text not null,
      updated_at bigint not null
    )`,
  );
  await sql.query(`alter table wardrobe_designs add column if not exists kind text not null default '衣服'`);
  await sql.query(`alter table wardrobe_designs add column if not exists unlock text not null default ''`);
  await sql.query(`alter table wardrobe_designs add column if not exists src text not null default ''`);
  await sql.query(`alter table wardrobe_designs add column if not exists listed integer not null default 1`);
  const hairRename: Record<string, string> = {
    短髮: "黑色齊耳短髮",
    長髮: "黑色直長髮",
    束髮: "淺棕低髻",
    馬尾: "淺棕高馬尾",
    編髮: "淺棕側編",
    染髮: "赤色長髮",
  };
  for (const [from, to] of Object.entries(hairRename)) {
    await sql.query(
      `update wardrobe_designs set name = $2 where kind = '髮型' and name = $1 and not exists (
         select 1 from wardrobe_designs existing where existing.kind = '髮型' and existing.name = $2
       )`,
      [from, to],
    );
  }
  const colorNames = Object.entries(LOOK_RENAMES).sort((a, b) => b[0].length - a[0].length);
  for (const [from, to] of colorNames) {
    await sql.query(
      `update wardrobe_designs set name = $2 where name = $1 and not exists (
         select 1 from wardrobe_designs existing where existing.name = $2 and existing.kind = wardrobe_designs.kind
       )`,
      [from, to],
    );
  }
  const suits = await sql.query<{ id: string; note: string }>(`select id, note from wardrobe_designs where note like '%／%'`);
  for (const row of suits) {
    const next = row.note
      .split("／")
      .map((part) => {
        const body = part.slice(1);
        const renamed = LOOK_RENAMES[body];
        return renamed ? `${part.slice(0, 1)}${renamed}` : part;
      })
      .join("／");
    if (next !== row.note) await sql.query(`update wardrobe_designs set note = $2 where id = $1`, [row.id, next]);
  }
  for (const item of [...BASIC_LOOKS, ...EXTRA_LOOKS]) {
    const found = await sql.query<{ id: string }>(
      `select id from wardrobe_designs where kind = $1 and name = $2 limit 1`,
      [item.kind, item.name],
    );
    if (found[0]) continue;
    await sql.query(
      `insert into wardrobe_designs (id, name, gender, note, mime, data, icon, updated_at, kind, unlock, src)
       values ($1,$2,$3,$4,'','','',$5,$6,$7,$8)`,
      [newId(), item.name, item.gender, item.note ?? "", Date.now(), item.kind, gachaLook(item.kind, item.name) ? "扭蛋" : item.unlock, item.src ?? ""],
    );
  }
  for (const item of EXTRA_LOOKS) {
    if (!gachaLook(item.kind, item.name)) continue;
    await sql.query(
      `update wardrobe_designs set unlock = '扭蛋' where kind = $1 and name = $2 and unlock = ''`,
      [item.kind, item.name],
    );
  }
  for (const [kind, name] of BASIC_FOR_ALL) {
    await sql.query(`update wardrobe_designs set unlock = '基礎' where kind = $1 and name = $2 and unlock = ''`, [kind, name]);
  }
  await sql.query(`update wardrobe_designs set unlock = '未解鎖' where unlock = ''`);
  const { readWardrobeManifest } = await import("./wardrobe-store.ts");
  for (const [key, url] of Object.entries(readWardrobeManifest())) {
    const slash = key.indexOf("/");
    if (slash < 1) continue;
    const kind = key.slice(0, slash);
    const name = LOOK_RENAMES[key.slice(slash + 1)] ?? key.slice(slash + 1);
    await sql.query(
      `update wardrobe_designs set src = $3
       where kind = $1 and name = $2 and length(coalesce(data, '')) < 64`,
      [kind, name, url],
    );
  }
}

function parseImage(dataUrl: string) {
  const match = dataUrl
    .trim()
    .match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) throw new Error("不是有效圖片");
  return { mime: match[1], b64: match[2].replace(/\s+/g, "") };
}

export function unlockKind(value: string): "locked" | "basic" | "mission" | "gacha" | "ending" | "text" {
  if (!value || value === "未解鎖") return "locked";
  if (value === "基礎") return "basic";
  if (value === "扭蛋") return "gacha";
  if (value.startsWith("任務:")) return "mission";
  if (value === "結局") return "ending";
  return "text";
}

export function missionUnlockId(value: string) {
  return value.startsWith("任務:") ? value.slice(3) : "";
}

export function wardrobePath(id: string, icon: boolean, version?: number) {
  const path = `/api/wardrobe/${encodeURIComponent(id)}${icon ? "?icon=1" : ""}`;
  if (!version) return path;
  return `${path}${icon ? "&" : "?"}v=${version}`;
}

export async function loadWardrobeImage(id: string, icon = false) {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{ mime: string; data: string; icon: string }>(
    `select mime, data, icon from wardrobe_designs where id = $1 limit 1`,
    [id.trim()],
  );
  const row = rows[0];
  if (!row) return null;
  const b64 = icon ? row.icon || row.data : row.data;
  const bytes = Uint8Array.from(Buffer.from(b64, "base64"));
  return { bytes, type: icon ? "image/jpeg" : row.mime || "image/png" };
}

export async function listGachaPrizes() {
  await ensureTable();
  const sql = await getSql();
  return sql.query<{ id: string; name: string; kind: string }>(
    `select id, name, kind from wardrobe_designs where unlock = '扭蛋' and listed <> 0 order by name`,
  );
}

export const listWardrobeFn = createServerFn({ method: "GET" }).handler(async () => {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string;
    name: string;
    gender: string;
    note: string;
    updated_at: number | string;
    kind: string;
    unlock: string;
    src: string;
    listed: number | string | boolean;
    bytes: number | string;
  }>(`select id, name, gender, note, updated_at, kind, unlock, src, listed, length(data) as bytes from wardrobe_designs order by updated_at desc, name`);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    gender: (row.gender === "女" || row.gender === "通用" ? row.gender : "男") as WardrobeGender,
    kind: (
      ["表情", "髮型", "帽子", "外套", "動作", "鞋子", "飾物", "套裝", "背景", "動態"].includes(row.kind) ? row.kind : "衣服"
    ) as WardrobeKind,
    note: row.note ?? "",
    unlock: row.unlock ?? "",
    src: row.src ?? "",
    listed: row.listed !== false && row.listed !== 0 && row.listed !== "0" && row.listed !== "f",
    ready: Boolean(row.src) || Number(row.bytes) > 32,
    updatedAt: Number(row.updated_at) || 0,
  }));
});

export const saveWardrobeFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().min(1).max(24),
      gender: Gender,
      kind: Kind.optional(),
      unlock: z.string().max(80).optional(),
      note: z.string().max(160).optional(),
      image: z.string().min(32).max(8_000_000),
      icon: z.string().min(32).max(400_000),
    }),
  )
  .handler(async ({ data }) => {
    const image = parseImage(data.image);
    const icon = parseImage(data.icon);
    if (Buffer.from(image.b64, "base64").byteLength < 64) throw new Error("圖片太小");
    await ensureTable();
    const sql = await getSql();
    const id = newId();
    const at = Date.now();
    await sql.query(
      `insert into wardrobe_designs (id, name, gender, note, mime, data, icon, updated_at, kind, unlock, src)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'')`,
      [
        id,
        data.name.trim(),
        data.gender,
        (data.note ?? "").trim(),
        image.mime,
        image.b64,
        icon.b64,
        at,
        data.kind ?? "衣服",
        (data.unlock ?? "").trim(),
      ],
    );
    const { saveWardrobeFile } = await import("./wardrobe-store.ts");
    const src = saveWardrobeFile(data.kind ?? "衣服", data.name.trim(), image.b64, image.mime);
    await sql.query(`update wardrobe_designs set src = $2 where id = $1`, [id, src ?? ""]);
    return { id, updatedAt: at };
  });

export const patchWardrobeFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(40),
      name: z.string().min(1).max(24),
      unlock: z.string().max(80),
      gender: Gender,
    }),
  )
  .handler(async ({ data }) => {
    await ensureTable();
    const sql = await getSql();
    await sql.query(
      `update wardrobe_designs set name = $2, unlock = $3, gender = $4, updated_at = $5 where id = $1`,
      [data.id, data.name.trim(), data.unlock.trim(), data.gender, Date.now()],
    );
    return { ok: true };
  });

export const setWardrobeListedFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(40), listed: z.boolean() }))
  .handler(async ({ data }) => {
    await ensureTable();
    const sql = await getSql();
    await sql.query(`update wardrobe_designs set listed = $2 where id = $1`, [data.id.trim(), data.listed ? 1 : 0]);
    return { ok: true as const };
  });

export const bulkWardrobeFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ids: z.array(z.string().min(1).max(40)).max(500),
      listed: z.boolean().optional(),
      unlock: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data }) => {
    if (data.ids.length === 0) return { ok: true as const };
    await ensureTable();
    const sql = await getSql();
    const marks = data.ids.map((_, index) => `$${index + 2}`).join(",");
    if (data.listed !== undefined) {
      await sql.query(`update wardrobe_designs set listed = $1 where id in (${marks})`, [
        data.listed ? 1 : 0,
        ...data.ids,
      ]);
    }
    if (data.unlock !== undefined) {
      await sql.query(`update wardrobe_designs set unlock = $1 where id in (${marks})`, [data.unlock.trim(), ...data.ids]);
    }
    return { ok: true as const };
  });

export const fillWardrobeFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(40),
      image: z.string().min(32).max(8_000_000),
      icon: z.string().min(32).max(400_000),
    }),
  )
  .handler(async ({ data }) => {
    const image = parseImage(data.image);
    const icon = parseImage(data.icon);
    await ensureTable();
    const sql = await getSql();
    const at = Date.now();
    await sql.query(
      `update wardrobe_designs set mime = $2, data = $3, icon = $4, updated_at = $5 where id = $1`,
      [data.id, image.mime, image.b64, icon.b64, at],
    );
    const rows = await sql.query<{ kind: string; name: string }>(
      `select kind, name from wardrobe_designs where id = $1 limit 1`,
      [data.id],
    );
    const row = rows[0];
    if (row) {
      const { saveWardrobeFile } = await import("./wardrobe-store.ts");
      const src = saveWardrobeFile(row.kind, row.name, image.b64, image.mime);
      await sql.query(`update wardrobe_designs set src = $2 where id = $1`, [data.id, src ?? ""]);
    }
    return { updatedAt: at };
  });

export const clearWardrobeImageFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(40) }))
  .handler(async ({ data }) => {
    await ensureTable();
    const sql = await getSql();
    await sql.query(
      `update wardrobe_designs set mime = '', data = '', icon = '', src = '', updated_at = $2 where id = $1`,
      [data.id.trim(), Date.now()],
    );
    return { ok: true as const };
  });

export const deleteWardrobeFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(40) }))
  .handler(async ({ data }) => {
    await ensureTable();
    const sql = await getSql();
    await sql.query(`delete from wardrobe_designs where id = $1`, [data.id.trim()]);
    return { ok: true };
  });

async function kindAnchor(kind: string, exceptName: string) {
  if (kind === "背景") return null;
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{ mime: string; data: string; name: string }>(
    `select name, mime, data from wardrobe_designs
     where kind = $1 and name <> $2 and length(data) > 32
     order by case
       when $1 = '表情' and name = '驚訝' then 0
       when $1 = '表情' and name = '傷心' then 1
       when $1 = '髮型' and name in ('棕色大波浪', '淺棕低馬尾') then 0
       else 2
     end, updated_at asc
     limit 1`,
    [kind, exceptName],
  );
  const row = rows[0];
  if (!row?.data) return null;
  return { name: row.name, mime: row.mime || "image/png", b64: row.data };
}

export const generateWardrobeFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().min(1).max(24),
      gender: Gender,
      kind: Kind.optional(),
      note: z.string().max(160).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const key = process.env.XAI_API_KEY?.trim();
    if (!key) throw new Error("這部伺服器還沒有生圖金鑰");
    const kind = data.kind ?? "衣服";
    const label = data.name.trim();
    const wearer = data.gender === "女" ? "an adult woman" : data.gender === "男" ? "an adult man" : "an adult";
    const cut =
      data.gender === "男" && (kind === "衣服" || kind === "外套" || kind === "套裝")
        ? "Cut for an adult man."
        : data.gender === "女" && (kind === "衣服" || kind === "外套" || kind === "套裝")
          ? "Cut for an adult woman."
          : "";
    const pale = /白|象牙|奶油|米色|米白|雪白|乳白|珍珠|银|銀|浅灰|淺灰|ivory|cream|white/i.test(
      `${label} ${data.note ?? ""}`,
    );
    const bg = pale ? "a flat charcoal gray background" : "a flat pure white background";
    const plate: Record<string, { aspect: "1:1" | "3:4" | "16:9"; subject: string }> = {
      表情: {
        aspect: "1:1",
        subject: `ONLY the facial expression "${label}" of the same illustrated young adult as the old 驚訝 icon: messy black hair, pale skin, colored lips. The head is large, the same size as that old icon: hair nearly touches the top and both sides, the chin is close to the bottom, only a short neck, no shoulders and no shirt. ${bg[0]!.toUpperCase()}${bg.slice(1)}, not beige and not cream. Forbidden: a small head, a floating head in empty space, a plastic mannequin, a bald dummy, a photoreal face, a second picture, text.`,
      },
      髮型: {
        aspect: "1:1",
        subject: `ONLY the hairstyle "${label}" on the same mannequin head used for 棕色大波浪 and 淺棕低馬尾. Front view, one head, that one hairstyle, on ${bg}. Forbidden: a beige background, a different head, clothes, hat, accessories, a second hairstyle.`,
      },
      帽子: {
        aspect: "1:1",
        subject: `ONLY one hat named "${label}", shown large on ${bg}, the whole hat visible with only a thin margin. Forbidden: a beige background, a head, face, hair, person, clothes, body.`,
      },
      鞋子: {
        aspect: "1:1",
        subject: `ONLY one pair of shoes named "${label}", shown large and centered on ${bg}, both shoes fully visible with only a thin margin. Forbidden: a beige background, legs, a person, clothes, a body.`,
      },
      飾物: {
        aspect: "1:1",
        subject: `ONLY one accessory named "${label}", one color, shown once and large on ${bg}, the whole piece visible with only a thin margin. Forbidden: a beige background, a person, face, hair, clothes, body.`,
      },
      衣服: {
        aspect: "3:4",
        subject: `ONLY the single garment "${label}", shown large on ${bg}, the whole garment visible with only a thin margin, for ${wearer}. ${cut} Forbidden: a beige background, a person, head, face, hair, hands, skin, shoes, hat, jewelry, a second garment.`,
      },
      外套: {
        aspect: "3:4",
        subject: `ONLY one coat or outer layer named "${label}", shown large on ${bg}, the whole coat visible with only a thin margin, for ${wearer}. ${cut} Forbidden: a beige background, a person, head, face, hair, an inner outfit, shoes, accessories.`,
      },
      套裝: {
        aspect: "3:4",
        subject: `ONLY one complete outfit named "${label}" on one plain dress form, no head and no face, for ${wearer}. ${cut} ${bg[0]!.toUpperCase()}${bg.slice(1)}. The background must not match the item color. The whole outfit is visible and fills the frame, with only a thin margin. Forbidden: a beige background, a real person, hair, a second costume, extra props, a location scene.`,
      },
      動作: {
        aspect: "3:4",
        subject: `ONLY the pose "${label}". One featureless mannequin, no skin and no face, on ${bg}. Forbidden: a beige background, a facial expression, hairstyle, clothes, uniform, accessories, a second pose, a location scene.`,
      },
      動態: {
        aspect: "1:1",
        subject: `ONLY a motion icon named "${label}": one featureless figure doing that single motion, on ${bg}. Forbidden: a beige background, clothes, a face, hair, a collage, text, a location scene.`,
      },
      背景: {
        aspect: "16:9",
        subject: `ONLY an empty location named "${label}". Forbidden: people, mannequins, clothes, faces, text.`,
      },
    };
    const chosen = plate[kind] ?? plate["衣服"]!;
    const fit = pale
      ? "One flat charcoal gray background from edge to edge, about #3a3a3a. Not white, not beige, not cream. The pale item must stay lighter than the background. No inner card, no second panel, no drop shadow. The whole item is visible and large, at least 80 percent of the frame, with only a thin even margin."
      : "One flat pure white background from edge to edge. Not beige, not cream, not grey. If the item's main color is white or ivory, use charcoal gray instead so they are not the same color. No inner card, no second panel, no drop shadow, no floating cutout. The whole item is visible and large, at least 80 percent of the frame, with only a thin even margin.";
    const ground = pale
      ? "Flat charcoal gray background. Not white. No room, no scenery, no gradient, no horizon, no frame. Background and item must be different colors."
      : "Pure white background. No beige, no cream, no room, no scenery, no gradient, no horizon, no frame. If the item is white, switch the background to charcoal gray. Background and item must not be the same color.";
    const style =
      kind === "背景"
        ? "Cinematic empty location, matching the existing scene plates. No people."
        : kind === "表情"
          ? `${ground} ${fit} Illustrated person: black hair, colored lips, not a mannequin. The head is large in the square.`
          : `${ground} ${fit}`;
    const prompt = [
      "Reference plate for one wardrobe part. Draw nothing except that part.",
      style,
      "Exactly one example. One object, one color. No color chart, swatches, lineup, collage, or second version.",
      chosen.subject,
      data.note?.trim() ? `Details: ${data.note.trim()}` : "",
      "No text, no letters, no logo, no watermark.",
    ]
      .filter(Boolean)
      .join(" ");
    const { loadWardrobeGenResolution } = await import("./gen-setting.ts");
    const resolution = await loadWardrobeGenResolution();
    const res = await fetch("https://api.x.ai/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "grok-imagine-image-2.0",
        prompt,
        aspect_ratio: chosen.aspect,
        resolution,
        quality: "low",
        response_format: "b64_json",
        n: 1,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(
        /spending-limit|run out of credits|personal-team-blocked/i.test(detail)
          ? "生圖額度用完了。請到 grok.com 用量頁加點數，或換一把還有額度的金鑰。"
          : detail.slice(0, 180) || "生成服裝失敗",
      );
    }
    const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
    const item = json.data?.[0];
    const { fitWardrobePlate, plateIsWashed } = await import("./wardrobe-fit.ts");
    const read = async () => {
      if (item?.b64_json) return { mime: "image/png", b64: item.b64_json };
      if (item?.url) {
        const image = await fetch(item.url, { signal: AbortSignal.timeout(30_000) });
        if (!image.ok) throw new Error("生成結果讀不到");
        const mime = image.headers.get("content-type")?.split(";")[0] || "image/png";
        const bytes = new Uint8Array(await image.arrayBuffer());
        return { mime, b64: Buffer.from(bytes).toString("base64") };
      }
      throw new Error("生成沒有回圖");
    };
    let raw = await read();
    if (kind !== "背景" && (await plateIsWashed(raw.b64))) {
      const retry = await fetch("https://api.x.ai/v1/images/generations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: "grok-imagine-image-2.0",
          prompt: [
            "OVERRIDE. The object is white or pale, so a white background is wrong.",
            "Background is flat charcoal gray #2b2b2b from edge to edge. Not white, not beige, not cream.",
            "The object must be clearly lighter than the charcoal, or outlined so it does not disappear.",
            prompt
              .replaceAll("flat pure white background", "flat charcoal gray background")
              .replaceAll("Pure white background", "Charcoal gray background")
              .replaceAll("pure white background", "charcoal gray background"),
          ].join(" "),
          aspect_ratio: chosen.aspect,
          resolution,
          quality: "low",
          response_format: "b64_json",
          n: 1,
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (retry.ok) {
        const again = (await retry.json()) as { data?: Array<{ b64_json?: string }> };
        const b64 = again.data?.[0]?.b64_json;
        if (b64) raw = { mime: "image/png", b64 };
      }
    }
    return fitWardrobePlate(raw, kind);
  });
