import { getSql } from "../db";
import { getSessionUser } from "../auth/verify.server";
import { isConfiguredGm } from "../auth/gm-allowlist";

const MAX_PART = 2_400_000;

export async function pinOk(_request: Request) {
  const user = await getSessionUser();
  return isConfiguredGm(user?.id);
}

function q(name: string) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new Error(`bad name ${name}`);
  return `"${name}"`;
}

function plain(value: unknown): unknown {
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (typeof value === "bigint") return Number(value);
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const next: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) next[key] = plain(item);
    return next;
  }
  return value;
}

async function tables() {
  const sql = await getSql();
  const rows = await sql.query<{ table_name: string }>(
    `select table_name from information_schema.tables
     where table_schema = 'public' and table_type = 'BASE TABLE'
     order by table_name`,
  );
  return rows.map((row) => row.table_name).filter((name) => /^[a-z_][a-z0-9_]*$/i.test(name));
}

async function columns(table: string) {
  const sql = await getSql();
  return sql.query<{ column_name: string; data_type: string }>(
    `select column_name, data_type from information_schema.columns
     where table_schema = 'public' and table_name = $1
     order by ordinal_position`,
    [table],
  );
}

const TITLE: Record<string, string> = {
  hub_cards: "角色卡",
  hub_portraits: "角色頭像",
  hub_meta: "角色庫狀態",
  wardrobe_designs: "更衣室",
  character_looks: "角色生成圖",
  character_originals: "角色原圖",
  character_cutouts: "角色去背",
  game_rules: "後台設定",
  player_profile: "玩家帳號",
  character_owner: "角色所屬",
  npcs: "NPC",
  npc_portraits: "NPC 圖",
  spell_book: "術法",
  missions: "任務",
};

function titleOf(table: string) {
  return TITLE[table] ?? table;
}

type ExportPart = {
  id: string;
  label: string;
  table: string;
  offset: number;
  limit: number;
};

export async function exportIndex(): Promise<ExportPart[]> {
  const parts: ExportPart[] = [];
  for (const table of await tables()) {
    const sql = await getSql();
    const counted = await sql.query<{ n: number | string }>(`select count(*)::int as n from ${q(table)}`);
    const count = Number(counted[0]?.n ?? 0);
    if (table === "_migrations") continue;
    if (!count) continue;
    const cols = await columns(table);
    const heavy: string[] = [];
    for (const col of cols) {
      const kind = col.data_type.toLowerCase();
      if (kind !== "text" && kind !== "bytea" && !kind.includes("char")) continue;
      const measured = await sql.query<{ n: number | string | null }>(
        `select max(octet_length(${q(col.column_name)}::text)) as n from ${q(table)}`,
      );
      if (Number(measured[0]?.n ?? 0) > 40_000) heavy.push(col.column_name);
    }
    if (heavy.length === 0) {
      parts.push({ id: `${table}-0`, label: `${titleOf(table)} · ${count} 列`, table, offset: 0, limit: count });
      continue;
    }
    const sizes = await sql.query<{ n: number | string | null }>(
      `select (${heavy.map((col) => `octet_length(coalesce(${q(col)}::text, ''))`).join(" + ")}) as n
       from ${q(table)} order by ctid`,
    );
    let offset = 0;
    let used = 2;
    let take = 0;
    let chunk = 0;
    const flush = () => {
      if (!take) return;
      parts.push({
        id: `${table}-${chunk}`,
        label: `${titleOf(table)} · 第 ${chunk + 1} 份`,
        table,
        offset,
        limit: take,
      });
      chunk += 1;
      offset += take;
      take = 0;
      used = 2;
    };
    for (const row of sizes) {
      const weight = Number(row.n ?? 0) + 80;
      if (take > 0 && used + weight > MAX_PART) flush();
      take += 1;
      used += weight;
    }
    flush();
  }
  return parts;
}

export async function exportPart(table: string, offset: number, limit: number) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(table) || offset < 0 || limit < 1 || limit > 5000) {
    throw new Error("bad part");
  }
  const sql = await getSql();
  const rows = await sql.query(
    `select * from ${q(table)} order by ctid offset $1 limit $2`,
    [offset, limit],
  );
  return {
    table,
    offset,
    rows: rows.map((row) => plain(row) as Record<string, unknown>),
  };
}
