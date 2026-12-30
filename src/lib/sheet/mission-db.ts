import { getSql } from "../db.ts";

export const MISSION_SERIES = ["術士學院", "靈探", "執法隊", "邊防軍"] as const;
export type MissionSeries = (typeof MISSION_SERIES)[number];

export const MISSION_NATURES = ["主線", "直線", "新手", "進階"] as const;
export type MissionNature = (typeof MISSION_NATURES)[number];

export type MissionCard = {
  missionType: string;
  headcount: string;
  duration: string;
  requirement: string;
  difficulty: string;
  showType: boolean;
  showHeadcount: boolean;
  showDuration: boolean;
  showRequirement: boolean;
  showDifficulty: boolean;
  showImage: boolean;
  image: string;
};

export type Mission = {
  id: string;
  title: string;
  code: string;
  detail: string;
  ending: string;
  series: MissionSeries[];
  natures: MissionNature[];
  sort: number;
  done: string[];
} & MissionCard;

export function emptyMissionCard(): MissionCard {
  return {
    missionType: "",
    headcount: "",
    duration: "",
    requirement: "",
    difficulty: "",
    showType: false,
    showHeadcount: false,
    showDuration: false,
    showRequirement: false,
    showDifficulty: false,
    showImage: false,
    image: "",
  };
}

function clip(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

export function cleanMissionCard(raw: unknown): MissionCard {
  const base = emptyMissionCard();
  if (!raw || typeof raw !== "object") return base;
  const row = raw as Partial<MissionCard>;
  return {
    missionType: clip(row.missionType, 40),
    headcount: clip(row.headcount, 24),
    duration: clip(row.duration, 24),
    requirement: clip(row.requirement, 80),
    difficulty: clip(row.difficulty, 24),
    showType: Boolean(row.showType),
    showHeadcount: Boolean(row.showHeadcount),
    showDuration: Boolean(row.showDuration),
    showRequirement: Boolean(row.showRequirement),
    showDifficulty: Boolean(row.showDifficulty),
    showImage: Boolean(row.showImage),
    image: String(row.image ?? "").startsWith("data:image/") ? String(row.image).slice(0, 500_000) : "",
  };
}

async function ensureMissionTables() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists missions (
      id text primary key,
      title text not null default '',
      detail text not null default '',
      sort_n integer not null default 0,
      created_at bigint not null default 0
    )`,
  );
  await sql.query(
    `create table if not exists mission_done (
      mission_id text not null,
      tab_id text not null,
      at bigint not null default 0,
      primary key (mission_id, tab_id)
    )`,
  );
  await sql.query(
    `create table if not exists party_current_mission (
      k text primary key,
      mission_id text not null default '',
      updated_at bigint not null default 0
    )`,
  );
  await sql.query(`alter table missions add column if not exists kind text not null default ''`);
  await sql.query(`alter table missions add column if not exists series text not null default ''`);
  await sql.query(`alter table missions add column if not exists natures text not null default ''`);
  await sql.query(`alter table missions add column if not exists code text not null default ''`);
  await sql.query(`alter table missions add column if not exists ending text not null default ''`);
  await sql.query(`alter table missions add column if not exists card text not null default ''`);
  await sql.query(
    `create table if not exists mission_flow_link (
      mission_id text primary key,
      flow_module text not null default '',
      updated_at bigint not null default 0
    )`,
  );
}

function compareCode(a: string, b: string) {
  return a.localeCompare(b, "zh-Hant", { numeric: true, sensitivity: "base" });
}

function nextMissionId() {
  return `m-${Date.now().toString(36)}`;
}

function parseList<T extends string>(raw: string | undefined | null, allowed: readonly T[]): T[] {
  const seen = new Set<T>();
  for (const part of (raw ?? "").split(/[,，|]/)) {
    const text = part.trim() as T;
    if ((allowed as readonly string[]).includes(text) && !seen.has(text)) seen.add(text);
  }
  return [...seen];
}

function encodeList(list: string[]) {
  return list.join(",");
}

function fromOldKind(kind: string): { series: MissionSeries[]; natures: MissionNature[] } {
  if (kind === "主線") return { series: [], natures: ["主線"] };
  if (kind === "支線" || kind === "直線") return { series: [], natures: ["直線"] };
  if (kind === "個人" || kind === "新手") return { series: [], natures: ["新手"] };
  if (kind === "調查" || kind === "進階") return { series: [], natures: ["進階"] };
  if ((MISSION_SERIES as readonly string[]).includes(kind)) {
    return { series: [kind as MissionSeries], natures: [] };
  }
  return { series: [], natures: [] };
}

export function normalizeSeries(raw: string[] | string | undefined | null): MissionSeries[] {
  if (Array.isArray(raw)) return parseList(raw.join(","), MISSION_SERIES);
  return parseList(raw, MISSION_SERIES);
}

export function normalizeNatures(raw: string[] | string | undefined | null): MissionNature[] {
  if (Array.isArray(raw)) return parseList(raw.join(","), MISSION_NATURES);
  return parseList(raw, MISSION_NATURES);
}

function parseCard(raw: string | null | undefined) {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export async function listMissions(): Promise<Mission[]> {
  await ensureMissionTables();
  const sql = await getSql();
  const rows = await sql.query<{
    id: string;
    title: string;
    detail: string;
    sort_n: number;
    kind: string;
    series: string;
    natures: string;
    code: string;
    ending: string;
    card: string;
  }>(`select id, title, detail, sort_n, kind, series, natures, code, ending, card from missions`);
  const doneRows = await sql.query<{ mission_id: string; tab_id: string }>(
    `select mission_id, tab_id from mission_done`,
  );
  const done = new Map<string, string[]>();
  for (const row of doneRows) {
    const list = done.get(row.mission_id) ?? [];
    list.push(row.tab_id);
    done.set(row.mission_id, list);
  }
  return rows
    .map((row) => {
      let series = normalizeSeries(row.series);
      let natures = normalizeNatures(row.natures);
      if (series.length === 0 && natures.length === 0 && row.kind) {
        const legacy = fromOldKind(row.kind);
        series = legacy.series;
        natures = legacy.natures;
      }
      return {
        id: row.id,
        title: row.title || "",
        code: row.code || "",
        detail: row.detail || "",
        ending: row.ending || "",
        series,
        natures,
        sort: Number(row.sort_n) || 0,
        done: done.get(row.id) ?? [],
        ...cleanMissionCard(parseCard(row.card)),
      };
    })
    .sort((a, b) => {
      const rank = (row: Mission) => {
        const i = MISSION_SERIES.indexOf(row.series[0] as MissionSeries);
        return i < 0 ? 99 : i;
      };
      return rank(a) - rank(b) || a.sort - b.sort || compareCode(a.title || a.id, b.title || b.id);
    });
}

export async function addMission(
  title: string,
  detail: string,
  series: string[] = [],
  natures: string[] = [],
): Promise<Mission[]> {
  const current = await listMissions();
  const id = nextMissionId();
  const sql = await getSql();
  const nextSeries = normalizeSeries(series);
  const nextNatures = normalizeNatures(natures);
  await sql.query(
    `insert into missions (id, title, detail, series, natures, sort_n, created_at)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [id, title.trim(), detail.trim(), encodeList(nextSeries), encodeList(nextNatures), current.length + 1, Date.now()],
  );
  return listMissions();
}

export async function updateMission(
  id: string,
  patch: {
    title?: string;
    code?: string;
    detail?: string;
    ending?: string;
    series?: string[];
    natures?: string[];
    card?: Partial<MissionCard>;
  },
): Promise<Mission[]> {
  await ensureMissionTables();
  const sql = await getSql();
  if (patch.title != null) await sql.query(`update missions set title = $2 where id = $1`, [id, patch.title]);
  if (patch.code != null) await sql.query(`update missions set code = $2 where id = $1`, [id, patch.code.slice(0, 40)]);
  if (patch.detail != null) await sql.query(`update missions set detail = $2 where id = $1`, [id, patch.detail]);
  if (patch.ending != null) await sql.query(`update missions set ending = $2 where id = $1`, [id, patch.ending.slice(0, 2000)]);
  if (patch.series != null) {
    await sql.query(`update missions set series = $2 where id = $1`, [id, encodeList(normalizeSeries(patch.series))]);
  }
  if (patch.natures != null) {
    await sql.query(`update missions set natures = $2 where id = $1`, [id, encodeList(normalizeNatures(patch.natures))]);
  }
  if (patch.card) {
    const current = (await listMissions()).find((row) => row.id === id);
    const next = cleanMissionCard({ ...(current ?? emptyMissionCard()), ...patch.card });
    await sql.query(`update missions set card = $2 where id = $1`, [id, JSON.stringify(next)]);
  }
  return listMissions();
}

export async function moveMission(id: string, dir: -1 | 1): Promise<Mission[]> {
  const rows = await listMissions();
  const current = rows.find((row) => row.id === id);
  if (!current) return rows;
  const key = current.series[0] || "";
  const group = rows.filter((row) => (row.series[0] || "") === key);
  const at = group.findIndex((row) => row.id === id);
  const swap = group[at + dir];
  if (!swap) return rows;
  const sql = await getSql();
  await sql.query(`update missions set sort_n = $2 where id = $1`, [current.id, swap.sort]);
  await sql.query(`update missions set sort_n = $2 where id = $1`, [swap.id, current.sort]);
  return listMissions();
}

export async function deleteMission(id: string): Promise<Mission[]> {
  await ensureMissionTables();
  const sql = await getSql();
  await sql.query(`delete from mission_done where mission_id = $1`, [id]);
  await sql.query(`delete from missions where id = $1`, [id]);
  return listMissions();
}

export async function setMissionDone(missionId: string, tabId: string, done: boolean): Promise<Mission[]> {
  await ensureMissionTables();
  const sql = await getSql();
  const key = tabId.trim().toLowerCase();
  if (done) {
    await sql.query(
      `insert into mission_done (mission_id, tab_id, at)
       values ($1,$2,$3)
       on conflict (mission_id, tab_id) do update set at = excluded.at`,
      [missionId, key, Date.now()],
    );
  } else {
    await sql.query(`delete from mission_done where mission_id = $1 and tab_id = $2`, [missionId, key]);
  }
  return listMissions();
}

export function missionSuitable(
  character: { occupation?: string; affiliation?: string; tags?: string[] },
  series: string[],
) {
  if (!series.length) return true;
  const text = `${character.occupation ?? ""} ${character.affiliation ?? ""} ${(character.tags ?? []).join(" ")}`;
  const enforcer = /執法|警官|警察|邊防/.test(text);
  const detective = /靈探|偵探|黑貓/.test(text);
  const academy = (/學生/.test(text) || /學院|術士/.test(text)) && !detective && !enforcer;
  return series.some((item) => {
    if (item === "執法隊") return enforcer;
    if (item === "靈探") return detective;
    if (item === "術士學院") return academy;
    return false;
  });
}

export function characterDone(missions: Mission[], tabId: string) {
  const key = tabId.trim().toLowerCase();
  return missions.filter((row) => row.done.some((id) => id.trim().toLowerCase() === key));
}

export async function getPartyMissionId(): Promise<string> {
  try {
    await ensureMissionTables();
    const sql = await getSql();
    const rows = await sql.query<{ mission_id: string }>(
      `select mission_id from party_current_mission where k = 'live' limit 1`,
    );
    return rows[0]?.mission_id?.trim() ?? "";
  } catch {
    return "";
  }
}

export async function setPartyMissionId(missionId: string) {
  await ensureMissionTables();
  const sql = await getSql();
  const id = missionId.trim();
  await sql.query(
    `insert into party_current_mission (k, mission_id, updated_at)
     values ('live', $1, $2)
     on conflict (k) do update set
       mission_id = excluded.mission_id,
       updated_at = excluded.updated_at`,
    [id, Date.now()],
  );
  return id;
}

export async function getPartyMissionLabel() {
  const id = await getPartyMissionId();
  if (!id) return "";
  const row = (await listMissions()).find((item) => item.id === id);
  if (!row) return "";
  return row.title.trim() || "未命名模組";
}

/** 模組 ↔ 流程對應：流程 module 名來自 Sheet 分頁，唔一定等於模組 title，所以要綁定。 */
export async function getMissionFlowModule(missionId: string): Promise<string> {
  await ensureMissionTables();
  const sql = await getSql();
  const rows = await sql.query<{ flow_module: string }>(
    `select flow_module from mission_flow_link where mission_id = $1 limit 1`,
    [missionId.trim()],
  );
  return rows[0]?.flow_module ?? "";
}

export async function setMissionFlowModule(missionId: string, flowModule: string) {
  await ensureMissionTables();
  const sql = await getSql();
  const name = flowModule.trim().slice(0, 80);
  await sql.query(
    `insert into mission_flow_link (mission_id, flow_module, updated_at) values ($1, $2, $3)
     on conflict (mission_id) do update set
       flow_module = excluded.flow_module,
       updated_at = excluded.updated_at`,
    [missionId.trim(), name, Date.now()],
  );
  return name;
}
