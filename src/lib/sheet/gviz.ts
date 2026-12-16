import { META_SHEET_RE, SPREADSHEET_ID } from "./types.ts";
import type { Grid } from "./parse.ts";

export function parseCsv(text: string): Grid {
  const rows: Grid = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((c) => c.trim())) rows.push(row);
  }
  return rows;
}

const FETCH_HEADERS = {
  "user-agent": "Mozilla/5.0 (compatible; VelenkaSheet/1.0; +https://grok.me)",
  accept: "text/html,text/csv,text/plain,application/javascript,*/*",
};

const GRID_TTL_MS = 25_000;

const gridMem = globalThis as typeof globalThis & {
  __velenkaGrids__?: Map<string, { at: number; grid: Grid }>;
};

function gridStore() {
  gridMem.__velenkaGrids__ ??= new Map();
  return gridMem.__velenkaGrids__;
}

function isLoginWall(text: string): boolean {
  return (
    text.startsWith("<") &&
    (text.includes("ServiceLogin") ||
      text.includes("Sign in to your Google Account") ||
      text.includes("accounts.google.com"))
  );
}

export async function fetchGvizGrid(
  sheetName: string,
  spreadsheetId: string = SPREADSHEET_ID,
  opts?: { minRows?: number; gid?: string; bust?: boolean },
): Promise<Grid> {
  const cacheKey = `${spreadsheetId}:${opts?.gid || sheetName}`;
  if (!opts?.bust) {
    const hit = gridStore().get(cacheKey);
    if (hit && Date.now() - hit.at < GRID_TTL_MS) return hit.grid;
  }
  const params = new URLSearchParams({
    tqx: "out:csv",
    headers: "0",
  });
  if (opts?.gid) params.set("gid", opts.gid);
  else params.set("sheet", sheetName);
  if (opts?.bust) params.set("_", String(Date.now()));
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?${params}`;
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    redirect: "follow",
    cache: opts?.bust ? "no-store" : "default",
  });
  if (!res.ok) {
    throw new Error(`無法讀取分頁「${sheetName}」（${res.status}）`);
  }
  const text = await res.text();
  if (isLoginWall(text)) {
    throw new Error("PRIVATE_SHEET");
  }
  if (text.startsWith("<") || text.includes("google.visualization.Query.setResponse")) {
    throw new Error(`找不到分頁「${sheetName}」`);
  }
  const grid = parseCsv(text);
  const minRows = opts?.minRows ?? 5;
  if (grid.length < minRows) {
    throw new Error(`找不到分頁「${sheetName}」`);
  }
  gridStore().set(cacheKey, { at: Date.now(), grid });
  return grid;
}

export const KNOWN_TABS = [
  "Amy-01",
  "Mark-01",
  "Don-01",
  "Sica-01",
  "Shirley-01",
  "Gary-01",
  "Linda-01",
  "Wai-02",
  "Mavis-02",
  "Wai-01",
  "Mavis-01",
  "Eva-01",
  "FF-01",
  "Waffle-01",
] as const;

const TAB_TTL_MS = 20_000;

const mem = globalThis as typeof globalThis & {
  __velenkaTabs__?: { at: number; tabs: string[] };
  __velenkaSheetTabs__?: Map<string, { at: number; tabs: SheetTab[] }>;
};

function unescapeSheetName(value: string): string {
  return value
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/\\(.)/g, "$1")
    .trim();
}

export type SheetTab = { name: string; gid: string };

export async function listSheetTabs(
  spreadsheetId: string,
  opts?: { bust?: boolean },
): Promise<SheetTab[]> {
  mem.__velenkaSheetTabs__ ??= new Map();
  const cached = mem.__velenkaSheetTabs__.get(spreadsheetId);
  if (!opts?.bust && cached && Date.now() - cached.at < TAB_TTL_MS) return cached.tabs;
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/preview`;
  const res = await fetch(url, { headers: FETCH_HEADERS, redirect: "follow" });
  const html = await res.text();
  if (!res.ok || isLoginWall(html)) {
    throw new Error("PRIVATE_SHEET");
  }
  const tabs = [
    ...html.matchAll(
      /items\.push\(\{\s*name:\s*"([^"]+)"[\s\S]*?gid:\s*"(\d+)"/g,
    ),
  ].map((m) => ({ name: unescapeSheetName(m[1]), gid: m[2] }));
  if (tabs.length === 0) {
    const names = [...html.matchAll(/items\.push\(\{\s*name:\s*"([^"]+)"/g)].map(
      (m) => unescapeSheetName(m[1]),
    );
    return names.map((name) => ({ name, gid: "" }));
  }
  mem.__velenkaSheetTabs__.set(spreadsheetId, { at: Date.now(), tabs });
  return tabs;
}

export async function listCharacterSheetTabs(): Promise<SheetTab[]> {
  try {
    const tabs = (await listSheetTabs(SPREADSHEET_ID)).filter(
      (t) => t.name.length > 0 && t.name.length < 80 && !META_SHEET_RE.test(t.name),
    );
    if (tabs.length > 0) return tabs;
  } catch {
    /* fall through */
  }
  return KNOWN_TABS.map((name) => ({ name, gid: "" }));
}

export async function listCharacterTabs(): Promise<string[]> {
  return (await listCharacterSheetTabs()).map((t) => t.name);
}
