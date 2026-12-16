import { portraitFileKey, portraitStamp } from "./portrait-url.ts";
import { loadPortraitFromDb, savePortraitToDb } from "./portrait-db.ts";
import { fetchGvizGrid, listSheetTabs } from "./gviz.ts";
import { firstImageUrl } from "./enemy.ts";
import { SPREADSHEET_ID } from "./types.ts";

function io() {
  return import("node:fs/promises");
}

function join(...parts: string[]) {
  let abs = false;
  const segments: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("/")) {
      abs = true;
      segments.length = 0;
    }
    for (const bit of part.split("/")) {
      if (!bit || bit === ".") continue;
      if (bit === "..") segments.pop();
      else segments.push(bit);
    }
  }
  return (abs ? "/" : "") + segments.join("/");
}

const FETCH_HEADERS = {
  "user-agent": "Mozilla/5.0 (compatible; VelenkaSheet/1.0; +https://grok.me)",
  accept: "text/html,image/*,*/*",
};

const IMAGE_TTL_MS = 60 * 60 * 1000;
const LIST_TTL_MS = 30_000;

type PortraitRow = { url: string; bytes?: Uint8Array; type?: string; at: number };

const mem = globalThis as typeof globalThis & {
  __velenkaEnemyPortraits__?: Map<string, PortraitRow>;
  __velenkaSheetImageLists__?: Map<string, { urls: string[]; at: number }>;
};

function store() {
  mem.__velenkaEnemyPortraits__ ??= new Map();
  return mem.__velenkaEnemyPortraits__;
}

function listStore() {
  mem.__velenkaSheetImageLists__ ??= new Map();
  return mem.__velenkaSheetImageLists__;
}

function scoped(kind: "e" | "c", id: string) {
  return `${kind}:${id.trim()}`;
}

function cleanImageUrl(raw: string): string {
  let url = raw.replace(/[),;]+$/, "");
  if (/w1200-h630|og-image|=s0$/i.test(url)) return "";
  const size = url.match(/=s(\d+)$/i);
  if (size) {
    const n = Number(size[1]);
    if (Number.isFinite(n) && n > 0 && n < 1600) {
      return url.replace(/=s\d+$/i, "=s1600");
    }
    return url;
  }
  if (/=w\d+-h\d+/i.test(url) && !/w1200-h630/i.test(url)) {
    return url.replace(/=w\d+-h\d+(?:-[a-z]+)*$/i, "=s1600");
  }
  return url;
}

export function extractSheetImageUrls(html: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string) => {
    const original = raw.replace(/[),;]+$/, "");
    const url = cleanImageUrl(raw);
    for (const candidate of [url, original]) {
      if (!candidate || seen.has(candidate)) continue;
      seen.add(candidate);
      found.push(candidate);
    }
  };
  for (const match of html.matchAll(
    /src=['"](https:\/\/docs\.google\.com\/sheets-images-rt\/[^'"]+)['"]/g,
  )) {
    push(match[1] ?? "");
  }
  for (const match of html.matchAll(
    /waffle-embedded-object-overlay[\s\S]{0,1200}?src=['"](https:\/\/docs\.google\.com\/sheets-images-rt\/[^'"]+)['"]/g,
  )) {
    push(match[1] ?? "");
  }
  const patterns = [
    /https:\/\/docs\.google\.com\/sheets-images-rt\/[A-Za-z0-9_=-]+/g,
    /https:\/\/lh[0-9-]+\.googleusercontent\.com\/[^\s"'<>]+/g,
  ];
  for (const re of patterns) {
    for (const match of html.matchAll(re)) push(match[0]);
  }
  return found;
}

export async function fetchSheetImageUrls(
  spreadsheetId: string,
  gid: string,
): Promise<string[]> {
  if (!gid) return [];
  const key = `${spreadsheetId}:${gid}`;
  const cached = listStore().get(key);
  if (cached && Date.now() - cached.at < LIST_TTL_MS) return cached.urls;
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/preview/sheet?gid=${encodeURIComponent(gid)}`;
  const res = await fetch(url, { headers: FETCH_HEADERS, redirect: "follow" });
  if (!res.ok) return [];
  const html = await res.text();
  if (html.includes("ServiceLogin") || html.includes("accounts.google.com")) return [];
  const urls = extractSheetImageUrls(html);
  if (urls.length) listStore().set(key, { urls, at: Date.now() });
  return urls;
}

function remember(key: string, url: string) {
  if (!key || !url) return;
  const map = store();
  const prev = map.get(key);
  if (prev && prev.url === url && Date.now() - prev.at < IMAGE_TTL_MS) return;
  map.set(key, {
    url,
    at: Date.now(),
    bytes: prev?.url === url ? prev.bytes : undefined,
    type: prev?.url === url ? prev.type : undefined,
  });
}

export function rememberEnemyPortrait(id: string, url: string) {
  remember(scoped("e", id), url);
}

export function rememberCharacterPortrait(id: string, url: string) {
  remember(scoped("c", id), url);
}

export function enemyPortraitSrc(id: string): string {
  return `/api/enemy-portrait/${encodeURIComponent(id)}`;
}

export function characterPortraitSrc(id: string, version?: string): string {
  const path = `/api/character-portrait/${encodeURIComponent(id)}`;
  return version ? `${path}?v=${encodeURIComponent(version)}` : path;
}

async function loadBytes(url: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  try {
    const res = await fetch(url, { headers: FETCH_HEADERS, redirect: "follow" });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "image/png";
    if (!type.startsWith("image/")) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength < 32) return null;
    return { bytes: buf, type: type.split(";")[0] };
  } catch {
    return null;
  }
}

export async function fetchPortraitBytes(url: string) {
  return loadBytes(url);
}

function portraitKey(id: string) {
  return portraitFileKey(id);
}

function extFor(type: string) {
  if (type.includes("png")) return "png";
  if (type.includes("webp")) return "webp";
  if (type.includes("gif")) return "gif";
  return "jpg";
}

function typeForName(name: string) {
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}

function portraitDirs() {
  return [
    join(process.cwd(), "public/portraits"),
    "/workspace/public/portraits",
    join(process.cwd(), ".data/hub/portraits"),
    "/workspace/.data/hub/portraits",
    "/tmp/velenka-data/portraits",
  ];
}

export async function saveCharacterPortraitFile(
  id: string,
  bytes: Uint8Array,
  type: string,
): Promise<string> {
  const key = portraitKey(id);
  const ext = extFor(type);
  const name = `${key}.${ext}`;
  for (const dir of portraitDirs()) {
    try {
      await (await io()).mkdir(dir, { recursive: true });
      await (await io()).writeFile(join(dir, name), Buffer.from(bytes));
    } catch {
      /* read-only deploy */
    }
  }
  store().set(scoped("c", id), {
    url: `https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/portraits/${name}`,
    bytes,
    type: type.split(";")[0] || typeForName(name),
    at: Date.now(),
  });
  await savePortraitToDb(id, bytes, type.split(";")[0] || typeForName(name));
  return characterPortraitSrc(id, portraitStamp(bytes));
}

export async function readSavedCharacterPortrait(
  id: string,
): Promise<{ bytes: Uint8Array; type: string } | null> {
  const cached = store().get(scoped("c", id));
  if (cached?.bytes && cached.bytes.byteLength >= 32) {
    return { bytes: cached.bytes, type: cached.type || "image/jpeg" };
  }
  const fromDb = await loadPortraitFromDb(id);
  if (fromDb) {
    store().set(scoped("c", id), {
      url: characterPortraitSrc(id),
      bytes: fromDb.bytes,
      type: fromDb.type,
      at: Date.now(),
    });
    return fromDb;
  }
  const key = portraitKey(id);
  const names = [`${key}.jpg`, `${key}.jpeg`, `${key}.png`, `${key}.webp`, `${key}.gif`];
  const aliases = key.replace(/-\d+$/, "");
  if (aliases && aliases !== key) {
    names.push(`${aliases}.jpg`, `${aliases}.png`);
  }
  for (const dir of portraitDirs()) {
    for (const name of names) {
      try {
        const buf = await (await io()).readFile(join(dir, name));
        if (buf.byteLength < 32) continue;
        const found = { bytes: new Uint8Array(buf), type: typeForName(name) };
        store().set(scoped("c", id), {
          url: `https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/portraits/${name}`,
          bytes: found.bytes,
          type: found.type,
          at: Date.now(),
        });
        void savePortraitToDb(id, found.bytes, found.type);
        return found;
      } catch {
        /* next */
      }
    }
  }
  return null;
}

async function prime(key: string, url: string) {
  remember(key, url);
  const row = store().get(key);
  if (!row || row.bytes) return;
  const loaded = await loadBytes(url);
  if (!loaded) return;
  store().set(key, { ...row, ...loaded, at: Date.now() });
}

export async function primeEnemyPortrait(id: string, url: string) {
  await prime(scoped("e", id), url);
}

export async function primeCharacterPortrait(id: string, url: string) {
  await prime(scoped("c", id), url);
}

const pulling = new Map<string, Promise<{ bytes: Uint8Array; type: string } | null>>();

async function pullPortraitFromSheet(
  id: string,
  gid?: string,
): Promise<{ bytes: Uint8Array; type: string; src: string } | null> {
  const key = id.trim();
  if (!key) return null;
  let sheetGid = gid || "";
  if (!sheetGid) {
    try {
      const tabs = await listSheetTabs(SPREADSHEET_ID);
      const want = key.toLowerCase();
      sheetGid =
        tabs.find((tab) => tab.name === key || tab.name.toLowerCase() === want)
          ?.gid ?? "";
    } catch {
      sheetGid = "";
    }
  }
  const urls: string[] = [];
  if (sheetGid) {
    try {
      listStore().delete(`${SPREADSHEET_ID}:${sheetGid}`);
      urls.push(...(await fetchSheetImageUrls(SPREADSHEET_ID, sheetGid)));
    } catch {
      /* next */
    }
  }
  if (urls.length === 0) {
    try {
      const grid = await fetchGvizGrid(key, SPREADSHEET_ID, { bust: true });
      const fromGrid = firstImageUrl(grid);
      if (fromGrid) urls.push(fromGrid);
    } catch {
      /* next */
    }
  }
  for (const url of urls) {
    const loaded =
      (await loadBytes(url)) ||
      (await loadBytes(url.replace(/=s\d+$/i, ""))) ||
      (await loadBytes(url.replace(/=s1600$/i, "=w320-h230")));
    if (!loaded) continue;
    const src = await saveCharacterPortraitFile(key, loaded.bytes, loaded.type);
    return { ...loaded, src };
  }
  return null;
}

export async function hydrateCharacterPortrait(
  id: string,
  gid?: string,
  opts?: { force?: boolean },
): Promise<{ bytes: Uint8Array; type: string; src?: string } | null> {
  if (!opts?.force) {
    const existing = await readSavedCharacterPortrait(id);
    if (existing) return existing;
  }
  const key = id.trim().toLowerCase();
  const inflight = pulling.get(key);
  if (inflight && !opts?.force) return inflight;
  const work = pullPortraitFromSheet(id, gid).finally(() => pulling.delete(key));
  pulling.set(key, work);
  return work;
}

async function serve(key: string, id: string, maxAge: number): Promise<Response> {
  const saved = key.startsWith("c:") ? await readSavedCharacterPortrait(id) : null;
  if (saved) {
    return new Response(Buffer.from(saved.bytes), {
      headers: {
        "content-type": saved.type,
        "cache-control": `public, max-age=${maxAge}`,
      },
    });
  }
  const map = store();
  let row = map.get(key);
  if (!row) return new Response("Not found", { status: 404 });
  if (!row.bytes || Date.now() - row.at > IMAGE_TTL_MS) {
    const loaded = await loadBytes(row.url);
    if (!loaded) return new Response("Not found", { status: 404 });
    row = { ...row, ...loaded, at: Date.now() };
    map.set(key, row);
  }
  const body = new Uint8Array(row.bytes!);
  return new Response(body, {
    headers: {
      "content-type": row.type || "image/png",
      "cache-control": `public, max-age=${maxAge}`,
    },
  });
}

export async function serveEnemyPortrait(id: string): Promise<Response> {
  const key = id.trim();
  if (!key) return new Response("Not found", { status: 404 });
  return serve(scoped("e", key), key, 3600);
}

export async function serveCharacterPortrait(id: string): Promise<Response> {
  const key = decodeURIComponent(id).trim();
  if (!key) return new Response("Not found", { status: 404 });
  const saved = await hydrateCharacterPortrait(key);
  if (saved) {
    return new Response(Buffer.from(saved.bytes), {
      headers: {
        "content-type": saved.type,
        "cache-control": "public, max-age=60, must-revalidate",
      },
    });
  }
  return serve(scoped("c", key), key, 86400);
}
