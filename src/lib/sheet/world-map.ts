import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";

export const MAP_COLS = 130;
export const MAP_ROWS = 150;
const MAP_SEED = 4;

export type MapRegion = {
  id: string;
  name: string;
  faction: string;
  cells: string[];
};

export type WorldMap = {
  regions: MapRegion[];
};

const COLORS = ["#c45c26", "#2f6f8f", "#6a7a32", "#8a3d55", "#3d6b58", "#7a6232", "#4d4d7a", "#6b4a2a", "#8a5a2a", "#3e6a7a"];

export function factionColor(name: string) {
  let hash = 0;
  const text = name.trim() || "無";
  for (const ch of text) hash = (Math.imul(hash, 33) + ch.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length] ?? COLORS[0];
}

export function colName(index: number) {
  let n = index;
  let out = "";
  while (n >= 0) {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}

export function parseCol(raw: string) {
  const text = raw.trim().toUpperCase();
  if (!/^[A-Z]{1,2}$/.test(text)) return -1;
  let n = 0;
  for (const ch of text) n = n * 26 + (ch.charCodeAt(0) - 64);
  const index = n - 1;
  return index >= 0 && index < MAP_COLS ? index : -1;
}

export function parseCell(raw: string) {
  const match = raw.trim().toUpperCase().match(/^([A-Z]{1,2})(\d{1,3})$/);
  if (!match) return null;
  const c = parseCol(match[1] ?? "");
  const r = Number(match[2]);
  if (c < 0 || r < 1 || r > MAP_ROWS) return null;
  return `${colName(c)}${r}`;
}

export function cellsInRect(a: string, b: string) {
  const start = a.trim().toUpperCase().match(/^([A-Z]{1,2})(\d{1,3})$/);
  const end = b.trim().toUpperCase().match(/^([A-Z]{1,2})(\d{1,3})$/);
  if (!start || !end) return [];
  const c0 = parseCol(start[1] ?? "");
  const c1 = parseCol(end[1] ?? "");
  const r0 = Number(start[2]);
  const r1 = Number(end[2]);
  if (c0 < 0 || c1 < 0 || r0 < 1 || r1 < 1 || r0 > MAP_ROWS || r1 > MAP_ROWS) return [];
  const cells: string[] = [];
  for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r += 1) {
    for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c += 1) cells.push(`${colName(c)}${r}`);
  }
  return cells;
}

function claim(cells: string[], used: Set<string>) {
  const out: string[] = [];
  for (const cell of cells) {
    if (used.has(cell)) continue;
    used.add(cell);
    out.push(cell);
  }
  return out;
}

function block(c0: number, r0: number, c1: number, r1: number) {
  const cells: string[] = [];
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) cells.push(at(c, r));
  }
  return cells;
}

function at(c: number, r: number) {
  return `${colName(c)}${r}`;
}

function onMap(c: number, r: number) {
  return c >= 0 && c < MAP_COLS && r >= 1 && r <= MAP_ROWS;
}

function shape(cx: number, cy: number, rx: number, ry: number, salt = 0) {
  const cells: string[] = [];
  const x0 = Math.max(0, Math.floor(cx - rx - 2));
  const x1 = Math.min(MAP_COLS - 1, Math.ceil(cx + rx + 2));
  const y0 = Math.max(1, Math.floor(cy - ry - 2));
  const y1 = Math.min(MAP_ROWS, Math.ceil(cy + ry + 2));
  for (let r = y0; r <= y1; r += 1) {
    for (let c = x0; c <= x1; c += 1) {
      const dx = (c + 0.5 - cx) / rx;
      const dy = (r - cy) / ry;
      const ang = Math.atan2(dy, dx);
      const n = salt === 0 ? 0 : Math.sin(ang * 3 + salt) * 0.08 + Math.sin(ang * 5 - salt) * 0.04;
      if (dx * dx + dy * dy <= (1 + n) * (1 + n)) cells.push(at(c, r));
    }
  }
  return cells;
}

function trail(points: [number, number][], width: number) {
  const cells: string[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [c0, r0] = points[i] ?? [0, 1];
    const [c1, r1] = points[i + 1] ?? [0, 1];
    const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0), 1);
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const c = Math.round(c0 + (c1 - c0) * t);
      const r = Math.round(r0 + (r1 - r0) * t);
      for (let w = 0; w < width; w += 1) {
        const cc = c + (width === 1 ? 0 : w - Math.floor((width - 1) / 2));
        if (onMap(cc, r)) cells.push(at(cc, r));
      }
    }
  }
  return cells;
}

export function baseWorldMap(): WorldMap {
  const used = new Set<string>();
  const regions: MapRegion[] = [];
  const put = (id: string, name: string, faction: string, cells: string[]) => {
    const taken = claim(cells, used);
    if (taken.length === 0) return;
    regions.push({ id, name, faction, cells: taken });
  };
  const road = (id: string, name: string, points: [number, number][]) => put(id, name, "道路", trail(points, 2));
  const northY = (c: number) => Math.round(16 + Math.sin(c * 0.09) * 4);
  const southY = (c: number) => Math.round(132 + Math.sin(c * 0.07 + 1.1) * 4);
  const westX = (r: number) => Math.round(14 + Math.sin(r * 0.08) * 4);
  const eastX = (r: number) => Math.round(114 + Math.sin(r * 0.075 + 0.7) * 4);
  const thick = 3;
  const wall: string[] = [];
  const gates: Record<string, string[]> = { north: [], south: [], west: [], east: [] };
  for (let c = 10; c <= 118; c += 1) {
    const gate = c >= 60 && c <= 68;
    for (let t = 0; t < thick; t += 1) {
      const top = at(c, northY(c) + t);
      const bottom = at(c, southY(c) + t);
      if (gate) {
        gates.north?.push(top);
        gates.south?.push(bottom);
      } else {
        wall.push(top, bottom);
      }
    }
  }
  for (let r = 14; r <= 136; r += 1) {
    const gate = r >= 70 && r <= 80;
    for (let t = 0; t < thick; t += 1) {
      const left = at(westX(r) + t, r);
      const right = at(eastX(r) + t, r);
      if (gate) {
        gates.west?.push(left);
        gates.east?.push(right);
      } else {
        wall.push(left, right);
      }
    }
  }

  road("road-north", "北門大道", [[64, 22], [56, 32], [72, 40], [64, 48]]);
  road("road-south", "南門大道", [[64, 126], [74, 116], [54, 108], [64, 102]]);
  road("road-west", "西門大道", [[20, 75], [28, 66], [26, 86], [36, 76]]);
  road("road-east", "東門大道", [[108, 75], [100, 66], [102, 86], [94, 76]]);
  road("road-college", "學院路", [[26, 86], [22, 92], [20, 99]]);
  road("road-willow", "柳塘路", [[56, 32], [40, 28], [28, 26], [24, 25]]);
  road("road-creek", "青溪路", [[72, 40], [86, 32], [100, 28], [104, 26]]);
  road("road-ash", "灰石路", [[100, 66], [108, 58], [108, 50]]);
  road("road-ferry", "渡口路", [[54, 108], [36, 112], [26, 116]]);
  road("road-mill", "風車路", [[64, 102], [58, 112], [54, 122]]);
  road("road-wheat", "麥田路", [[74, 116], [86, 120], [94, 123]]);
  road("road-salt", "鹽埠路", [[102, 86], [110, 94], [112, 104]]);
  road("road-plaza-n", "城心北街", [[64, 50], [60, 60], [65, 75]]);
  road("road-plaza-s", "城心南街", [[65, 75], [70, 86], [64, 98]]);
  road("road-plaza-w", "城心西街", [[40, 76], [52, 70], [65, 75]]);
  road("road-plaza-e", "城心東街", [[65, 75], [78, 82], [90, 76]]);

  const cityOuter = shape(65, 75, 41.6, 40.8, 0.35);
  const cityInner = new Set(shape(65, 75, 39.6, 38.8, 0.35));

  put("plaza", "中心廣場", "廣場", shape(65, 75, 3.2, 3));
  put("college", "術士學院", "術士學院", block(16, 102, 20, 106));
  put("ash", "灰石鎮", "灰石鎮", block(106, 44, 111, 48));
  put("salt", "鹽埠鎮", "鹽埠鎮", block(108, 108, 113, 112));
  put("ferry", "渡口鎮", "渡口鎮", block(18, 118, 22, 122));
  put("willow", "柳塘村", "柳塘村", block(20, 24, 22, 26));
  put("wheat", "麥田村", "麥田村", block(96, 124, 98, 126));
  put("mill", "風車村", "風車村", block(50, 124, 52, 126));
  put("creek", "青溪村", "青溪村", block(106, 26, 108, 28));

  put("river", "青河", "河流", trail([[6, 28], [12, 48], [8, 70], [14, 96], [10, 118], [22, 136], [36, 146]], 3));
  put("lake", "鏡湖", "湖泊", shape(108, 86, 4.5, 3.2, 0.4));
  put("grove-nw", "北林", "森林", shape(28, 22, 8, 6, 0.7));
  put("grove-se", "南林", "森林", shape(112, 136, 7, 5, 0.5));
  put("hills", "東丘", "丘陵", shape(108, 18, 8, 6, 0.8));
  put("field-college", "學院田", "農田", shape(24, 104, 4, 3, 0.2));
  put("field-wheat", "麥田", "農田", shape(90, 124, 4, 3, 0.3));

  put("city", "主城區", "主城", [...cityInner]);
  put("city-wall", "圓城城廓", "城廓", cityOuter.filter((cell) => !cityInner.has(cell)));
  put("wall", "城牆", "城牆", wall);
  put("gate-n", "北門", "城門", gates.north ?? []);
  put("gate-s", "南門", "城門", gates.south ?? []);
  put("gate-w", "西門", "城門", gates.west ?? []);
  put("gate-e", "東門", "城門", gates.east ?? []);

  const outer: string[] = [];
  const suburb: string[] = [];
  for (let r = 1; r <= MAP_ROWS; r += 1) {
    for (let c = 0; c < MAP_COLS; c += 1) {
      const id = at(c, r);
      if (used.has(id)) continue;
      const outside = r < northY(c) || r > southY(c) + thick - 1 || c < westX(r) || c > eastX(r) + thick - 1;
      if (outside) outer.push(id);
      else suburb.push(id);
    }
  }
  put("outer", "外城", "外城", outer);
  put("suburb", "城郊", "城郊", suburb);
  return { regions };
}

export function cleanWorldMap(raw: unknown): WorldMap {
  const regions: MapRegion[] = [];
  const used = new Set<string>();
  const list = raw && typeof raw === "object" && Array.isArray((raw as { regions?: unknown }).regions) ? (raw as { regions: unknown[] }).regions : [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const name = String((item as { name?: unknown }).name ?? "").trim().slice(0, 24);
    const faction = String((item as { faction?: unknown }).faction ?? "").trim().slice(0, 24);
    if (!name) continue;
    const id = String((item as { id?: unknown }).id ?? "").trim().slice(0, 24) || `r${regions.length + 1}`;
    const cells: string[] = [];
    const rawCells = (item as { cells?: unknown }).cells;
    if (Array.isArray(rawCells)) {
      for (const cell of rawCells) {
        const idCell = parseCell(String(cell ?? ""));
        if (!idCell || used.has(idCell)) continue;
        used.add(idCell);
        cells.push(idCell);
      }
    }
    if (cells.length === 0) continue;
    regions.push({ id, name, faction: faction || name, cells });
    if (regions.length >= 200) break;
  }
  return { regions };
}

async function readMap() {
  const sql = await getSql();
  await sql.query(`create table if not exists game_rules (key text primary key, value text not null)`);
  const rows = await sql.query<{ value: string }>(`select value from game_rules where key = $1`, ["worldMap"]);
  if (!rows[0]?.value) return baseWorldMap();
  try {
    const parsed = JSON.parse(rows[0].value) as { version?: number };
    if (parsed.version !== MAP_SEED) return baseWorldMap();
    return cleanWorldMap(parsed);
  } catch {
    return baseWorldMap();
  }
}

export const getWorldMapFn = createServerFn({ method: "GET" }).handler(async () => readMap());

const RegionInput = z.object({
  id: z.string().max(24),
  name: z.string().max(24),
  faction: z.string().max(24),
  cells: z.array(z.string().max(8)).max(20000),
});

export const setWorldMapFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ regions: z.array(RegionInput).max(200) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const map = cleanWorldMap(data);
    const sql = await getSql();
    await sql.query(`create table if not exists game_rules (key text primary key, value text not null)`);
    await sql.query(
      `insert into game_rules (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value`,
      ["worldMap", JSON.stringify({ version: MAP_SEED, regions: map.regions })],
    );
    return map;
  });
