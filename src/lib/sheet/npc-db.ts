import { getSql } from "../db.ts";
import { NPC_SEED } from "./npc-seed.ts";

export const NPC_GROUPS = ["老師", "靈探", "學生", "執法隊", "媒體", "其他"] as const;
export type NpcGroup = (typeof NPC_GROUPS)[number];

export const NPC_LEVEL_MIN = -8;
export const NPC_LEVEL_MAX = 8;

export const NPC_LEVEL_DEFAULTS: { level: number; label: string }[] = [
  { level: -8, label: "不共戴天" },
  { level: -7, label: "死仇" },
  { level: -6, label: "仇視" },
  { level: -5, label: "敵意" },
  { level: -4, label: "厭惡" },
  { level: -3, label: "反感" },
  { level: -2, label: "戒備" },
  { level: -1, label: "冷淡" },
  { level: 0, label: "陌生" },
  { level: 1, label: "認識" },
  { level: 2, label: "熟悉" },
  { level: 3, label: "信任" },
  { level: 4, label: "深交" },
  { level: 5, label: "親近" },
  { level: 6, label: "倚重" },
  { level: 7, label: "摯友" },
  { level: 8, label: "生死與共" },
];

export const NPC_PAGES = [
  {
    id: "face",
    label: "外表",
    gmOnly: false,
    sections: [
      { key: "look", label: "外表", level: 1 },
      { key: "quote", label: "引言", level: 1 },
    ],
  },
  {
    id: "self",
    label: "性格",
    gmOnly: false,
    sections: [
      { key: "strengths", label: "強項", level: 2 },
      { key: "desire", label: "欲望", level: 2 },
    ],
  },
  {
    id: "past",
    label: "經歷",
    gmOnly: false,
    sections: [
      { key: "beat", label: "現況", level: 3 },
      { key: "trauma", label: "創傷", level: 4 },
    ],
  },
  {
    id: "hands",
    label: "交手",
    gmOnly: false,
    sections: [
      { key: "lines", label: "對白", level: 2 },
      { key: "ability", label: "能力", level: 3 },
      { key: "play", label: "互動", level: 4 },
    ],
  },
  {
    id: "secret",
    label: "秘密",
    gmOnly: true,
    sections: [{ key: "secret", label: "秘密", level: 99 }],
  },
] as const;

export type NpcPageId = (typeof NPC_PAGES)[number]["id"];
export type NpcSectionKey = (typeof NPC_PAGES)[number]["sections"][number]["key"];

export type NpcSections = {
  look: string;
  desire: string;
  trauma: string;
  ability: string;
  beat: string;
  play: string;
  lines: string;
};

export type Npc = NpcSections & {
  id: string;
  group: NpcGroup;
  name: string;
  nameEn: string;
  code: string;
  element: string;
  occupation: string;
  age: string;
  strengths: string;
  secret: string;
  quote: string;
  portraitAt: number;
  hideElement: boolean;
};

type NpcRow = {
  id: string;
  grp: string;
  name: string;
  name_en: string;
  code: string;
  element: string;
  occupation: string;
  age: string;
  strengths: string;
  dossier: string;
  secret: string;
  quote: string;
  sort_n: number;
  look_text: string;
  desire_text: string;
  trauma_text: string;
  ability_text: string;
  beat_text: string;
  play_text: string;
  lines_text: string;
  portrait_at: number | string;
  hide_element: number | string | boolean | null;
};

const SECTION_MARKS: { key: keyof NpcSections; label: string }[] = [
  { key: "look", label: "外表" },
  { key: "desire", label: "欲望" },
  { key: "trauma", label: "創傷" },
  { key: "ability", label: "能力" },
  { key: "beat", label: "現況" },
  { key: "play", label: "互動" },
  { key: "lines", label: "對白" },
];

export function splitDossier(text: string): NpcSections {
  const src = text.replace(/\r/g, "");
  const hits: { key: keyof NpcSections; index: number; len: number }[] = [];
  for (const mark of SECTION_MARKS) {
    const token = `${mark.label}：`;
    const at = src.indexOf(token);
    if (at >= 0) hits.push({ key: mark.key, index: at, len: token.length });
  }
  hits.sort((a, b) => a.index - b.index);
  const out: NpcSections = {
    look: "",
    desire: "",
    trauma: "",
    ability: "",
    beat: "",
    play: "",
    lines: "",
  };
  if (hits.length === 0) {
    out.look = src.trim();
    return out;
  }
  for (let i = 0; i < hits.length; i++) {
    const start = hits[i]!.index + hits[i]!.len;
    const end = hits[i + 1]?.index ?? src.length;
    out[hits[i]!.key] = src.slice(start, end).trim();
  }
  return out;
}

function joinDossier(npc: NpcSections) {
  return [
    npc.look && `外表：${npc.look}`,
    npc.desire && `欲望：${npc.desire}`,
    npc.trauma && `創傷：${npc.trauma}`,
    npc.ability && `能力：${npc.ability}`,
    npc.beat && `現況：${npc.beat}`,
    npc.play && `互動：${npc.play}`,
    npc.lines && `對白：${npc.lines}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function asGroup(raw: string): NpcGroup {
  return (NPC_GROUPS as readonly string[]).includes(raw) ? (raw as NpcGroup) : "其他";
}

function num(raw: number | string | null | undefined) {
  const n = Number(raw ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toNpc(row: NpcRow): Npc {
  return {
    id: row.id,
    group: asGroup(row.grp),
    name: row.name ?? "",
    nameEn: row.name_en ?? "",
    code: row.code ?? "",
    element: row.element ?? "",
    occupation: row.occupation ?? "",
    age: row.age ?? "",
    strengths: row.strengths ?? "",
    look: row.look_text ?? "",
    desire: row.desire_text ?? "",
    trauma: row.trauma_text ?? "",
    ability: row.ability_text ?? "",
    beat: row.beat_text ?? "",
    play: row.play_text ?? "",
    lines: row.lines_text ?? "",
    secret: row.secret ?? "",
    quote: row.quote ?? "",
    portraitAt: num(row.portrait_at),
    hideElement: row.hide_element === true || row.hide_element === 1 || row.hide_element === "1",
  };
}

const SELECT = `select id, grp, name, name_en, code, element, occupation, age, strengths, dossier, secret, quote, sort_n,
  look_text, desire_text, trauma_text, ability_text, beat_text, play_text, lines_text, portrait_at, hide_element
  from npcs`;

async function ensureNpcTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists npcs (
      id text primary key,
      grp text not null default '其他',
      name text not null default '',
      name_en text not null default '',
      code text not null default '',
      element text not null default '',
      occupation text not null default '',
      age text not null default '',
      strengths text not null default '',
      dossier text not null default '',
      secret text not null default '',
      quote text not null default '',
      sort_n integer not null default 0
    )`,
  );
  for (const column of [
    "look_text",
    "desire_text",
    "trauma_text",
    "ability_text",
    "beat_text",
    "play_text",
    "lines_text",
  ]) {
    await sql.query(`alter table npcs add column if not exists ${column} text not null default ''`);
  }
  await sql.query(`alter table npcs add column if not exists portrait_at bigint not null default 0`);
  await sql.query(`alter table npcs add column if not exists hide_element integer not null default 0`);
  await sql.query(
    `create table if not exists npc_portraits (
      id text primary key,
      mime text not null default 'image/jpeg',
      data text not null,
      updated_at bigint not null default 0
    )`,
  );
  await sql.query(
    `create table if not exists npc_figures (
      id text not null,
      kind text not null,
      mime text not null default 'image/png',
      data text not null,
      updated_at bigint not null default 0,
      primary key (id, kind)
    )`,
  );
  await sql.query(
    `create table if not exists npc_bonds (
      tab_id text not null,
      npc_id text not null,
      level integer not null default 0,
      primary key (tab_id, npc_id)
    )`,
  );
  await sql.query(`alter table npc_bonds add column if not exists option_id text not null default ''`);
  await sql.query(`alter table npc_bonds add column if not exists back_option_id text not null default ''`);
  await sql.query(`alter table npc_bonds add column if not exists note text not null default ''`);
  await sql.query(`alter table npc_bonds add column if not exists my_phrase text not null default 'toward'`);
  await sql.query(`alter table npc_bonds add column if not exists their_phrase text not null default 'toward'`);
  await sql.query(
    `create table if not exists npc_relation_options (
      id text primary key,
      label text not null default '',
      sort_n integer not null default 0
    )`,
  );
  await sql.query(
    `create table if not exists npc_label (
      label_key text primary key,
      label text not null default ''
    )`,
  );
  const count = await sql.query<{ n: number }>(`select count(*)::int as n from npcs`);
  if ((count[0]?.n ?? 0) === 0) {
    for (const [index, npc] of NPC_SEED.entries()) {
      const parts = splitDossier(npc.dossier);
      await sql.query(
        `insert into npcs (
          id, grp, name, name_en, code, element, occupation, age, strengths, dossier, secret, quote, sort_n,
          look_text, desire_text, trauma_text, ability_text, beat_text, play_text, lines_text
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          npc.id,
          npc.group,
          npc.name,
          npc.nameEn,
          npc.code,
          npc.element,
          npc.occupation,
          npc.age,
          npc.strengths,
          npc.dossier,
          npc.secret,
          npc.quote,
          index,
          parts.look,
          parts.desire,
          parts.trauma,
          parts.ability,
          parts.beat,
          parts.play,
          parts.lines,
        ],
      );
    }
  }
  // Later seed additions must also reach databases that already have NPCs,
  // exactly once: the marker table stops a GM-deleted seed resurrecting and
  // on-conflict-do-nothing preserves GM edits.
  await sql.query(
    `create table if not exists npc_seed_done (id text primary key)`,
  );
  for (const npc of NPC_SEED) {
    if (!npc.id.startsWith("npc-lt-")) continue;
    const done = await sql.query<{ id: string }>(
      `select id from npc_seed_done where id = $1`,
      [npc.id],
    );
    if (done.length > 0) continue;
    const parts = splitDossier(npc.dossier);
    await sql.query(
      `insert into npcs (
        id, grp, name, name_en, code, element, occupation, age, strengths, dossier, secret, quote, sort_n,
        look_text, desire_text, trauma_text, ability_text, beat_text, play_text, lines_text
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,
        (select coalesce(max(sort_n), -1) + 1 from npcs),
        $13,$14,$15,$16,$17,$18,$19)
      on conflict (id) do nothing`,
      [npc.id, npc.group, npc.name, npc.nameEn, npc.code, npc.element, npc.occupation, npc.age,
       npc.strengths, npc.dossier, npc.secret, npc.quote,
       parts.look, parts.desire, parts.trauma, parts.ability, parts.beat, parts.play, parts.lines],
    );
    await sql.query(
      `insert into npc_seed_done (id) values ($1) on conflict (id) do nothing`,
      [npc.id],
    );
  }
  await sql.query(`update npcs set grp = '老師' where id in ('npc-51', 'npc-53')`);
  const stale = await sql.query<{ id: string; dossier: string }>(
    `select id, dossier from npcs
     where look_text = '' and desire_text = '' and trauma_text = '' and ability_text = ''
       and beat_text = '' and play_text = '' and lines_text = '' and dossier <> ''`,
  );
  for (const row of stale) {
    const parts = splitDossier(row.dossier);
    await sql.query(
      `update npcs set look_text=$2, desire_text=$3, trauma_text=$4, ability_text=$5, beat_text=$6, play_text=$7, lines_text=$8
       where id=$1`,
      [row.id, parts.look, parts.desire, parts.trauma, parts.ability, parts.beat, parts.play, parts.lines],
    );
  }
}

export async function listNpcs(): Promise<Npc[]> {
  await ensureNpcTable();
  const sql = await getSql();
  const rows = await sql.query<NpcRow>(`${SELECT} order by sort_n asc, code asc, name asc`);
  return rows.map(toNpc);
}

export type NpcInput = {
  group?: string;
  name?: string;
  nameEn?: string;
  code?: string;
  element?: string;
  occupation?: string;
  age?: string;
  strengths?: string;
  look?: string;
  desire?: string;
  trauma?: string;
  ability?: string;
  beat?: string;
  play?: string;
  lines?: string;
  secret?: string;
  quote?: string;
  hideElement?: boolean;
};

function text(next: string | undefined, prev: string) {
  return next != null ? next : prev;
}

export async function addNpc(input: NpcInput): Promise<Npc[]> {
  await ensureNpcTable();
  const sql = await getSql();
  const id = `npc-${Date.now().toString(36)}`;
  const rows = await sql.query<{ n: number }>(`select coalesce(max(sort_n), -1)::int as n from npcs`);
  const parts: NpcSections = {
    look: input.look?.trim() ?? "",
    desire: input.desire?.trim() ?? "",
    trauma: input.trauma?.trim() ?? "",
    ability: input.ability?.trim() ?? "",
    beat: input.beat?.trim() ?? "",
    play: input.play?.trim() ?? "",
    lines: input.lines?.trim() ?? "",
  };
  await sql.query(
    `insert into npcs (
      id, grp, name, name_en, code, element, occupation, age, strengths, dossier, secret, quote, sort_n,
      look_text, desire_text, trauma_text, ability_text, beat_text, play_text, lines_text
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
    [
      id,
      asGroup(input.group ?? "老師"),
      input.name?.trim() ?? "",
      input.nameEn?.trim() ?? "",
      input.code?.trim() ?? "",
      input.element?.trim() ?? "",
      input.occupation?.trim() ?? "",
      input.age?.trim() ?? "",
      input.strengths?.trim() ?? "",
      joinDossier(parts),
      input.secret?.trim() ?? "",
      input.quote?.trim() ?? "",
      (rows[0]?.n ?? -1) + 1,
      parts.look,
      parts.desire,
      parts.trauma,
      parts.ability,
      parts.beat,
      parts.play,
      parts.lines,
    ],
  );
  return listNpcs();
}

export async function updateNpc(id: string, input: NpcInput): Promise<Npc[]> {
  await ensureNpcTable();
  const sql = await getSql();
  const current = await sql.query<NpcRow>(`${SELECT} where id = $1`, [id]);
  const row = current[0];
  if (!row) return listNpcs();
  const prev = toNpc(row);
  const parts: NpcSections = {
    look: text(input.look, prev.look),
    desire: text(input.desire, prev.desire),
    trauma: text(input.trauma, prev.trauma),
    ability: text(input.ability, prev.ability),
    beat: text(input.beat, prev.beat),
    play: text(input.play, prev.play),
    lines: text(input.lines, prev.lines),
  };
  await sql.query(
    `update npcs set
      grp=$2, name=$3, name_en=$4, code=$5, element=$6, occupation=$7, age=$8, strengths=$9,
      dossier=$10, secret=$11, quote=$12,
      look_text=$13, desire_text=$14, trauma_text=$15, ability_text=$16, beat_text=$17, play_text=$18, lines_text=$19,
      hide_element=$20
     where id=$1`,
    [
      id,
      input.group != null ? asGroup(input.group) : prev.group,
      input.name != null ? input.name.trim() : prev.name,
      input.nameEn != null ? input.nameEn.trim() : prev.nameEn,
      input.code != null ? input.code.trim() : prev.code,
      input.element != null ? input.element.trim() : prev.element,
      input.occupation != null ? input.occupation.trim() : prev.occupation,
      input.age != null ? input.age.trim() : prev.age,
      input.strengths != null ? input.strengths.trim() : prev.strengths,
      joinDossier(parts),
      input.secret != null ? input.secret : prev.secret,
      input.quote != null ? input.quote : prev.quote,
      parts.look,
      parts.desire,
      parts.trauma,
      parts.ability,
      parts.beat,
      parts.play,
      parts.lines,
      input.hideElement != null ? (input.hideElement ? 1 : 0) : prev.hideElement ? 1 : 0,
    ],
  );
  return listNpcs();
}

export async function deleteNpc(id: string): Promise<Npc[]> {
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(`delete from npc_portraits where id = $1`, [id]);
  await sql.query(`delete from npc_figures where id = $1`, [id]);
  await sql.query(`delete from npc_bonds where npc_id = $1`, [id]);
  await sql.query(`delete from npcs where id = $1`, [id]);
  return listNpcs();
}

export async function saveNpcPortrait(id: string, data: string, mime: string): Promise<Npc[]> {
  await ensureNpcTable();
  const raw = data.replace(/^data:[^;]+;base64,/, "").trim();
  if (!raw || raw.length > 2_400_000) throw new Error("TOO_BIG");
  const sql = await getSql();
  const exists = await sql.query<{ id: string }>(`select id from npcs where id = $1`, [id]);
  if (!exists[0]) throw new Error("MISSING");
  const at = Date.now();
  await sql.query(
    `insert into npc_portraits (id, mime, data, updated_at) values ($1,$2,$3,$4)
     on conflict (id) do update set mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at`,
    [id, mime.split(";")[0] || "image/jpeg", raw, at],
  );
  await sql.query(`update npcs set portrait_at = $2 where id = $1`, [id, at]);
  return listNpcs();
}

export async function clearNpcPortrait(id: string): Promise<Npc[]> {
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(`delete from npc_portraits where id = $1`, [id]);
  await sql.query(`update npcs set portrait_at = 0 where id = $1`, [id]);
  return listNpcs();
}

export async function loadNpcPortrait(
  id: string,
): Promise<{ bytes: Uint8Array; type: string } | null> {
  await ensureNpcTable();
  const sql = await getSql();
  const rows = await sql.query<{ mime: string; data: string }>(
    `select mime, data from npc_portraits where id = $1 limit 1`,
    [id],
  );
  const row = rows[0];
  if (!row?.data) return null;
  const bytes = new Uint8Array(Buffer.from(row.data, "base64"));
  if (bytes.byteLength < 32) return null;
  return { bytes, type: row.mime || "image/jpeg" };
}

export async function saveNpcFigure(id: string, kind: "body" | "zoom", data: string, mime: string) {
  await ensureNpcTable();
  const raw = data.replace(/^data:[^;]+;base64,/, "").trim();
  if (!raw || raw.length > 12_000_000) throw new Error("圖片太大");
  const sql = await getSql();
  const exists = await sql.query<{ id: string }>(`select id from npcs where id = $1`, [id]);
  if (!exists[0]) throw new Error("找不到 NPC");
  const at = Date.now();
  await sql.query(
    `insert into npc_figures (id, kind, mime, data, updated_at) values ($1,$2,$3,$4,$5)
     on conflict (id, kind) do update set mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at`,
    [id, kind, mime.split(";")[0] || "image/png", raw, at],
  );
  return { id, kind, at };
}

export async function clearNpcFigure(id: string, kind: "body" | "zoom") {
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(`delete from npc_figures where id = $1 and kind = $2`, [id, kind]);
}

export async function listNpcFigures() {
  await ensureNpcTable();
  const sql = await getSql();
  const rows = await sql.query<{ id: string; kind: string; updated_at: number | string }>(
    `select id, kind, updated_at from npc_figures`,
  );
  return rows
    .filter((row) => row.kind === "body" || row.kind === "zoom")
    .map((row) => ({ id: row.id, kind: row.kind as "body" | "zoom", at: Number(row.updated_at) || 0 }));
}

export async function loadNpcFigure(id: string, kind: "body" | "zoom") {
  await ensureNpcTable();
  const sql = await getSql();
  const rows = await sql.query<{ mime: string; data: string }>(
    `select mime, data from npc_figures where id = $1 and kind = $2 limit 1`,
    [id, kind],
  );
  const row = rows[0];
  if (!row?.data) return null;
  const bytes = new Uint8Array(Buffer.from(row.data, "base64"));
  if (bytes.byteLength < 32) return null;
  return { bytes, type: row.mime || "image/png" };
}

export type NpcBond = {
  npcId: string;
  level: number;
  optionId: string;
  backOptionId: string;
  myPhrase: "toward" | "belong";
  theirPhrase: "toward" | "belong";
  note: string;
};

function bondPhrase(value: string | null | undefined): "toward" | "belong" {
  return value === "belong" ? "belong" : "toward";
}

export type NpcRelationOption = { id: string; label: string };

export type NpcCopy = {
  pages: { id: string; label: string }[];
  sections: { key: string; label: string }[];
};

function copyDefaults(): NpcCopy {
  return {
    pages: NPC_PAGES.map((page) => ({ id: page.id, label: page.label })),
    sections: NPC_PAGES.flatMap((page) => page.sections.map((section) => ({ key: section.key, label: section.label }))),
  };
}

export async function listNpcCopy(): Promise<NpcCopy> {
  await ensureNpcTable();
  const sql = await getSql();
  const saved = await sql.query<{ label_key: string; label: string }>(`select label_key, label from npc_label`);
  const labels = new Map(saved.map((row) => [row.label_key, row.label]));
  const base = copyDefaults();
  return {
    pages: base.pages.map((page) => ({ ...page, label: labels.get(`page:${page.id}`) || page.label })),
    sections: base.sections.map((section) => ({
      ...section,
      label: labels.get(`section:${section.key}`) || section.label,
    })),
  };
}

export async function setNpcCopy(key: string, label: string): Promise<NpcCopy> {
  const known = [`page:`, `section:`].some((prefix) => key.startsWith(prefix));
  const base = copyDefaults();
  const allowed = new Set([
    ...base.pages.map((page) => `page:${page.id}`),
    ...base.sections.map((section) => `section:${section.key}`),
  ]);
  if (!known || !allowed.has(key)) return listNpcCopy();
  await ensureNpcTable();
  const sql = await getSql();
  const next = label.trim().slice(0, 24);
  if (!next) await sql.query(`delete from npc_label where label_key = $1`, [key]);
  else {
    await sql.query(
      `insert into npc_label (label_key, label) values ($1,$2)
       on conflict (label_key) do update set label = excluded.label`,
      [key, next],
    );
  }
  return listNpcCopy();
}

export async function listRelationOptions(): Promise<NpcRelationOption[]> {
  await ensureNpcTable();
  const sql = await getSql();
  const rows = await sql.query<{ id: string; label: string }>(
    `select id, label from npc_relation_options order by sort_n, id`,
  );
  return rows.map((row) => ({ id: row.id, label: row.label }));
}

export async function addRelationOption(label: string): Promise<NpcRelationOption[]> {
  const next = label.trim().slice(0, 24);
  if (!next) return listRelationOptions();
  await ensureNpcTable();
  const sql = await getSql();
  const top = await sql.query<{ n: number | string | null }>(
    `select coalesce(max(sort_n), 0) as n from npc_relation_options`,
  );
  await sql.query(
    `insert into npc_relation_options (id, label, sort_n) values ($1,$2,$3)`,
    [`opt-${Date.now()}`, next, Number(top[0]?.n ?? 0) + 1],
  );
  return listRelationOptions();
}

export async function updateRelationOption(id: string, label: string): Promise<NpcRelationOption[]> {
  const next = label.trim().slice(0, 24);
  if (!next) return listRelationOptions();
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(`update npc_relation_options set label = $2 where id = $1`, [id, next]);
  return listRelationOptions();
}

export async function removeRelationOption(id: string): Promise<NpcRelationOption[]> {
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(`delete from npc_relation_options where id = $1`, [id]);
  return listRelationOptions();
}

export type NpcCard = {
  id: string;
  name: string;
  nameEn: string;
  group: NpcGroup;
  code: string;
  element: string;
  occupation: string;
  age: string;
  portraitAt: number;
};

function clampLevel(level: number) {
  if (!Number.isFinite(level)) return 0;
  return Math.max(NPC_LEVEL_MIN, Math.min(NPC_LEVEL_MAX, Math.round(level)));
}

export type NpcLevelLabel = { level: number; label: string };

export async function listNpcLevels(): Promise<NpcLevelLabel[]> {
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(
    `create table if not exists npc_level_label (
      level integer primary key,
      label text not null default ''
    )`,
  );
  const saved = await sql.query<{ level: number | string; label: string }>(
    `select level, label from npc_level_label`,
  );
  const labels = new Map(saved.map((row) => [Number(row.level), row.label ?? ""]));
  return NPC_LEVEL_DEFAULTS.map((row) => ({
    level: row.level,
    label: labels.has(row.level) ? (labels.get(row.level) ?? "") : row.label,
  }));
}

export async function setNpcLevelLabel(level: number, label: string): Promise<NpcLevelLabel[]> {
  const safe = Math.round(level);
  if (!NPC_LEVEL_DEFAULTS.some((row) => row.level === safe)) return listNpcLevels();
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(
    `create table if not exists npc_level_label (
      level integer primary key,
      label text not null default ''
    )`,
  );
  await sql.query(
    `insert into npc_level_label (level, label) values ($1,$2)
     on conflict (level) do update set label = excluded.label`,
    [safe, label.trim().slice(0, 40)],
  );
  return listNpcLevels();
}

export async function listNpcCards(): Promise<NpcCard[]> {
  const rows = await listNpcs();
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    nameEn: row.nameEn,
    group: row.group,
    code: row.code,
    element: row.hideElement ? "" : row.element,
    occupation: row.occupation,
    age: row.age,
    portraitAt: row.portraitAt,
  }));
}

export async function listNpcBonds(tabId: string): Promise<NpcBond[]> {
  await ensureNpcTable();
  const sql = await getSql();
  const rows = await sql.query<{
    npc_id: string;
    level: number | string;
    option_id: string | null;
    back_option_id: string | null;
    my_phrase: string | null;
    their_phrase: string | null;
    note: string | null;
  }>(
    `select npc_id, level, option_id, back_option_id, my_phrase, their_phrase, note from npc_bonds where tab_id = $1`,
    [tabId],
  );
  return rows.map((row) => ({
    npcId: row.npc_id,
    level: clampLevel(Number(row.level)),
    optionId: row.option_id ?? "",
    backOptionId: row.back_option_id ?? "",
    myPhrase: bondPhrase(row.my_phrase),
    theirPhrase: bondPhrase(row.their_phrase),
    note: row.note ?? "",
  }));
}

export async function setNpcBond(
  tabId: string,
  npcId: string,
  patch: {
    level?: number;
    optionId?: string;
    backOptionId?: string;
    myPhrase?: string;
    theirPhrase?: string;
    note?: string;
  },
): Promise<NpcBond[]> {
  await ensureNpcTable();
  const sql = await getSql();
  const exists = await sql.query<{ id: string }>(`select id from npcs where id = $1`, [npcId]);
  if (!exists[0]) return listNpcBonds(tabId);
  const current = (await listNpcBonds(tabId)).find((row) => row.npcId === npcId);
  const level = patch.level == null ? (current?.level ?? 0) : clampLevel(patch.level);
  const optionId = (patch.optionId ?? current?.optionId ?? "").slice(0, 80);
  const backOptionId = (patch.backOptionId ?? current?.backOptionId ?? "").slice(0, 80);
  const myPhrase = bondPhrase(patch.myPhrase ?? current?.myPhrase);
  const theirPhrase = bondPhrase(patch.theirPhrase ?? current?.theirPhrase);
  const note = (patch.note ?? current?.note ?? "").slice(0, 2000);
  await sql.query(
    `insert into npc_bonds (tab_id, npc_id, level, option_id, back_option_id, my_phrase, their_phrase, note)
     values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (tab_id, npc_id) do update set
       level = excluded.level,
       option_id = excluded.option_id,
       back_option_id = excluded.back_option_id,
       my_phrase = excluded.my_phrase,
       their_phrase = excluded.their_phrase,
       note = excluded.note`,
    [tabId, npcId, level, optionId, backOptionId, myPhrase, theirPhrase, note],
  );
  return listNpcBonds(tabId);
}

export async function removeNpcBond(tabId: string, npcId: string): Promise<NpcBond[]> {
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(`delete from npc_bonds where tab_id = $1 and npc_id = $2`, [tabId, npcId]);
  return listNpcBonds(tabId);
}

export type NpcReveal = {
  level: number;
  npc: Npc;
  open: NpcSectionKey[];
  need: { key: NpcSectionKey; level: number }[];
};

export type NpcUnlock = {
  key: NpcSectionKey;
  label: string;
  page: string;
  pageId: string;
  level: number;
  fixed: boolean;
};

function defaultUnlock(): NpcUnlock[] {
  const rows: NpcUnlock[] = [];
  for (const page of NPC_PAGES) {
    for (const section of page.sections) {
      rows.push({
        key: section.key,
        label: section.label,
        page: page.label,
        pageId: page.id,
        level: section.level,
        fixed: page.gmOnly,
      });
    }
  }
  return rows;
}

export async function listNpcUnlock(): Promise<NpcUnlock[]> {
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(
    `create table if not exists npc_unlock (
      section_key text primary key,
      level integer not null
    )`,
  );
  const saved = await sql.query<{ section_key: string; level: number | string }>(
    `select section_key, level from npc_unlock`,
  );
  const levels = new Map(saved.map((row) => [row.section_key, clampLevel(Number(row.level))]));
  const copy = await listNpcCopy();
  const sectionLabel = new Map(copy.sections.map((row) => [row.key, row.label]));
  const pageLabel = new Map(copy.pages.map((row) => [row.id, row.label]));
  return defaultUnlock().map((row) => ({
    ...row,
    label: sectionLabel.get(row.key) || row.label,
    page: pageLabel.get(row.pageId) || row.page,
    level: row.fixed ? row.level : (levels.get(row.key) ?? row.level),
  }));
}

export async function setNpcUnlock(key: string, level: number): Promise<NpcUnlock[]> {
  const known = defaultUnlock().find((row) => row.key === key);
  if (!known || known.fixed) return listNpcUnlock();
  await ensureNpcTable();
  const sql = await getSql();
  await sql.query(
    `create table if not exists npc_unlock (
      section_key text primary key,
      level integer not null
    )`,
  );
  await sql.query(
    `insert into npc_unlock (section_key, level) values ($1,$2)
     on conflict (section_key) do update set level = excluded.level`,
    [key, clampLevel(level)],
  );
  return listNpcUnlock();
}

export async function revealNpc(tabId: string, npcId: string): Promise<NpcReveal | null> {
  const rows = await listNpcs();
  const npc = rows.find((row) => row.id === npcId);
  if (!npc) return null;
  const bonds = await listNpcBonds(tabId);
  const bond = bonds.find((row) => row.npcId === npcId);
  if (!bond) return null;
  const rules = await listNpcUnlock();
  const needLevel = new Map(rules.map((row) => [row.key, row.level]));
  const open: NpcSectionKey[] = [];
  const safe: Npc = { ...npc, secret: "", element: npc.hideElement ? "" : npc.element };
  const need: { key: NpcSectionKey; level: number }[] = [];
  for (const page of NPC_PAGES) {
    if (page.gmOnly) continue;
    for (const section of page.sections) {
      const level = needLevel.get(section.key) ?? section.level;
      need.push({ key: section.key, level });
      if (bond.level >= level) open.push(section.key);
      else safe[section.key] = "";
    }
  }
  return { level: bond.level, npc: safe, open, need };
}
