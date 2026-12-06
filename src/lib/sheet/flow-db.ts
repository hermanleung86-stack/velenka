import { getSql } from "../db.ts";
import { fetchGvizGrid, listSheetTabs } from "./gviz.ts";
import type { Grid } from "./parse.ts";
import { FLOW_SPREADSHEET_ID } from "./types.ts";

export type FlowClipMeta = {
  id: string;
  name: string;
  in: number;
  out: number;
  dur: number;
};

export type FlowBeat = {
  id: string;
  module: string;
  scene: string;
  location: string;
  source: string;
  content: string;
  note: string;
  clipName: string;
  clipIn: number;
  clipOut: number;
  clipDur: number;
  hasClip: boolean;
  clips: FlowClipMeta[];
  sort: number;
  origin: "sheet" | "web";
};

async function ensureFlowTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists flow_beats (
      id text primary key,
      module text not null default '',
      scene text not null default '',
      location text not null default '',
      source text not null default '',
      content text not null default '',
      note text not null default '',
      sort_n integer not null default 0,
      origin text not null default 'web',
      updated_at bigint not null default 0
    )`,
  );
  await sql.query(
    `create table if not exists flow_skipped (
      module text primary key
    )`,
  );
  await sql.query(
    `alter table flow_beats add column if not exists sfx text not null default ''`,
  );
  await sql.query(
    `alter table flow_beats add column if not exists clip text not null default ''`,
  );
  await sql.query(
    `alter table flow_beats add column if not exists clip_name text not null default ''`,
  );
  await sql.query(
    `alter table flow_beats add column if not exists clip_in double precision not null default 0`,
  );
  await sql.query(
    `alter table flow_beats add column if not exists clip_out double precision not null default 0`,
  );
  await sql.query(
    `alter table flow_beats add column if not exists clip_dur double precision not null default 0`,
  );
  await sql.query(
    `alter table flow_beats add column if not exists clips_meta text not null default ''`,
  );
  await sql.query(
    `alter table flow_beats add column if not exists clips_data text not null default ''`,
  );
}

function sceneKey(raw: string) {
  return raw.replace(/\s+/g, " ").trim();
}

export function parseClipMeta(raw: string | null | undefined): FlowClipMeta[] {
  if (!raw) return [];
  try {
    const rows = JSON.parse(raw) as unknown;
    if (!Array.isArray(rows)) return [];
    const clips: FlowClipMeta[] = [];
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const item = row as Record<string, unknown>;
      const id = String(item.id ?? "").trim();
      if (!id) continue;
      clips.push({
        id,
        name: String(item.name ?? ""),
        in: Number(item.in) || 0,
        out: Number(item.out) || 0,
        dur: Number(item.dur) || 0,
      });
    }
    return clips;
  } catch {
    return [];
  }
}

function parseClipData(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const rows = JSON.parse(raw) as unknown;
    if (!rows || typeof rows !== "object" || Array.isArray(rows)) return {};
    const data: Record<string, string> = {};
    for (const [key, value] of Object.entries(rows)) {
      if (typeof value === "string" && value) data[key] = value;
    }
    return data;
  } catch {
    return {};
  }
}

function clipsFromRow(row: {
  clip_name?: string;
  clip_in?: number;
  clip_out?: number;
  clip_dur?: number;
  has_clip?: number;
  clips_meta?: string;
}): FlowClipMeta[] {
  const saved = parseClipMeta(row.clips_meta);
  if (saved.length > 0) return saved;
  if (Number(row.has_clip) > 0 || row.clip_name) {
    return [{
      id: "legacy",
      name: row.clip_name ?? "",
      in: Number(row.clip_in) || 0,
      out: Number(row.clip_out) || 0,
      dur: Number(row.clip_dur) || 0,
    }];
  }
  return [];
}

const HEADER_LABEL = /^(地點|地点|信息來源|資料來源|内容|內容|備注|備註)$/;

function findHeader(grid: Grid): string[] | null {
  const limit = Math.min(grid.length, 6);
  for (let i = 0; i < limit; i += 1) {
    const row = grid[i].map((cell) => (cell ?? "").trim());
    if (row.some((cell) => HEADER_LABEL.test(cell))) return row;
  }
  return null;
}

function colIndex(header: string[] | null, labels: string[]): number {
  if (!header) return -1;
  return header.findIndex((cell) => labels.includes(cell));
}

export function parseFlowGrid(module: string, grid: Grid): FlowBeat[] {
  const header = findHeader(grid);
  let locationCol = colIndex(header, ["地點", "地点"]);
  const sourceCol = colIndex(header, ["信息來源", "資料來源"]);
  const contentCol = colIndex(header, ["内容", "內容"]);
  const noteCol = colIndex(header, ["備注", "備註"]);
  const extraContentCol =
    header && contentCol >= 0 && !(header[contentCol + 1] ?? "").trim()
      ? contentCol + 1
      : -1;
  if (
    locationCol < 0 &&
    header &&
    sourceCol !== 1 &&
    contentCol !== 1 &&
    noteCol !== 1 &&
    extraContentCol !== 1
  ) {
    locationCol = 1;
  }
  const used = new Set(
    [0, locationCol, sourceCol, contentCol, noteCol, extraContentCol].filter(
      (index) => index >= 0,
    ),
  );

  let scene = "scene";
  let location = "";
  let sort = 0;
  const beats: FlowBeat[] = [];

  for (const raw of grid) {
    const cells = raw.map((cell) => (cell ?? "").trim());
    const lead = cells[0] ?? "";
    if (/^scene/i.test(lead)) {
      const nextScene = sceneKey(lead);
      if (nextScene !== scene) {
        scene = nextScene;
        location = "";
      }
    }

    const headerRow =
      cells.some((cell) => HEADER_LABEL.test(cell)) &&
      !cells.some(
        (cell, index) =>
          cell &&
          !HEADER_LABEL.test(cell) &&
          !(index === 0 && /^scene/i.test(cell)),
      );
    if (headerRow) continue;

    const place = lead && !/^scene/i.test(lead) ? lead : "";
    let source = sourceCol >= 0 ? cells[sourceCol] ?? "" : "";
    let content = contentCol >= 0 ? cells[contentCol] ?? "" : "";
    let note = noteCol >= 0 ? cells[noteCol] ?? "" : "";
    let locCell = locationCol >= 0 ? cells[locationCol] ?? "" : "";
    if (HEADER_LABEL.test(source)) source = "";
    if (HEADER_LABEL.test(content)) content = "";
    if (HEADER_LABEL.test(note)) note = "";
    if (HEADER_LABEL.test(locCell)) locCell = "";
    if (extraContentCol >= 0 && cells[extraContentCol]) {
      content = [content, cells[extraContentCol]].filter(Boolean).join("\n");
    }

    const leftovers = cells.filter(
      (cell, index) => cell && !used.has(index) && !HEADER_LABEL.test(cell),
    );

    if (!header) {
      if (place) location = place;
      const body = cells.filter(
        (cell, index) =>
          cell && !(index === 0 && (cell === place || /^scene/i.test(cell))),
      );
      if (body.length === 0) continue;
      sort += 1;
      beats.push({
        id: `${module}:${scene}:${String(sort).padStart(3, "0")}`,
        module,
        scene,
        location,
        source: "",
        content: body.join("\n"),
        note: "",
        clipName: "",
        clipIn: 0,
        clipOut: 0,
        clipDur: 0,
        hasClip: false,
        clips: [],
        sort,
        origin: "sheet",
      });
      continue;
    }

    if (locCell) {
      if (locCell.length > 36 || locCell.includes("\n")) {
        content = [content, locCell].filter(Boolean).join("\n");
      } else {
        location = locCell;
      }
    }
    if (place) location = place;
    const prose = leftovers.filter((cell) => cell.length > 2);
    if (prose.length > 0) {
      content = [content, ...prose].filter(Boolean).join("\n");
    }
    if (!source && !content && !note) {
      if (/^scene/i.test(lead)) continue;
      if (!locCell) continue;
      content = locCell;
    }
    sort += 1;
    beats.push({
      id: `${module}:${scene}:${String(sort).padStart(3, "0")}`,
      module,
      scene,
      location,
      source,
      content,
      note,
      clipName: "",
      clipIn: 0,
      clipOut: 0,
      clipDur: 0,
      hasClip: false,
      clips: [],
      sort,
      origin: "sheet",
    });
  }
  return beats;
}

export async function listFlowBeats(module?: string): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  const rows = module
    ? await sql.query<{
        id: string;
        module: string;
        scene: string;
        location: string;
        source: string;
        content: string;
        note: string;
        clip_name: string;
        clip_in: number;
        clip_out: number;
        clip_dur: number;
        clips_meta: string;
        has_clip: number;
        sort_n: number;
        origin: string;
      }>(
        `select id, module, scene, location, source, content, note, clip_name, clip_in, clip_out, clip_dur, clips_meta,
                case when length(clips_meta) > 2 or length(clip) > 0 then 1 else 0 end as has_clip, sort_n, origin
           from flow_beats where module = $1
           order by sort_n, id`,
        [module],
      )
    : await sql.query<{
        id: string;
        module: string;
        scene: string;
        location: string;
        source: string;
        content: string;
        note: string;
        clip_name: string;
        clip_in: number;
        clip_out: number;
        clip_dur: number;
        clips_meta: string;
        has_clip: number;
        sort_n: number;
        origin: string;
      }>(
        `select id, module, scene, location, source, content, note, clip_name, clip_in, clip_out, clip_dur, clips_meta,
                case when length(clips_meta) > 2 or length(clip) > 0 then 1 else 0 end as has_clip, sort_n, origin
           from flow_beats order by module, sort_n, id`,
      );
  return rows.map((row) => ({
    id: row.id,
    module: row.module,
    scene: row.scene,
    location: row.location,
    source: row.source,
    content: row.content,
    note: row.note,
    clipName: row.clip_name ?? "",
    clipIn: Number(row.clip_in) || 0,
    clipOut: Number(row.clip_out) || 0,
    clipDur: Number(row.clip_dur) || 0,
    hasClip: Number(row.has_clip) > 0,
    clips: clipsFromRow(row),
    sort: Number(row.sort_n) || 0,
    origin: row.origin === "sheet" ? "sheet" : "web",
  }));
}

export async function listFlowModules(): Promise<string[]> {
  await ensureFlowTable();
  const sql = await getSql();
  const rows = await sql.query<{ module: string }>(
    `select distinct module from flow_beats order by module`,
  );
  return rows.map((row) => row.module).filter(Boolean);
}

export async function pullFlowFromSheet(): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  const tabs = await listSheetTabs(FLOW_SPREADSHEET_ID);
  const modules = tabs.length ? tabs : [{ name: "山神", gid: "0" }];
  const now = Date.now();
  for (const tab of modules) {
    const name = tab.name.trim();
    if (!name) continue;
    const skipped = await sql.query<{ module: string }>(
      `select module from flow_skipped where module = $1`,
      [name],
    );
    if (skipped.length > 0) continue;
    const grid = await fetchGvizGrid(name, FLOW_SPREADSHEET_ID, {
      gid: tab.gid || undefined,
      minRows: 0,
      bust: true,
    }).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "PRIVATE_SHEET") throw err;
      if (msg.includes("找不到分頁") || msg.includes("無法讀取分頁")) return null;
      throw err;
    });
    if (!grid) continue;
    const beats = parseFlowGrid(name, grid);
    const previous = await sql.query<{
      id: string;
      clip: string;
      clip_name: string;
      clip_in: number;
      clip_out: number;
      clip_dur: number;
      clips_meta: string;
      clips_data: string;
    }>(
      `select id, clip, clip_name, clip_in, clip_out, clip_dur, clips_meta, clips_data from flow_beats where module = $1`,
      [name],
    );
    const keptClip = new Map(previous.map((row) => [row.id, row]));
    await sql.query(`delete from flow_beats where module = $1`, [name]);
    for (const beat of beats) {
      await sql.query(
        `insert into flow_beats
           (id, module, scene, location, source, content, note, clip, clip_name, clip_in, clip_out, clip_dur, clips_meta, clips_data, sort_n, origin, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'sheet',$16)
         on conflict (id) do update set
           scene = excluded.scene,
           location = excluded.location,
           source = excluded.source,
           content = excluded.content,
           note = excluded.note,
           clip = excluded.clip,
           clip_name = excluded.clip_name,
           clip_in = excluded.clip_in,
           clip_out = excluded.clip_out,
           clip_dur = excluded.clip_dur,
           clips_meta = excluded.clips_meta,
           clips_data = excluded.clips_data,
           sort_n = excluded.sort_n,
           origin = 'sheet',
           updated_at = excluded.updated_at`,
        [
          beat.id,
          beat.module,
          beat.scene,
          beat.location,
          beat.source,
          beat.content,
          beat.note,
          keptClip.get(beat.id)?.clip ?? "",
          keptClip.get(beat.id)?.clip_name ?? "",
          Number(keptClip.get(beat.id)?.clip_in) || 0,
          Number(keptClip.get(beat.id)?.clip_out) || 0,
          Number(keptClip.get(beat.id)?.clip_dur) || 0,
          keptClip.get(beat.id)?.clips_meta ?? "",
          keptClip.get(beat.id)?.clips_data ?? "",
          beat.sort,
          now,
        ],
      );
    }
  }
  return listFlowBeats();
}

function nextWebId(existing: string[]) {
  let max = 0;
  for (const id of existing) {
    const m = id.match(/:W-(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `W-${String(max + 1).padStart(3, "0")}`;
}

export async function addFlowBeat(input: {
  module: string;
  scene: string;
  location: string;
  source: string;
  content: string;
  note?: string;
}): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  const module = input.module.trim() || "自訂";
  const current = await listFlowBeats(module);
  const id = `${module}:${nextWebId(current.map((row) => row.id))}`;
  const sort = (current[current.length - 1]?.sort ?? 0) + 1;
  await sql.query(
    `insert into flow_beats
       (id, module, scene, location, source, content, note, sort_n, origin, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,'web',$9)`,
    [
      id,
      module,
      sceneKey(input.scene) || "scene",
      input.location.trim(),
      input.source.trim(),
      input.content.trim(),
      (input.note ?? "").trim(),
      sort,
      Date.now(),
    ],
  );
  return listFlowBeats();
}

export async function updateFlowBeat(input: {
  id: string;
  scene?: string;
  location?: string;
  source?: string;
  content?: string;
  note?: string;
  clipIn?: number;
  clipOut?: number;
}): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  const rows = await sql.query<
    FlowBeat & { sort_n?: number; clip_in?: number; clip_out?: number }
  >(
    `select id, module, scene, location, source, content, note, clip_name, clip_in, clip_out, clip_dur,
            case when length(clip) > 0 then 1 else 0 end as has_clip, sort_n, origin
       from flow_beats where id = $1 limit 1`,
    [input.id],
  );
  const prev = rows[0];
  if (!prev) return listFlowBeats();
  await sql.query(
    `update flow_beats set
       scene = $2, location = $3, source = $4, content = $5, note = $6,
       clip_in = $7, clip_out = $8,
       origin = 'web', updated_at = $9
     where id = $1`,
    [
      input.id,
      input.scene != null ? sceneKey(input.scene) : prev.scene,
      input.location != null ? input.location.trim() : prev.location,
      input.source != null ? input.source.trim() : prev.source,
      input.content != null ? input.content.trim() : prev.content,
      input.note != null ? input.note.trim() : prev.note,
      input.clipIn != null ? input.clipIn : Number(prev.clip_in) || 0,
      input.clipOut != null ? input.clipOut : Number(prev.clip_out) || 0,
      Date.now(),
    ],
  );
  return listFlowBeats();
}

export async function getFlowClip(
  id: string,
  clipId?: string,
): Promise<{
  clip: string;
  name: string;
  clipIn: number;
  clipOut: number;
  clipId: string;
} | null> {
  await ensureFlowTable();
  const pack = await loadClipPack(id);
  if (!pack) return null;
  const item = (clipId ? pack.meta.find((row) => row.id === clipId) : pack.meta[0]) ?? null;
  if (!item) return null;
  const clip = pack.data[item.id] ?? "";
  if (!clip) return null;
  return {
    clip,
    name: item.name,
    clipIn: item.in,
    clipOut: item.out,
    clipId: item.id,
  };
}

async function loadClipPack(id: string): Promise<{
  meta: FlowClipMeta[];
  data: Record<string, string>;
} | null> {
  const sql = await getSql();
  const rows = await sql.query<{
    clip: string;
    clip_name: string;
    clip_in: number;
    clip_out: number;
    clip_dur: number;
    clips_meta: string;
    clips_data: string;
  }>(
    `select clip, clip_name, clip_in, clip_out, clip_dur, clips_meta, clips_data
       from flow_beats where id = $1 limit 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const data = parseClipData(row.clips_data);
  let meta = parseClipMeta(row.clips_meta);
  if (meta.length === 0 && row.clip) {
    meta = [{
      id: "legacy",
      name: row.clip_name ?? "",
      in: Number(row.clip_in) || 0,
      out: Number(row.clip_out) || 0,
      dur: Number(row.clip_dur) || 0,
    }];
    data.legacy = row.clip;
  }
  return { meta, data };
}

async function writeClipPack(id: string, meta: FlowClipMeta[], data: Record<string, string>) {
  const sql = await getSql();
  const kept: Record<string, string> = {};
  for (const item of meta) {
    if (data[item.id]) kept[item.id] = data[item.id];
  }
  const live = meta.filter((item) => kept[item.id]);
  const first = live[0];
  await sql.query(
    `update flow_beats set
       clips_meta = $2, clips_data = $3,
       clip = $4, clip_name = $5, clip_in = $6, clip_out = $7, clip_dur = $8,
       origin = 'web', updated_at = $9
     where id = $1`,
    [
      id,
      JSON.stringify(live),
      JSON.stringify(kept),
      first ? kept[first.id] ?? "" : "",
      first?.name ?? "",
      first?.in ?? 0,
      first?.out ?? 0,
      first?.dur ?? 0,
      Date.now(),
    ],
  );
}

export async function addFlowClip(input: {
  id: string;
  clip: string;
  name: string;
  clipIn: number;
  clipOut: number;
  clipDur: number;
}): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const pack = await loadClipPack(input.id);
  if (!pack) return listFlowBeats();
  if (pack.meta.length >= 8) throw new Error("一列最多 8 個聲音");
  const clipId = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  pack.meta.push({
    id: clipId,
    name: input.name.trim() || "聲音",
    in: input.clipIn,
    out: input.clipOut,
    dur: input.clipDur,
  });
  pack.data[clipId] = input.clip;
  await writeClipPack(input.id, pack.meta, pack.data);
  return listFlowBeats();
}

export async function saveFlowClips(
  id: string,
  clips: FlowClipMeta[],
): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const pack = await loadClipPack(id);
  if (!pack) return listFlowBeats();
  const known = new Map(pack.meta.map((item) => [item.id, item]));
  const next: FlowClipMeta[] = [];
  for (const item of clips) {
    const prev = known.get(item.id);
    if (!prev) continue;
    const start = Math.max(0, Number(item.in) || 0);
    const end = Math.max(start, Number(item.out) || 0);
    next.push({
      id: prev.id,
      name: prev.name,
      in: Number(start.toFixed(2)),
      out: Number(end.toFixed(2)),
      dur: prev.dur,
    });
  }
  await writeClipPack(id, next, pack.data);
  return listFlowBeats();
}

export async function setFlowClip(input: {
  id: string;
  clip: string;
  name: string;
  clipIn: number;
  clipOut: number;
  clipDur: number;
}): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  await sql.query(
    `update flow_beats set
       clip = $2, clip_name = $3, clip_in = $4, clip_out = $5, clip_dur = $6,
       origin = 'web', updated_at = $7
     where id = $1`,
    [
      input.id,
      input.clip,
      input.name.trim(),
      input.clipIn,
      input.clipOut,
      input.clipDur,
      Date.now(),
    ],
  );
  return listFlowBeats();
}

export async function setFlowSceneLocation(
  module: string,
  scene: string,
  location: string,
): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  await sql.query(
    `update flow_beats set location = $3, origin = 'web', updated_at = $4
      where module = $1 and scene = $2`,
    [module, scene, location.trim(), Date.now()],
  );
  return listFlowBeats();
}

export async function deleteFlowBeat(id: string): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  await sql.query(`delete from flow_beats where id = $1`, [id]);
  return listFlowBeats();
}

export async function renameFlowScene(
  module: string,
  from: string,
  to: string,
): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  const next = sceneKey(to);
  const prev = sceneKey(from);
  if (!next || next === prev) return listFlowBeats();
  await sql.query(
    `update flow_beats set scene = $3, origin = 'web', updated_at = $4
      where module = $1 and scene = $2`,
    [module, prev, next, Date.now()],
  );
  return listFlowBeats();
}

export async function deleteFlowScene(
  module: string,
  scene: string,
): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  await sql.query(`delete from flow_beats where module = $1 and scene = $2`, [
    module,
    scene,
  ]);
  return listFlowBeats();
}

export async function deleteFlowModule(module: string): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  const name = module.trim();
  await sql.query(`delete from flow_beats where module = $1`, [name]);
  if (name) {
    await sql.query(
      `insert into flow_skipped (module) values ($1) on conflict (module) do nothing`,
      [name],
    );
  }
  return listFlowBeats();
}

export async function restoreFlowModules(): Promise<FlowBeat[]> {
  await ensureFlowTable();
  const sql = await getSql();
  await sql.query(`delete from flow_skipped`);
  return pullFlowFromSheet();
}
