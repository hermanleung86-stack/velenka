import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
import { commitPackAddition } from "./pack-purchase.ts";
import {
  ADVENTURE_CELL,
  ADVENTURE_PREFIX,
  ADVENTURE_SHEET,
  ENEMY_CELL,
  ENEMY_PREFIX,
  ENEMY_SHEET,
  ENEMY_SKIP_RE,
  ENEMY_SPREADSHEET_ID,
  PING_PREFIX,
  PING_SHEET,
  PING_CELL,
  HOOK_PREFIX,
  HOOK_SHEET,
  HOOK_CELL,
  META_SHEET_RE,
  SPREADSHEET_ID,
  APPS_SCRIPT_WEBHOOK,
  STAT_CELLS,
  isLiveWebhook,
  type Character,
  type Enemy,
  type RosterEntry,
  type StatField,
} from "./types.ts";
import {
  applyRest,
  applyStat,
  clampMorale,
  normalizeMoraleAxes,
  normalizeGmChecks,
  clampResource,
  sheetRestBaseline,
  ensureCharacter,
  parseCharacter,
  mergeAttributeRows,
  threeWayMerge,
  toRosterEntry,
  type Grid,
} from "./parse.ts";
import { loadPlaySnapshots, savePlaySnapshot, clearPlaySnapshots, clearAllPlaySnapshots, withLivePlay } from "./play-db.ts";
import { listGraveIds } from "./grave.ts";
import { ADMIN_PIN } from "../admin-gate.ts";
import { logAdmin } from "./admin-desks.ts";
import { readGameRules } from "./rules.ts";
import { partsForCharacter, sealBatch1Vitals } from "./vitals.ts";
import { clampLiveHp, stampAttributeScores } from "./hp-rules.ts";
import { starterGear } from "./sheet-play.ts";
import { fetchGvizGrid, listCharacterSheetTabs, listSheetTabs } from "./gviz.ts";
import { APPS_SCRIPT_SOURCE } from "./apps-script.ts";
import { diffUpdates, isPortraitUpdate, livePlayUpdates, mergeUpdates, resourceUpdate, type SheetUpdate } from "./write.ts";
import { parseEquipCatalog, type EquipCatalog } from "./catalog.ts";
import {
  beatControl,
  claimControl,
  CONTROL_STALE_MS,
  controlKey,
  readControl,
  releaseControl,
  type ControlLock,
} from "./control-lock.ts";
import {
  deleteControlLock,
  loadControlLock,
  saveControlLock,
} from "./control-db.ts";
import {
  ensureHubLoaded,
  findHubCharacter,
  listHubCharacters,
  loadHubSnapshot,
  peekHub,
  pruneAliasCards,
  readHubCharacter,
  removeHubCharacter,
  markHubImported,
  persistImportedHub,
  flushHub,
  sweepOrphanCardFiles,
  wipeHubLibrary,
  setSheetOpen,
  writeHubCharacter,
  patchHubAttributes,
  keepNativeMaxes,
  rememberCitizen,
} from "./hub.ts";
import { makeCitizenId, validCitizenId } from "./citizen.ts";
import { ownsCharacter } from "./account.ts";
import { sessionMiddleware } from "./session.ts";
import { maybeDailyBackup } from "./backup.ts";
import { needsCoreRebuild } from "./core-rebuild.ts";
import { downtimeOf } from "./upgrade.ts";
import { withCutouts } from "./cutout.ts";
import { saveCutoutToDb, saveOriginalToDb } from "./portrait-db.ts";
import { cardZoomUrl } from "./close-url.server.ts";
import { characterCutoutPath, portraitFileKey } from "./portrait-url.ts";
import { readStressBase, spiritAttribute, stressMaxBonus, writeStressBase } from "./session-boost.ts";
import {
  formatAdventureCell,
  formatEnemyCell,
  parseAdventureIds,
  parseEnemyIds,
} from "../party.ts";
import { firstImageUrl, isUsefulEnemy, parseEnemySource } from "./enemy.ts";
import {
  characterPortraitSrc,
  enemyPortraitSrc,
  fetchSheetImageUrls,
  hydrateCharacterPortrait,
  primeCharacterPortrait,
  primeEnemyPortrait,
  rememberCharacterPortrait,
  rememberEnemyPortrait,
  saveCharacterPortraitFile,
  readSavedCharacterPortrait,
} from "./enemy-image.ts";

type OverlayRow = { cell: string; value: string; lastSeen: string };
type FullMem = { character: Character; base: Character };

const mem = globalThis as typeof globalThis & {
  __velenkaOverlay__?: Map<string, OverlayRow>;
  __velenkaFull__?: Map<string, FullMem>;
  __velenkaCatalog__?: { at: number; data: EquipCatalog };
  __velenkaAdventure__?: { ids: string[]; at: number };
  __velenkaEnemyVisible__?: { ids: string[]; at: number };
  __velenkaEnemyCatalog__?: {
    at: number;
    enemies: Enemy[];
    error?: string;
    ver?: number;
  };
  __velenkaWebhook__?: { url: string; at: number };
  __velenkaParsed__?: Map<string, { at: number; character: Character }>;
  __velenkaControl__?: Map<string, ControlLock>;
  __velenkaControlLoaded__?: boolean;
};

function overlayMap() {
  mem.__velenkaOverlay__ ??= new Map();
  return mem.__velenkaOverlay__;
}

function fullMap() {
  mem.__velenkaFull__ ??= new Map();
  return mem.__velenkaFull__;
}

function parsedMap() {
  mem.__velenkaParsed__ ??= new Map();
  return mem.__velenkaParsed__;
}

function controlMap() {
  mem.__velenkaControl__ ??= new Map();
  return mem.__velenkaControl__;
}

const CONTROL_FILE = "/workspace/.data/velenka-control.json";
let controlPersist: Promise<void> = Promise.resolve();

async function loadLock(tabId: string): Promise<ControlLock | undefined> {
  const key = controlKey(tabId);
  const db = await loadControlLock(key);
  if (db) {
    controlMap().set(key, db);
    return db;
  }
  return controlMap().get(key);
}

async function storeLock(lock: ControlLock) {
  const key = controlKey(lock.tabId);
  controlMap().set(key, lock);
  await saveControlLock({ ...lock, tabId: key });
  void persistControl();
}

async function dropLock(tabId: string) {
  const key = controlKey(tabId);
  controlMap().delete(key);
  await deleteControlLock(key);
  void persistControl();
}

async function hydrateControl() {
  if (mem.__velenkaControlLoaded__) return;
  mem.__velenkaControlLoaded__ = true;
  try {
    const raw = await (await import("node:fs/promises")).readFile(CONTROL_FILE, "utf8");
    const parsed = JSON.parse(raw) as Record<string, ControlLock>;
    const map = controlMap();
    const now = Date.now();
    for (const [key, lock] of Object.entries(parsed ?? {})) {
      if (!lock?.holder || !lock.tabId) continue;
      if (now - Number(lock.beat) > CONTROL_STALE_MS) continue;
      map.set(key, {
        tabId: String(lock.tabId),
        holder: String(lock.holder),
        beat: Number(lock.beat) || now,
      });
    }
  } catch {
    /* first run */
  }
}

function persistControl() {
  controlPersist = controlPersist.then(writeControlFile, writeControlFile);
  return controlPersist;
}

async function writeControlFile() {
  try {
    await (await import("node:fs/promises")).mkdir("/workspace/.data", { recursive: true });
    const obj = Object.fromEntries(controlMap());
    await (await import("node:fs/promises")).writeFile(CONTROL_FILE, JSON.stringify(obj), "utf8");
  } catch {
    /* preview / vercel */
  }
}

async function ensureOwnLock(tabId: string, holder?: string) {
  if (!holder) return false;
  await hydrateControl();
  const now = Date.now();
  const current = await loadLock(tabId);
  const view = readControl(current, holder, now);
  if (view.mine) {
    const next = beatControl(current, holder, now) ?? current;
    if (next) await storeLock(next);
    return true;
  }
  if (view.held) return false;
  const claimed = claimControl(current, tabId, holder, now);
  if (!claimed.ok) return false;
  await storeLock(claimed.lock);
  return true;
}

function tabKey(id: string) {
  return controlKey(id);
}

function playLocks() {
  const g = globalThis as typeof globalThis & {
    __velenkaPlayLock__?: Map<string, Promise<unknown>>;
  };
  g.__velenkaPlayLock__ ??= new Map();
  return g.__velenkaPlayLock__;
}

function enqueuePlay<T>(id: string, job: () => Promise<T>): Promise<T> {
  const key = controlKey(id);
  const locks = playLocks();
  const prev = locks.get(key) ?? Promise.resolve();
  const run = prev.then(job, job);
  locks.set(key, run.then(() => undefined, () => undefined));
  return run;
}

function playSeqMap() {
  const g = globalThis as typeof globalThis & {
    __velenkaPlaySeq__?: Map<string, number>;
  };
  g.__velenkaPlaySeq__ ??= new Map();
  return g.__velenkaPlaySeq__;
}

function acceptPlaySeq(tabId: string, seq?: number) {
  if (seq == null || !Number.isFinite(seq)) return true;
  const key = controlKey(tabId);
  const prev = playSeqMap().get(key) ?? 0;
  if (seq < prev) return false;
  playSeqMap().set(key, seq);
  return true;
}

function playSeqIsLatest(tabId: string, seq?: number) {
  if (seq == null || !Number.isFinite(seq)) return true;
  return (playSeqMap().get(controlKey(tabId)) ?? 0) === seq;
}

function playIsStale(seenPulledAt?: number) {
  const pulledAt = peekHub().pulledAt || 0;
  if (!pulledAt || seenPulledAt == null) return false;
  return seenPulledAt < pulledAt;
}

const PARSED_TTL_MS = 30_000;

function rememberParsed(character: Character) {
  parsedMap().set(tabKey(character.tabId), {
    at: Date.now(),
    character,
  });
}

function memKey(tabId: string, cell: string) {
  return `${tabId}::${cell}`;
}

function liveStat(character: Character, field: StatField): string {
  return String((character[field] ?? { current: 0 }).current);
}

function clearStatOverlays(tabId: string) {
  for (const field of Object.keys(STAT_CELLS) as StatField[]) {
    overlayMap().delete(memKey(tabId, STAT_CELLS[field].current));
  }
}

function mergeOverlays(character: Character, tabId: string): Character {
  let next = character;
  const full = fullMap().get(tabId);
  if (full) next = threeWayMerge(next, full.character, full.base);
  for (const field of Object.keys(STAT_CELLS) as StatField[]) {
    const row = overlayMap().get(memKey(tabId, STAT_CELLS[field].current));
    if (!row) continue;
    if (full && liveStat(full.character, field) !== row.value) continue;
    if (liveStat(next, field) !== row.lastSeen) continue;
    const n = Number.parseFloat(row.value);
    if (!Number.isFinite(n)) continue;
    next = applyStat(next, field, n);
  }
  return next;
}

async function postAppsScript(url: string, payload: unknown): Promise<string> {
  const body = JSON.stringify(payload);
  const headers = {
    "content-type": "text/plain;charset=utf-8",
    accept: "application/json,text/plain,*/*",
    "user-agent": "Mozilla/5.0 (compatible; VelenkaSheet/1.0)",
  };
  const first = await fetch(url, {
    method: "POST",
    headers,
    body,
    redirect: "manual",
  });
  if (first.status >= 300 && first.status < 400) {
    const loc = first.headers.get("location");
    if (loc) {
      const next = new URL(loc, url).href;
      const getText = await (
        await fetch(next, {
          method: "GET",
          headers: { accept: "application/json,text/plain,*/*" },
          redirect: "follow",
        })
      ).text();
      if (scriptWrote(getText)) return getText;
      return (
        await fetch(next, {
          method: "POST",
          headers,
          body,
          redirect: "follow",
        })
      ).text();
    }
  }
  return first.text();
}

async function callAppsScript(url: string, payload: unknown): Promise<string> {
  try {
    const posted = await postAppsScript(url, payload);
    if (posted && (scriptWrote(posted) || posted.includes('"ok"'))) return posted;
  } catch {
    /* try the query-string path */
  }
  const target = new URL(url);
  target.searchParams.set("payload", JSON.stringify(payload));
  const res = await fetch(target.href, {
    method: "GET",
    headers: {
      accept: "application/json,text/plain,*/*",
      "user-agent": "Mozilla/5.0 (compatible; VelenkaSheet/1.0)",
    },
    redirect: "follow",
  });
  return res.text();
}

function scriptWrote(text: string): boolean {
  try {
    const json = JSON.parse(text) as {
      write?: boolean;
      applied?: number;
      ok?: boolean;
      service?: string;
    };
    if (json.write === true) return true;
    if (typeof json.applied === "number" && json.applied > 0) return true;
    if (json.ok === true && json.service !== "velenka-sync") return true;
    return false;
  } catch {
    return false;
  }
}

function extractWebhook(raw: string): string {
  const m = String(raw ?? "").match(
    /https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec/,
  );
  return m?.[0] ?? "";
}

function resolveWebhook(raw: string): string {
  const extracted = extractWebhook(raw);
  if (extracted && isLiveWebhook(extracted)) return extracted;
  const v = (raw ?? "").trim().replace(/\/$/, "");
  if (isLiveWebhook(v)) return v;
  return "";
}

function looksLikeLogin(status: number, text: string): boolean {
  if (status === 401 || status === 403) return true;
  return (
    text.includes("ServiceLogin") ||
    text.includes("accounts.google.com") ||
    text.includes("signin/identifier") ||
    text.includes("Sign in to continue")
  );
}

function scriptUnreachable(status: number, text: string): boolean {
  if (status === 404 || status === 401 || status === 403) return true;
  return (
    text.includes("unable to open the file") ||
    text.includes("Page Not Found") ||
    text.includes("Sorry, unable to open")
  );
}

async function probeWebhook(url: string): Promise<{ ok: boolean; error?: string }> {
  const resolved = resolveWebhook(url);
  if (!resolved) return { ok: false, error: "MISSING" };
  try {
    const res = await fetch(resolved, {
      method: "GET",
      headers: {
        accept: "application/json,text/plain,*/*",
        "user-agent": "Mozilla/5.0 (compatible; VelenkaSheet/1.0)",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    const text = await res.text();
    if (looksLikeLogin(res.status, text)) {
      return { ok: false, error: "LOGIN" };
    }
    if (scriptUnreachable(res.status, text)) {
      return { ok: false, error: "UNREACHABLE" };
    }
    try {
      const json = JSON.parse(text) as { ok?: boolean };
      if (json.ok === true) return { ok: true };
    } catch {
      /* not json */
    }
    return { ok: false, error: "BAD_RESPONSE" };
  } catch {
    return { ok: false, error: "NETWORK" };
  }
}

async function pushToSheet(
  tabId: string,
  webhook: string,
  updates: SheetUpdate[],
  spreadsheetId: string = SPREADSHEET_ID,
): Promise<{ ok: boolean; error?: string }> {
  const url = resolveWebhook(webhook);
  if (!url) return { ok: false, error: "MISSING" };
  if (updates.length === 0) return { ok: true };
  try {
    const text = await callAppsScript(url, {
      action: "write",
      spreadsheetId,
      sheet: tabId,
      updates,
    });
    if (looksLikeLogin(0, text)) return { ok: false, error: "LOGIN" };
    if (scriptWrote(text)) return { ok: true };
    if (scriptUnreachable(0, text)) return { ok: false, error: "UNREACHABLE" };
    return { ok: false, error: "WRITE_FAILED" };
  } catch {
    return { ok: false, error: "NETWORK" };
  }
}

function wroteOrClient(clientWrote: boolean | undefined, pushed: { ok: boolean }): boolean {
  return clientWrote === true || pushed.ok;
}

async function gidForTab(name: string): Promise<string> {
  try {
    const tabs = await listSheetTabs(SPREADSHEET_ID);
    const want = name.trim().toLowerCase();
    const hit = tabs.find(
      (t) => t.name === name || t.name.toLowerCase() === want,
    );
    return hit?.gid ?? "";
  } catch {
    return "";
  }
}

function portraitVersion(url: string): string {
  return url.replace(/=s\d+$/i, "").slice(-16);
}

async function attachCharacterPortrait(
  character: Character,
  grid: Grid,
  gid?: string,
): Promise<Character> {
  const sheetGid = gid || (await gidForTab(character.tabId));
  let url: string | null = null;
  if (sheetGid) {
    try {
      const urls = await fetchSheetImageUrls(SPREADSHEET_ID, sheetGid);
      url = urls[0] ?? null;
    } catch {
      /* ignore */
    }
  }
  if (!url) url = firstImageUrl(grid);
  if (!url) return character;
  rememberCharacterPortrait(character.tabId, url);
  void primeCharacterPortrait(character.tabId, url);
  return {
    ...character,
    portrait: characterPortraitSrc(character.tabId, portraitVersion(url)),
  };
}

async function importPortraitsForTabs(
  tabs: Array<{ name: string; gid?: string }>,
  opts?: { force?: boolean },
) {
  let saved = 0;
  const missing: string[] = [];
  const chunk = 4;
  for (let i = 0; i < tabs.length; i += chunk) {
    const slice = tabs.slice(i, i + chunk);
    await Promise.allSettled(
      slice.map(async ({ name, gid }) => {
        const pulled = await hydrateCharacterPortrait(name, gid, {
          force: opts?.force,
        });
        if (!pulled) {
          missing.push(name);
          return;
        }
        await applyPulledPortrait(name, pulled);
        saved += 1;
      }),
    );
  }
  if (missing.length > 0) {
    saved += await importPortraitsViaScript(missing);
  }
  return saved;
}

async function applyPulledPortrait(
  name: string,
  pulled: { bytes: Uint8Array; type: string; src?: string },
) {
  const src =
    pulled.src ||
    (await saveCharacterPortraitFile(name, pulled.bytes, pulled.type));
  const live = readHubCharacter(name)?.character ?? findHubCharacter(name);
  if (!live) return;
  writeHubCharacter({ ...live, portrait: src }, "sheet", Date.now(), {
    replacePortrait: true,
  });
}

async function importPortraitsViaScript(sheets: string[]) {
  const webhook = await resolveWorkingWebhook();
  if (!webhook || sheets.length === 0) return 0;
  let saved = 0;
  const chunk = 4;
  for (let i = 0; i < sheets.length; i += chunk) {
    const names = sheets.slice(i, i + chunk);
    try {
      const text = await postAppsScript(webhook, {
        action: "portraits",
        spreadsheetId: SPREADSHEET_ID,
        sheets: names,
      });
      const json = JSON.parse(text) as {
        portraits?: Array<{ sheet?: string; mime?: string; data?: string }>;
      };
      for (const row of json.portraits ?? []) {
        if (!row?.data || !row.sheet) continue;
        const bytes = new Uint8Array(Buffer.from(row.data, "base64"));
        if (bytes.byteLength < 32) continue;
        const src = await saveCharacterPortraitFile(
          row.sheet,
          bytes,
          row.mime || "image/jpeg",
        );
        await applyPulledPortrait(row.sheet, {
          bytes,
          type: row.mime || "image/jpeg",
          src,
        });
        saved += 1;
      }
    } catch {
      /* next chunk */
    }
  }
  return saved;
}

async function loadParsed(
  id: string,
  gid?: string,
  fresh = false,
  opts?: { portraits?: boolean },
): Promise<Character> {
  const key = tabKey(id);
  if (!fresh) {
    const hit = parsedMap().get(key);
    if (hit && Date.now() - hit.at < PARSED_TTL_MS) return hit.character;
  }
  const raw = id.trim();
  const candidates = [...new Set([raw, raw.toLowerCase()])];
  let lastErr: Error | null = null;
  for (const name of candidates) {
    try {
      const grid = await fetchGvizGrid(name, SPREADSHEET_ID, { bust: fresh });
      const character = parseCharacter(name, grid);
      if (opts?.portraits === false) {
        rememberParsed(character);
        return character;
      }
      const withPortrait = await attachCharacterPortrait(character, grid, gid);
      rememberParsed(withPortrait);
      return withPortrait;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastErr ?? new Error(`找不到角色分頁「${id}」`);
}

async function ensureSheetNatives(character: Character): Promise<Character> {
  if (character.coreRebuild === 1) return character;
  if (
    Number.isFinite(character.nativeStressMax) &&
    Number.isFinite(character.nativeEnergyMax)
  ) {
    return character;
  }
  try {
    const sheet = ensureCharacter(
      await loadParsed(character.tabId, undefined, true, { portraits: false }),
    );
    const nativeStressMax = Math.max(
      0,
      Math.round(Number(sheet.nativeStressMax ?? sheet.stress.max) || 0),
    );
    const nativeEnergyMax = Math.max(
      0,
      Math.round(Number(sheet.nativeEnergyMax ?? sheet.energy.max) || 0),
    );
    if (nativeStressMax <= 0 && nativeEnergyMax <= 0) return character;
    keepNativeMaxes(character.tabId, nativeStressMax, nativeEnergyMax);
    return { ...character, nativeStressMax, nativeEnergyMax };
  } catch {
    return character;
  }
}

async function fillMissingAttributes(character: Character): Promise<Character> {
  if (character.coreRebuild === 1) return character;
  const named = (character.attributes ?? []).filter((row) => row.skillName.trim()).length;
  if (named >= 6) return character;
  try {
    const grid = await Promise.race([
      fetchGvizGrid(character.tabId, SPREADSHEET_ID, { bust: true }),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("timeout")), 8000);
      }),
    ]);
    const fresh = parseCharacter(character.tabId, grid);
    const freshNamed = (fresh.attributes ?? []).filter((row) => row.skillName.trim()).length;
    if (freshNamed <= named) return character;
    const attributes = mergeAttributeRows(character.attributes ?? [], fresh.attributes ?? []);
    patchHubAttributes(character.tabId, attributes);
    return { ...character, attributes };
  } catch {
    return character;
  }
}

async function resolveCharacter(id: string, _gid?: string, readOnlyBeforeRebuild = false): Promise<Character> {
  await ensureHubLoaded();
  const raw = id.trim();
  const found = readHubCharacter(raw)?.character ?? findHubCharacter(raw);
  if (!found) {
    throw new Error(`角色庫沒有「${raw}」。請到中繼站灌入資料。`);
  }
  if (readOnlyBeforeRebuild && needsCoreRebuild(found)) return withCutouts(found);
  const base = await fillMissingAttributes(await ensureSheetNatives(ensureCharacter(found)));
  const stamped = validCitizenId(base.citizenId)
    ? base.citizenId!
    : makeCitizenId(base.origin || "", base.tabId || "x");
  if (!validCitizenId(found.citizenId)) rememberCitizen(base.tabId, stamped);
  const liveBase = { ...base, citizenId: stamped };
  const snaps = await loadPlaySnapshots([base.tabId, raw]);
  const snap =
    snaps.get(base.tabId.trim().toLowerCase()) ??
    snaps.get(raw.trim().toLowerCase());
  const row = readHubCharacter(raw) ?? readHubCharacter(base.tabId);
  const pulledAt = peekHub().pulledAt || row?.sheetAt || 0;
  const playAt = Math.max(
    Number(snap?.updatedAt) || 0,
    Number(row?.updatedAt) || 0,
  );
  return withCutouts({
    ...withLivePlay(liveBase, snap, pulledAt),
    sheetPulledAt: pulledAt,
    playUpdatedAt: playAt,
  });
}

export const sheetExistsFn = createServerFn({ method: "POST" })
  .validator(z.object({ name: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    const tabs = await listSheetTabs(SPREADSHEET_ID, { bust: true });
    const want = data.name.trim().toLowerCase();
    return {
      ok: tabs.some((tab) => tab.name.trim().toLowerCase() === want),
    };
  });

export const readTemplateIdentityFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ occupation: string; affiliation: string }> => {
    const grid = await fetchGvizGrid("template-01", SPREADSHEET_ID, { bust: true });
    const character = parseCharacter("template-01", grid);
    return {
      occupation: character.occupation || "",
      affiliation: character.affiliation || "",
    };
  },
);

export const loadRoster = createServerFn({ method: "GET" }).handler(
  async (): Promise<RosterEntry[]> => {
    await loadHubSnapshot();
    const buried = new Set((await listGraveIds()).map((id) => id.trim().toLowerCase()));
    return listHubCharacters()
      .filter((character) => !buried.has(character.tabId.trim().toLowerCase()))
      .map((character) => {
      const entry = toRosterEntry({ ...character, tabId: character.tabId });
      entry.portrait = cardZoomUrl(character.tabId);
      return entry;
    });
  },
);

export type PartyLiveMate = {
  id: string;
  tabId: string;
  name: string;
  portrait: string | null;
  hp: Character["hp"];
  energy: Character["energy"];
  stress: Character["stress"];
  origin: string;
  occupation: string;
  traits: string[];
  elementName: string;
  elementIcon: string;
  updatedAt: number;
};

export const loadPartyLiveFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<PartyLiveMate[]> => {
    await ensureHubLoaded();
    const ids = await currentAdventureIds();
    const rows = ids.map((id) => ({ id, character: findHubCharacter(id) }));
    const snaps = await loadPlaySnapshots([
      ...ids,
      ...rows
        .map((row) => row.character?.tabId)
        .filter((id): id is string => Boolean(id)),
    ]);
    return Promise.all(rows.map(async ({ id, character }) => {
      if (!character) {
        return {
          id,
          tabId: id,
          name: id,
          portrait: null,
          hp: { current: 0, max: 0, label: "生命" },
          energy: { current: 0, max: 0, label: "能量" },
          stress: { current: 0, max: 0, label: "壓力" },
          origin: "",
          occupation: "",
          traits: [],
          elementName: "",
          elementIcon: "",
          updatedAt: 0,
        };
      }
      const live = ensureCharacter(character);
      const snap =
        snaps.get(live.tabId.trim().toLowerCase()) ??
        snaps.get(id.trim().toLowerCase());
      const played = withLivePlay(live, snap, peekHub().pulledAt);
      const faced = await withCutouts(played);
      return {
        id,
        tabId: played.tabId,
        name: played.name,
        portrait: faced.wornZoom || faced.zoomPortrait || faced.portrait,
        hp: clampResource(played.hp),
        energy: clampResource(played.energy),
        stress: clampResource(played.stress),
        origin: played.origin || "",
        occupation: played.occupation || "",
        traits: (played.traits ?? []).filter(Boolean).slice(0, 4),
        elementName: played.elementName || "",
        elementIcon: played.elementIcon || "",
        updatedAt:
          snap?.updatedAt ??
          readHubCharacter(played.tabId)?.updatedAt ??
          Date.now(),
      };
    }));
  },
);

export const loadCharacterFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data }): Promise<Character> => {
    const apply = async (live: Character) => {
      const fixed = clampLiveHp(live);
      const changed =
        fixed.vitalsFormula !== live.vitalsFormula ||
        fixed.hp.current !== live.hp.current ||
        fixed.hp.max !== live.hp.max ||
        JSON.stringify(fixed.parts ?? null) !== JSON.stringify(live.parts ?? null);
      if (changed) {
        const at = Date.now();
        writeHubCharacter(fixed, "play", at, { replaceCard: true });
        await savePlaySnapshot(fixed, at);
      }
      return fixed;
    };
    try {
      const live = ensureCharacter(await resolveCharacter(data.id.trim(), undefined, true));
      return apply(live);
    } catch (error) {
      await ensureHubLoaded();
      const found = findHubCharacter(data.id.trim());
      if (found) return apply(ensureCharacter(found));
      throw error;
    }
  });

export const setStoryUnlockFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80), unlocked: z.boolean() }))
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    const parsed = await resolveCharacter(data.id.trim());
    const downtime = downtimeOf(parsed);
    const next: Character = {
      ...parsed,
      downtime: { ...downtime, storyUnlocked: data.unlocked },
    };
    fullMap().set(parsed.tabId, { character: next, base: parsed });
    rememberParsed(next);
    const at = Date.now();
    writeHubCharacter(next, "play", at, { replaceCard: true });
    await savePlaySnapshot(next, at);
    return { unlocked: data.unlocked };
  });

const GmResource = z.object({
  current: z.number().int().min(0).max(999),
  max: z.number().int().min(0).max(999),
});

/** GM 直接改玩家角色（角色庫編輯）：同玩家卡同一條儲存路徑，唔郁其他欄位。 */
export const gmEditCharacterFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      clerkPin: z.string().max(12),
      id: z.string().min(1).max(80),
      name: z.string().trim().min(1).max(40),
      occupation: z.string().max(60),
      affiliation: z.string().max(60),
      origin: z.string().max(40),
      tags: z.array(z.string().trim().min(1).max(24)).max(12),
      hp: GmResource,
      energy: GmResource,
      stress: GmResource,
      attributes: z
        .array(
          z.object({
            name: z.string().max(24),
            value: z.number().int().min(-99).max(99),
            skillName: z.string().max(24),
            skillValue: z.number().int().min(-99).max(99),
          }),
        )
        .max(12),
    }),
  )
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以改玩家角色");
    await ensureHubLoaded();
    const parsed = await resolveCharacter(data.id.trim());
    const before = `${parsed.name}｜${parsed.occupation}｜命${parsed.hp.current}/${parsed.hp.max} 能${parsed.energy.current}/${parsed.energy.max} 壓${parsed.stress.current}/${parsed.stress.max}`;
    const next: Character = {
      ...parsed,
      name: data.name,
      occupation: data.occupation,
      affiliation: data.affiliation,
      origin: data.origin,
      tags: data.tags,
      hp: clampResource({ ...parsed.hp, ...data.hp }),
      energy: clampResource({ ...parsed.energy, ...data.energy }),
      stress: clampResource({ ...parsed.stress, ...data.stress }),
      attributes: parsed.attributes.map((block, index) => {
        const edit = data.attributes[index];
        return edit
          ? { ...block, name: edit.name, value: edit.value, skillName: edit.skillName, skillValue: edit.skillValue }
          : block;
      }),
    };
    fullMap().set(parsed.tabId, { character: next, base: parsed });
    clearStatOverlays(parsed.tabId);
    rememberParsed(next);
    const at = Date.now();
    writeHubCharacter(next, "play", at, { replaceCard: true });
    await savePlaySnapshot(next, at);
    const after = `${next.name}｜${next.occupation}｜命${next.hp.current}/${next.hp.max} 能${next.energy.current}/${next.energy.max} 壓${next.stress.current}/${next.stress.max}`;
    await logAdmin("GM 改角色", `${parsed.tabId}：${before} → ${after}`);
    return { character: { ...next, playUpdatedAt: at } };
  });

const GM_STAT_LABEL = { hp: "生命", stress: "壓力", energy: "能量", leadership: "Tactic（領導）", morale: "Morale", moraleLawful: "Morale 守法", moraleFree: "Morale 自由", moraleGood: "Morale 善良", moraleEvil: "Morale 邪惡" } as const;
/** Morale 四軸欄位 → moraleAxes key。 */
const MORALE_AXIS_KEY = { moraleLawful: "lawful", moraleFree: "free", moraleGood: "good", moraleEvil: "evil" } as const;

/** GM 喺隊伍頁直接調單一數值：同玩家卡同一條儲存路徑，clamp 0..max，寫操作紀錄。 */
export const gmAdjustStatFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      clerkPin: z.string().max(12),
      id: z.string().min(1).max(80),
      field: z.enum(["hp", "stress", "energy", "leadership", "morale", "moraleLawful", "moraleFree", "moraleGood", "moraleEvil"]),
      value: z.number().int().min(0).max(999),
    }),
  )
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以調數值");
    return enqueuePlay(data.id, async () => {
      await ensureHubLoaded();
      const live = await resolveCharacter(data.id.trim());
      if (data.field in MORALE_AXIS_KEY) {
        // Morale 四軸同單值 Morale 一樣唔喺 Sheet：寫 hub + play snapshot，保留其他三軸同單值。
        const axis = MORALE_AXIS_KEY[data.field as keyof typeof MORALE_AXIS_KEY];
        const beforeAxes = normalizeMoraleAxes(live.moraleAxes);
        const value = clampMorale(data.value);
        if (value === beforeAxes[axis]) {
          return { tabId: live.tabId, field: data.field, value, resource: { current: value, max: 99, label: GM_STAT_LABEL[data.field] } };
        }
        const moraleAxes = { ...beforeAxes, [axis]: value };
        const nextAxes: Character = { ...live, moraleAxes };
        const atAxes = Date.now();
        writeHubCharacter(nextAxes, "play", atAxes);
        await savePlaySnapshot(nextAxes, atAxes);
        const fullAxes = fullMap().get(live.tabId);
        if (fullAxes) fullMap().set(live.tabId, { character: { ...fullAxes.character, moraleAxes }, base: fullAxes.base });
        rememberParsed({ ...live, moraleAxes });
        await logAdmin("GM 調數值", `${live.name}（${live.tabId}）${GM_STAT_LABEL[data.field]} ${beforeAxes[axis]} → ${value}`);
        return { tabId: live.tabId, field: data.field, value, resource: { current: value, max: 99, label: GM_STAT_LABEL[data.field] } };
      }
      if (data.field === "morale") {
        // Morale 唔喺 Sheet 入面：冇 STAT_CELLS overlay，淨係寫 hub + play snapshot。
        const beforeMorale = clampMorale(live.morale);
        const morale = clampMorale(data.value);
        if (morale === beforeMorale) {
          return { tabId: live.tabId, field: data.field, value: morale, resource: { current: morale, max: 99, label: "Morale" } };
        }
        const nextMorale: Character = { ...live, morale };
        const atMorale = Date.now();
        writeHubCharacter(nextMorale, "play", atMorale);
        await savePlaySnapshot(nextMorale, atMorale);
        const fullMorale = fullMap().get(live.tabId);
        if (fullMorale) fullMap().set(live.tabId, { character: { ...fullMorale.character, morale }, base: fullMorale.base });
        rememberParsed({ ...live, morale });
        await logAdmin("GM 調數值", `${live.name}（${live.tabId}）${GM_STAT_LABEL.morale} ${beforeMorale} → ${morale}`);
        return { tabId: live.tabId, field: data.field, value: morale, resource: { current: morale, max: 99, label: "Morale" } };
      }
      // Morale／四軸上面已 return，剩低一定係 Sheet 數值欄。
      const statField = data.field as "hp" | "stress" | "energy" | "leadership";
      const before = live[statField];
      const next = applyStat(live, statField, data.value);
      const resource = next[statField];
      if (resource.current === before.current) {
        return { tabId: live.tabId, field: data.field, value: resource.current, resource };
      }
      const cell = STAT_CELLS[statField].current;
      overlayMap().set(memKey(live.tabId, cell), {
        cell,
        value: String(resource.current),
        lastSeen: liveStat(live, statField),
      });
      const at = Date.now();
      writeHubCharacter(next, "play", at);
      await savePlaySnapshot(next, at);
      const full = fullMap().get(live.tabId);
      if (full) fullMap().set(live.tabId, { character: applyStat(full.character, statField, resource.current), base: full.base });
      rememberParsed({ ...live, [statField]: resource });
      await logAdmin("GM 調數值", `${live.name}（${live.tabId}）${GM_STAT_LABEL[statField]} ${before.current}/${before.max} → ${resource.current}/${resource.max}`);
      return { tabId: live.tabId, field: data.field, value: resource.current, resource };
    });
  });


/** GM 喺隊伍頁手動標記 5 格 checkbox：逐角色存，同 Morale 一樣寫 hub + play snapshot。 */
export const gmSetChecksFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      clerkPin: z.string().max(12),
      id: z.string().min(1).max(80),
      checks: z.array(z.boolean()).length(5),
    }),
  )
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以標記");
    return enqueuePlay(data.id, async () => {
      await ensureHubLoaded();
      const live = await resolveCharacter(data.id.trim());
      const before = normalizeGmChecks(live.gmChecks);
      const gmChecks = normalizeGmChecks(data.checks);
      if (before.every((v, i) => v === gmChecks[i])) {
        return { tabId: live.tabId, gmChecks };
      }
      const next: Character = { ...live, gmChecks };
      const at = Date.now();
      writeHubCharacter(next, "play", at, { gmChecks: true });
      await savePlaySnapshot(next, at);
      const full = fullMap().get(live.tabId);
      if (full) fullMap().set(live.tabId, { character: { ...full.character, gmChecks }, base: full.base });
      rememberParsed({ ...live, gmChecks });
      const mark = (rows: boolean[]) => rows.map((v) => (v ? "☑" : "☐")).join("");
      await logAdmin("GM 標記", `${live.name}（${live.tabId}）${mark(before)} → ${mark(gmChecks)}`);
      return { tabId: live.tabId, gmChecks };
    });
  });

export const getControlFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      holder: z.string().min(1).max(80),
    }),
  )
  .handler(async ({ data }) => {
    await hydrateControl();
    const lock = await loadLock(data.id);
    return readControl(lock, data.holder, Date.now());
  });

export const claimControlFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      holder: z.string().min(1).max(80),
    }),
  )
  .handler(async ({ data }) => {
    await hydrateControl();
    const current = await loadLock(data.id);
    const result = claimControl(current, data.id, data.holder, Date.now());
    if (result.ok) await storeLock(result.lock);
    return result.view;
  });

export const beatControlFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      holder: z.string().min(1).max(80),
    }),
  )
  .handler(async ({ data }) => {
    await hydrateControl();
    const now = Date.now();
    const current = await loadLock(data.id);
    const next = beatControl(current, data.holder, now);
    if (next && next !== current) {
      await storeLock(next);
      return readControl(next, data.holder, now);
    }
    const view = readControl(next ?? current, data.holder, now);
    if (view.mine) {
      if (next) await storeLock(next);
      return view;
    }
    if (view.held) return view;
    const claimed = claimControl(current, data.id, data.holder, now);
    if (claimed.ok) await storeLock(claimed.lock);
    return claimed.view;
  });

export const releaseControlFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      holder: z.string().min(1).max(80),
    }),
  )
  .handler(async ({ data }) => {
    await hydrateControl();
    const current = await loadLock(data.id);
    const next = releaseControl(current, data.holder, Date.now());
    if (next) await storeLock(next);
    else await dropLock(data.id);
    return { ok: true as const };
  });

export const getHubFn = createServerFn({ method: "GET" }).handler(async () => {
  const view = await loadHubSnapshot();
  try {
    await maybeDailyBackup(listHubCharacters());
  } catch {
    /* a missed copy must not block the GM room */
  }
  return view;
});

export const setHubSheetFn = createServerFn({ method: "POST" })
  .validator(z.object({ open: z.boolean() }))
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    return setSheetOpen(data.open);
  });

export const wipeHubLibraryFn = createServerFn({ method: "POST" }).handler(
  async () => {
    overlayMap().clear();
    fullMap().clear();
    parsedMap().clear();
    playSeqMap().clear();
    await clearAllPlaySnapshots();
    await wipeHubLibrary();
    return loadHubSnapshot();
  },
);

export const deleteHubCharacterFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(80), clerkPin: z.string().max(12) }))
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以刪角色");
    await ensureHubLoaded();
    await removeHubCharacter(data.id, true);
    return loadHubSnapshot();
  });

async function listSheetsFromScript(): Promise<{
  tabs: Array<{ name: string; gid: string; hidden: boolean }>;
  stale: boolean;
}> {
  const webhook = await resolveWorkingWebhook();
  if (!webhook) return { tabs: [], stale: true };
  try {
    const text = await postAppsScript(webhook, {
      action: "tabs",
      spreadsheetId: SPREADSHEET_ID,
    });
    const json = JSON.parse(text) as {
      sheets?: Array<{ name?: string; gid?: string | number; hidden?: boolean }>;
    };
    if (!Array.isArray(json.sheets)) return { tabs: [], stale: true };
    return {
      stale: false,
      tabs: json.sheets
        .map((row) => ({
          name: String(row.name ?? "").trim(),
          gid: String(row.gid ?? ""),
          hidden: row.hidden === true,
        }))
        .filter((row) => row.name),
    };
  } catch {
    return { tabs: [], stale: true };
  }
}

async function listImportTabs() {
  const visible = await listCharacterSheetTabs();
  const script = await listSheetsFromScript();
  const merged = visible.map((tab) => ({ ...tab }));
  const seen = new Set(merged.map((tab) => tab.name.trim().toLowerCase()));
  let hidden = 0;
  for (const tab of script.tabs) {
    if (tab.name.length >= 80 || META_SHEET_RE.test(tab.name)) continue;
    const key = tab.name.trim().toLowerCase();
    const hit = merged.find((row) => row.name.trim().toLowerCase() === key);
    if (hit) {
      if (!hit.gid && tab.gid) hit.gid = tab.gid;
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ name: tab.name, gid: tab.gid });
    if (tab.hidden) hidden += 1;
  }
  return { tabs: merged, hidden, scriptStale: script.stale };
}

export const importHubSheetFn = createServerFn({ method: "POST" })
  .validator(z.object({
    name: z.string().min(1).max(80),
    hpRules: z.literal("batch1").optional(),
    attributeScores: z.object({
      體術: z.number().int().min(0).max(12).optional(),
      靈巧: z.number().int().min(0).max(12).optional(),
      感知: z.number().int().min(0).max(12).optional(),
      社交: z.number().int().min(0).max(12).optional(),
      知識: z.number().int().min(0).max(12).optional(),
      精神: z.number().int().min(0).max(12).optional(),
    }).optional(),
  }))
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    const want = data.name.trim().toLowerCase();
    const listed = await listImportTabs();
    const tab = listed.tabs.find((row) => row.name.trim().toLowerCase() === want);
    if (!tab) throw new Error("試算表裡還沒有這個分頁");
    const at = Date.now();
    const parsed = ensureCharacter(await loadParsed(tab.name, tab.gid, true, { portraits: false }));
    const prev = readHubCharacter(tab.name)?.character;
    const next = {
      ...parsed,
      portrait: prev?.portrait ?? parsed.portrait ?? null,
      knowledge: parsed.knowledge,
      initiative: parsed.initiative,
      leadership: parsed.leadership,
      nativeStressMax: parsed.stress.max,
      nativeEnergyMax: parsed.energy.max,
    };
    const written = writeHubCharacter(next, "sheet", at);
    if (!prev && data.hpRules === "batch1") {
      const scored = stampAttributeScores(written, data.attributeScores);
      const sealed = sealBatch1Vitals(scored);
      writeHubCharacter({ ...sealed, gear: sealed.gear ?? starterGear(), coreRebuild: 1, coreRebuildAt: at + 1 }, "play", at + 1, { replaceCard: true });
    }
    await flushHub();
    await persistImportedHub();
    return { id: next.tabId, name: next.name || next.tabId };
  });

export const refreshHubFromSheetFn = createServerFn({ method: "POST" }).handler(
  async () => {
    await ensureHubLoaded();
    const listed = await listImportTabs();
    const tabs = listed.tabs;
    const imported: string[] = [];
    const parsedByTab = new Map<string, Character>();
    const at = Date.now();
    await Promise.allSettled(
      tabs.map(async ({ name, gid }) => {
        const parsed = ensureCharacter(
          await loadParsed(name, gid, true, { portraits: false }),
        );
        const prev = readHubCharacter(name)?.character;
        const next = {
          ...parsed,
          portrait: prev?.portrait ?? null,
          knowledge: parsed.knowledge,
          initiative: parsed.initiative,
          leadership: parsed.leadership,
          nativeStressMax: parsed.stress.max,
          nativeEnergyMax: parsed.energy.max,
        };
        writeHubCharacter(next, "sheet", at);
        parsedByTab.set(name, next);
        clearStatOverlays(name);
        fullMap().delete(name);
        parsedMap().delete(tabKey(name));
        playSeqMap().delete(controlKey(name));
        imported.push(name);
      }),
    );
    await pruneAliasCards(imported);
    if (imported.length > 0) markHubImported();
    await sweepOrphanCardFiles();
    await clearPlaySnapshots([
      ...imported,
      ...listHubCharacters().map((row) => row.tabId),
    ]);
    for (const [name, parsed] of parsedByTab) {
      const live = readHubCharacter(name)?.character;
      const sealed = ensureCharacter(live ?? parsed);
      const drift =
        sealed.knowledge.max !== parsed.knowledge.max ||
        sealed.knowledge.current !== parsed.knowledge.current ||
        sealed.initiative !== parsed.initiative ||
        sealed.leadership.max !== parsed.leadership.max ||
        sealed.leadership.current !== parsed.leadership.current ||
        sealed.name !== parsed.name;
      if (drift || !live) {
        writeHubCharacter(
          {
            ...parsed,
            portrait: live?.portrait ?? parsed.portrait ?? null,
          },
          "sheet",
          at,
        );
      }
      const card = readHubCharacter(name)?.character ?? parsed;
      await savePlaySnapshot(card, at);
    }
    await sweepOrphanCardFiles();
    await flushHub();
    await persistImportedHub();
    await importPortraitsForTabs(tabs);
    await persistImportedHub();
    const view = await loadHubSnapshot();
    return { ...view, imported, hidden: listed.hidden, scriptStale: listed.scriptStale };
  },
);

export const refreshHubPortraitsFn = createServerFn({ method: "POST" }).handler(
  async () => {
    await ensureHubLoaded();
    const listed = await listImportTabs();
    const tabs = listed.tabs;
    const hubNames = new Set(
      listHubCharacters().map((row) => row.tabId.trim().toLowerCase()),
    );
    const ordered = [
      ...tabs.filter((tab) => hubNames.has(tab.name.trim().toLowerCase())),
      ...tabs.filter((tab) => !hubNames.has(tab.name.trim().toLowerCase())),
    ];
    const saved = await importPortraitsForTabs(ordered, { force: true });
    await persistImportedHub();
    const view = await loadHubSnapshot();
    return { ...view, saved };
  },
);

export const uploadCharacterPortraitFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      dataUrl: z.string().min(32).max(2_000_000),
      webhook: z.string().max(500).optional(),
      box: z.string().max(20).optional(),
    }),
  )
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    const match = data.dataUrl
      .trim()
      .match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) throw new Error("不是有效圖片");
    const mime = match[1];
    const b64 = match[2].replace(/\s+/g, "");
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.byteLength < 64) throw new Error("圖片太小");
    const src = await saveCharacterPortraitFile(data.id, bytes, mime);
    const bodyAt = await saveCutoutToDb(data.id, "body", bytes, mime);
    const zoomAt = await saveCutoutToDb(data.id, "zoom", bytes, mime);
    await saveOriginalToDb(data.id, bytes, mime);
    const live = await resolveCharacter(data.id.trim());
    const next = {
      ...live,
      portrait: src,
      bodyPortrait: characterCutoutPath(data.id, "body", String(bodyAt)),
      zoomPortrait: characterCutoutPath(data.id, "zoom", String(zoomAt)),
    };
    writeHubCharacter(next, "play", Date.now(), { replacePortrait: true });
    await persistImportedHub();
    const webhook = asLiveWebhook(data.webhook ?? "") || (await resolveWorkingWebhook());
    const sheetOk = webhook
      ? await postPortraitToSheet(webhook, data.id, mime, b64, data.box)
      : false;
    return {
      character: next,
      src,
      sheetOk,
      hasWebhook: Boolean(webhook),
    };
  });

export const prepareHubSheetPushFn = createServerFn({ method: "POST" }).handler(
  async () => {
    await ensureHubLoaded();
    const characters = listHubCharacters();
    const jobs: { sheet: string; updates: SheetUpdate[] }[] = [];
    for (const character of characters) {
      try {
        const base = await loadParsed(character.tabId, undefined, true, {
          portraits: false,
        });
        const updates = diffUpdates(base, character).filter(
          (row) => !isPortraitUpdate(row),
        );
        if (updates.length > 0) {
          jobs.push({ sheet: character.tabId, updates });
        }
      } catch {
        /* skip missing tabs */
      }
    }
    return {
      webhook: await loadSharedWebhook(),
      jobs,
      count: jobs.length,
    };
  },
);

export type HubDataPushResult = {
  wrote: number;
  skipped: boolean;
  total: number;
  error?: string;
};

export async function pushAllHubData(
  preferredWebhook?: string,
): Promise<HubDataPushResult> {
  await ensureHubLoaded();
  const webhook = await resolveWorkingWebhook(preferredWebhook);
  const characters = listHubCharacters();
  const snaps = await loadPlaySnapshots(
    characters.flatMap((row) => [row.tabId, row.tabId.trim().toLowerCase()]),
  );
  const jobs: { sheet: string; updates: SheetUpdate[] }[] = [];
  for (const character of characters) {
    const snap =
      snaps.get(character.tabId.trim().toLowerCase()) ??
      snaps.get(character.tabId);
    const live = withLivePlay(character, snap, peekHub().pulledAt);
    let parsed: Character | null = null;
    try {
      parsed = await loadParsed(live.tabId, undefined, true, {
        portraits: false,
      });
    } catch {
      parsed = null;
    }
    const updates = mergeUpdates(
      livePlayUpdates(live),
      parsed ? diffUpdates(parsed, live) : [],
    ).filter((row) => !isPortraitUpdate(row));
    if (updates.length > 0) jobs.push({ sheet: live.tabId, updates });
  }
  if (jobs.length === 0) {
    return { wrote: 0, skipped: true, total: 0 };
  }
  if (!webhook) throw new Error("MISSING");
  const probe = await probeWebhook(webhook);
  if (!probe.ok) {
    return {
      wrote: 0,
      skipped: false,
      total: jobs.length,
      error: probe.error ?? "UNREACHABLE",
    };
  }
  let wrote = 0;
  for (const job of jobs) {
    const pushed = await pushToSheet(job.sheet, webhook, job.updates);
    if (pushed.ok) wrote += 1;
    else if (pushed.error === "LOGIN") {
      return { wrote, skipped: false, total: jobs.length, error: "LOGIN" };
    }
  }
  return {
    wrote,
    skipped: false,
    total: jobs.length,
    error: wrote === 0 ? "WRITE_FAILED" : undefined,
  };
}

export const pushHubDataFn = createServerFn({ method: "POST" })
  .validator(z.object({ webhook: z.string().max(500).optional() }))
  .handler(async ({ data }) => pushAllHubData(data.webhook));

export const listHubPortraitSheetsFn = createServerFn({ method: "GET" }).handler(
  async () => {
    await ensureHubLoaded();
    const sheets: string[] = [];
    for (const character of listHubCharacters()) {
      const saved = await readSavedCharacterPortrait(character.tabId);
      if (saved) sheets.push(character.tabId);
    }
    return {
      webhook: await loadSharedWebhook(),
      sheets,
      count: sheets.length,
    };
  },
);

export const pushHubPortraitsFn = createServerFn({ method: "POST" })
  .validator(z.object({ webhook: z.string().max(500).optional() }))
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    const webhook =
      asLiveWebhook(data.webhook ?? "") || (await resolveWorkingWebhook());
    const sheets: string[] = [];
    for (const character of listHubCharacters()) {
      const saved = await readSavedCharacterPortrait(character.tabId);
      if (saved) sheets.push(character.tabId);
    }
    if (sheets.length === 0) {
      return { wrote: 0, skipped: true as const, total: 0, hasWebhook: Boolean(webhook) };
    }
    if (!webhook) throw new Error("MISSING");
    let wrote = 0;
    for (const sheet of sheets) {
      const saved = await readSavedCharacterPortrait(sheet);
      if (!saved) continue;
      const b64 = Buffer.from(saved.bytes).toString("base64");
      const ok = await postPortraitToSheet(
        webhook,
        sheet,
        saved.type || "image/jpeg",
        b64,
      );
      if (ok) wrote += 1;
    }
    return {
      wrote,
      skipped: false as const,
      total: sheets.length,
      hasWebhook: true as const,
    };
  });

const StatChange = z.object({
  field: z.enum(["hp", "energy", "stress", "leadership", "knowledge"]),
  value: z.number().int().min(0).max(99),
});

export const updateStatFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      field: z
        .enum(["hp", "energy", "stress", "leadership", "knowledge"])
        .optional(),
      value: z.number().int().min(0).max(99).optional(),
      changes: z.array(StatChange).max(4).optional(),
      webhook: z.string().max(500).optional(),
      clientWrote: z.boolean().optional(),
      holder: z.string().max(80).optional(),
      clerkPin: z.string().max(12).optional(),
      seq: z.number().int().nonnegative().optional(),
      seenPulledAt: z.number().int().nonnegative().optional(),
    }),
  )
  .handler(async ({ data, context }) => enqueuePlay(data.id, async () => {
    await ensureHubLoaded();
    await hydrateControl();
    const live = await resolveCharacter(data.id.trim());
    if (playIsStale(data.seenPulledAt)) {
      return {
        character: live,
        sheetWritten: false,
        stale: true as const,
      };
    }
    const changes =
      data.changes && data.changes.length > 0
        ? data.changes
        : data.field != null && data.value != null
          ? [{ field: data.field, value: data.value }]
          : [];
    if (changes.length === 0) {
      return {
        character: live,
        sheetWritten: false,
      };
    }
    if (!acceptPlaySeq(live.tabId, data.seq)) {
      return {
        character: live,
        sheetWritten: false,
        stale: true as const,
      };
    }
    const owns = data.clerkPin === ADMIN_PIN || (Boolean(context.userId) && (await ownsCharacter(context.userId, live.tabId)));
    let next = live;
    let deniedAll = true;
    for (const change of changes) {
      if (!owns) continue;
      deniedAll = false;
      const before = next;
      next = applyStat(next, change.field, change.value);
      const resource = next[change.field];
      const cell = STAT_CELLS[change.field].current;
      overlayMap().set(memKey(live.tabId, cell), {
        cell,
        value: String(resource.current),
        lastSeen: liveStat(before, change.field),
      });
    }
    if (deniedAll) {
      return {
        character: live,
        sheetWritten: false,
        denied: true,
      };
    }
    if (!playSeqIsLatest(live.tabId, data.seq)) {
      return { character: live, sheetWritten: false, stale: true as const };
    }
    const at = Date.now();
    writeHubCharacter(next, "play", at);
    await savePlaySnapshot(next, at);
    next = { ...next, playUpdatedAt: at };
    const full = fullMap().get(live.tabId);
    if (full) {
      let ch = full.character;
      for (const change of changes) {
        const vital =
          change.field === "hp" ||
          change.field === "energy" ||
          change.field === "stress";
        if (vital && !owns) continue;
        ch = applyStat(ch, change.field, change.value);
      }
      fullMap().set(live.tabId, { character: ch, base: full.base });
    }
    rememberParsed({
      ...live,
      hp: next.hp,
      energy: next.energy,
      stress: next.stress,
      leadership: next.leadership,
      knowledge: next.knowledge,
    });
    return {
      character: next,
      sheetWritten: false,
    };
  }));

export const addCatalogPackItemFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({
    id: z.string().trim().min(1).max(80),
    purchaseId: z.string().min(1).max(80),
    name: z.string().min(1).max(80),
    payment: z.enum(["paid", "free"]),
  }))
  .handler(async ({ data, context }) => {
    await ensureHubLoaded();
    const card = readHubCharacter(data.id)?.character;
    if (!card || !context.userId || !(await ownsCharacter(context.userId, card.tabId))) {
      throw new Error("只有角色主人能加入道具");
    }
    const key = card.tabId.trim().toLowerCase();
    return enqueuePlay(key, async () => {
      const sql = await getSql();
      const saved = await commitPackAddition(sql, key, data);
      const hub = peekHub();
      const cached = hub.entries[key];
      if (!cached || (cached.character.packRevision ?? 0) < (saved.character.packRevision ?? 0)
        || cached.updatedAt <= saved.updatedAt) hub.entries[key] = saved;
      const current = hub.entries[key] ?? saved;
      return {
        gear: current.character.gear,
        cash: current.character.downtime?.cash ?? 0,
        packRevision: current.character.packRevision ?? 0,
        playUpdatedAt: current.updatedAt,
      };
    });
  });

const CharacterDraft = z
  .object({
    tabId: z.string().min(1).max(80),
    name: z.string().max(80),
  })
  .passthrough();

export const updateCharacterFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      character: CharacterDraft,
      webhook: z.string().max(500).optional(),
      clientWrote: z.boolean().optional(),
      holder: z.string().max(80).optional(),
      clerkPin: z.string().max(12).optional(),
      seq: z.number().int().nonnegative().optional(),
      seenPulledAt: z.number().int().nonnegative().optional(),
    }),
  )
  .handler(async ({ data, context }) => enqueuePlay(data.id, async () => {
    await ensureHubLoaded();
    await hydrateControl();
    const parsed = await resolveCharacter(data.id.trim());
    const incoming = data.character as Character;
    if ((incoming.packRevision ?? 0) !== (parsed.packRevision ?? 0)
      || playIsStale(data.seenPulledAt) || !acceptPlaySeq(parsed.tabId, data.seq)) {
      return {
        character: parsed,
        sheetWritten: false,
        wrote: 0,
        stale: true as const,
      };
    }
    const allowed = data.clerkPin === ADMIN_PIN || (Boolean(context.userId) && (await ownsCharacter(context.userId, parsed.tabId)));
    if (!allowed) {
      return {
        character: parsed,
        sheetWritten: false,
        wrote: 0,
        denied: true as const,
      };
    }
    const next: Character = {
      ...parsed,
      ...incoming,
      // GM 標記唔俾玩家儲存覆蓋／偽造，只准 gmSetChecksFn 改。
      gmChecks: normalizeGmChecks(parsed.gmChecks),
      tabId: parsed.tabId,
      portrait: parsed.portrait,
      downtime: { ...downtimeOf(parsed), ...incoming.downtime, cash: parsed.downtime?.cash ?? 0, cashInitialized: true },
    };
    const updates = diffUpdates(parsed, next);
    fullMap().set(parsed.tabId, { character: next, base: parsed });
    clearStatOverlays(parsed.tabId);
    rememberParsed(next);
    if (!playSeqIsLatest(parsed.tabId, data.seq)) {
      return {
        character: parsed,
        sheetWritten: false,
        wrote: 0,
        stale: true as const,
      };
    }
    const at = Date.now();
    writeHubCharacter(next, "play", at, { replaceCard: true });
    await savePlaySnapshot(next, at);
    return {
      character: { ...next, playUpdatedAt: at },
      sheetWritten: false,
      wrote: updates.length,
    };
  }));

const PlayResource = z.object({
  current: z.number().int().min(0).max(99),
  max: z.number().int().min(0).max(99),
  label: z.string().max(20),
});

export const pushPlayStateFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      holder: z.string().min(1).max(80),
      hp: PlayResource,
      energy: PlayResource,
      stress: PlayResource,
      items: z.array(z.string().max(80)).max(40),
      weapons: z.array(z.any()).max(20),
      armors: z.array(z.any()).max(20),
      clerkPin: z.string().max(12).optional(),
      seq: z.number().int().nonnegative().optional(),
      seenPulledAt: z.number().int().nonnegative().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await ensureHubLoaded();
    await hydrateControl();
    const live = await resolveCharacter(data.id.trim());
    if (playIsStale(data.seenPulledAt)) {
      return { ok: true as const, denied: false as const, character: live, stale: true as const };
    }
    if (!(data.clerkPin === ADMIN_PIN || (Boolean(context.userId) && (await ownsCharacter(context.userId, live.tabId))))) {
      return { ok: false as const, denied: true as const, character: live };
    }
    if (!acceptPlaySeq(live.tabId, data.seq)) {
      return { ok: true as const, denied: false as const, character: live, stale: true as const };
    }
    const unchanged =
      live.hp.current === data.hp.current &&
      live.hp.max === data.hp.max &&
      live.energy.current === data.energy.current &&
      live.energy.max === data.energy.max &&
      live.stress.current === data.stress.current &&
      live.stress.max === data.stress.max &&
      JSON.stringify(live.items) === JSON.stringify(data.items) &&
      JSON.stringify(live.weapons) === JSON.stringify(data.weapons) &&
      JSON.stringify(live.armors) === JSON.stringify(data.armors);
    if (unchanged) {
      return { ok: true as const, denied: false as const, character: live, changed: false as const };
    }
    if (!playSeqIsLatest(live.tabId, data.seq)) {
      return { ok: true as const, denied: false as const, character: live, stale: true as const };
    }
    const next: Character = {
      ...live,
      hp: clampResource({ ...live.hp, ...data.hp }),
      energy: clampResource({ ...live.energy, ...data.energy }),
      stress: clampResource({ ...live.stress, ...data.stress }),
      items: data.items,
      weapons: data.weapons as Character["weapons"],
      armors: data.armors as Character["armors"],
    };
    rememberParsed(next);
    const at = Date.now();
    writeHubCharacter(next, "play", at);
    await savePlaySnapshot(next, at);
    return { ok: true as const, denied: false as const, character: { ...next, playUpdatedAt: at }, changed: true as const };
  });

const HOOK_FILE = "/workspace/.data/velenka-webhook.json";
const HOOK_MEM_MS = 60_000;

function parseScriptReply(text: string): {
  ok?: boolean;
  write?: boolean;
  applied?: number;
  error?: string;
} | null {
  try {
    return JSON.parse(text) as {
      ok?: boolean;
      write?: boolean;
      applied?: number;
      error?: string;
    };
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as {
        ok?: boolean;
        write?: boolean;
        applied?: number;
        error?: string;
      };
    } catch {
      return null;
    }
  }
}

async function postPortraitToSheet(
  webhook: string,
  sheet: string,
  mime: string,
  b64: string,
  box?: string,
): Promise<boolean> {
  const url = asLiveWebhook(webhook);
  if (!url) return false;
  const payload = JSON.stringify({
    action: "image",
    spreadsheetId: SPREADSHEET_ID,
    sheet,
    mime,
    data: b64,
    box: box || "",
  });
  try {
    const first = await fetch(url, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: payload,
      redirect: "manual",
      signal: AbortSignal.timeout(25_000),
    });
    let res = first;
    const loc = first.headers.get("location");
    if (first.status >= 300 && first.status < 400 && loc) {
      res = await fetch(loc, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
    } else if (first.status === 0 || !String(first.status)) {
      res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "text/plain;charset=utf-8" },
        body: payload,
        redirect: "follow",
        signal: AbortSignal.timeout(25_000),
      });
    }
    const text = await res.text();
    if (
      text.includes("Page Not Found") ||
      text.includes("ServiceLogin") ||
      text.includes("accounts.google.com")
    ) {
      return false;
    }
    const json = parseScriptReply(text);
    if (!json || json.error) return false;
    return Number(json.applied) > 0;
  } catch {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "text/plain;charset=utf-8" },
        body: payload,
        redirect: "follow",
        signal: AbortSignal.timeout(25_000),
      });
      const json = parseScriptReply(await res.text());
      return Boolean(json && !json.error && Number(json.applied) > 0);
    } catch {
      return false;
    }
  }
}

function asLiveWebhook(raw: string): string {
  const v = raw.trim().replace(/\/$/, "");
  return isLiveWebhook(v) ? v : "";
}

async function readHookFile(): Promise<string> {
  try {
    const raw = await (await import("node:fs/promises")).readFile(HOOK_FILE, "utf8");
    const json = JSON.parse(raw) as { webhook?: string };
    return asLiveWebhook(json.webhook ?? "");
  } catch {
    return "";
  }
}

async function writeHookFile(url: string) {
  await (await import("node:fs/promises")).mkdir("/workspace/.data", { recursive: true });
  await (await import("node:fs/promises")).writeFile(HOOK_FILE, JSON.stringify({ webhook: url }), "utf8");
}

async function refreshHookFromSheet(): Promise<string> {
  try {
    const grid = await fetchGvizGrid(HOOK_SHEET, SPREADSHEET_ID, { minRows: 1 });
    for (const row of grid) {
      for (const cell of row) {
        const text = String(cell ?? "").trim();
        if (text.startsWith(HOOK_PREFIX)) {
          const url = asLiveWebhook(text.slice(HOOK_PREFIX.length));
          if (url) {
            mem.__velenkaWebhook__ = { url, at: Date.now() };
            void writeHookFile(url);
            return url;
          }
        }
      }
    }
  } catch {
    /* ignore */
  }
  const fallback = asLiveWebhook(APPS_SCRIPT_WEBHOOK);
  if (fallback) mem.__velenkaWebhook__ = { url: fallback, at: Date.now() };
  return fallback;
}

async function loadSharedWebhook(): Promise<string> {
  return resolveWorkingWebhook();
}

async function resolveWorkingWebhook(preferred?: string): Promise<string> {
  const preferredUrl = asLiveWebhook(preferred ?? "");
  if (preferredUrl) {
    const probe = await probeWebhook(preferredUrl);
    if (probe.ok) {
      mem.__velenkaWebhook__ = { url: preferredUrl, at: Date.now() };
      void writeHookFile(preferredUrl);
      return preferredUrl;
    }
  }
  const cached = mem.__velenkaWebhook__;
  if (cached && Date.now() - cached.at < HOOK_MEM_MS && asLiveWebhook(cached.url)) {
    const probe = await probeWebhook(cached.url);
    if (probe.ok) return cached.url;
  }
  const fromFile = await readHookFile();
  const fromSheet = await refreshHookFromSheet();
  const list = [...new Set([fromFile, fromSheet].filter(Boolean))];
  for (const url of list) {
    const probe = await probeWebhook(url);
    if (probe.ok) {
      mem.__velenkaWebhook__ = { url, at: Date.now() };
      void writeHookFile(url);
      return url;
    }
  }
  const fallback = list[0] || preferredUrl || asLiveWebhook(APPS_SCRIPT_WEBHOOK);
  if (fallback) mem.__velenkaWebhook__ = { url: fallback, at: Date.now() };
  return fallback;
}

export const getSyncSettings = createServerFn({ method: "GET" }).handler(
  async () => {
    const webhook = await loadSharedWebhook();
    const { ensureDailySheetPush } = await import("./daily-push.ts");
    ensureDailySheetPush();
    return {
      spreadsheetId: SPREADSHEET_ID,
      script: APPS_SCRIPT_SOURCE,
      webhook,
    };
  },
);

export const saveWebhookFn = createServerFn({ method: "POST" })
  .validator(z.object({ webhook: z.string().max(500) }))
  .handler(async ({ data }) => {
    const url = asLiveWebhook(data.webhook);
    if (!url) return { ok: false as const };
    mem.__velenkaWebhook__ = { url, at: Date.now() };
    await writeHookFile(url);
    return { ok: true as const, webhook: url };
  });

export const testWebhookFn = createServerFn({ method: "POST" })
  .validator(z.object({ webhook: z.string().max(500) }))
  .handler(async ({ data }) => {
    const url = resolveWebhook(data.webhook);
    if (!url) return { ok: false as const, wrote: false, error: "BAD_URL", webhook: "" };
    const probe = await probeWebhook(url);
    if (!probe.ok) {
      return {
        ok: false as const,
        wrote: false,
        error: probe.error ?? "UNREACHABLE",
        webhook: url,
      };
    }
    const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
      action: "write",
      spreadsheetId: SPREADSHEET_ID,
      sheet: PING_SHEET,
      updates: [
        { cell: PING_CELL, value: `${PING_PREFIX}${token}` },
        { cell: HOOK_CELL, value: `${HOOK_PREFIX}${url}` },
      ],
    };
    let scriptText = "";
    try {
      scriptText = await callAppsScript(url, payload);
    } catch {
      scriptText = "";
    }
    if (scriptText && looksLikeLogin(0, scriptText)) {
      return { ok: false as const, wrote: false, error: "LOGIN", webhook: url };
    }
    if (scriptText && scriptUnreachable(0, scriptText)) {
      return { ok: false as const, wrote: false, error: "UNREACHABLE", webhook: url };
    }
    if (
      /"write"\s*:\s*true/.test(scriptText) ||
      /"applied"\s*:\s*[1-9]/.test(scriptText)
    ) {
      mem.__velenkaWebhook__ = { url, at: Date.now() };
      await writeHookFile(url);
      return { ok: true as const, wrote: true, webhook: url };
    }
    let scriptError = "";
    if (scriptText) {
      try {
        const json = JSON.parse(scriptText) as {
          ok?: boolean;
          write?: boolean;
          applied?: number;
          error?: string;
        };
        if (json.error) scriptError = json.error;
        if (json.write === true || (json.applied ?? 0) > 0) {
          mem.__velenkaWebhook__ = { url, at: Date.now() };
          await writeHookFile(url);
          return { ok: true as const, wrote: true, webhook: url };
        }
      } catch {
        /* not json; confirm on the sheet */
      }
    }
    for (const wait of [1200, 2000]) {
      await new Promise((r) => setTimeout(r, wait));
      const needle = `${PING_PREFIX}${token}`;
      try {
        const grid = await fetchGvizGrid(PING_SHEET, SPREADSHEET_ID, {
          minRows: 1,
          bust: true,
        });
        for (const row of grid) {
          for (const cell of row) {
            if (String(cell ?? "").includes(needle)) {
              mem.__velenkaWebhook__ = { url, at: Date.now() };
              await writeHookFile(url);
              return { ok: true as const, wrote: true, webhook: url };
            }
          }
        }
      } catch {
        /* keep waiting */
      }
    }
    return {
      ok: false as const,
      wrote: false,
      error: scriptError ? "WRITE_FAILED" : "NOT_FOUND",
      detail: scriptText
        ? `腳本回了：${scriptText.replace(/\s+/g, " ").slice(0, 140)}`
        : "腳本沒有回寫入結果",
      webhook: url,
    };
  });

export const confirmPingFn = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(4).max(80) }))
  .handler(async ({ data }) => {
    const needle = `${PING_PREFIX}${data.token}`;
    try {
      const grid = await fetchGvizGrid(PING_SHEET, SPREADSHEET_ID, {
        minRows: 1,
        bust: true,
      });
      for (const row of grid) {
        for (const cell of row) {
          if (String(cell ?? "").includes(needle)) {
            return { ok: true, found: true };
          }
        }
      }
      return { ok: true, found: false };
    } catch {
      return { ok: false, found: false };
    }
  });

const CATALOG_TTL_MS = 60_000;

export const loadCatalog = createServerFn({ method: "GET" }).handler(
  async () => {
    const cached = mem.__velenkaCatalog__;
    if (cached && Date.now() - cached.at < CATALOG_TTL_MS) return cached.data;
    const grid = await fetchGvizGrid("裝備表");
    const data = parseEquipCatalog(grid);
    mem.__velenkaCatalog__ = { at: Date.now(), data };
    return data;
  },
);

const ADVENTURE_MEM_MS = 45_000;

function parsePrefixedFromGrid(
  grid: Grid,
  prefix: string,
  fallbackCol = 25,
  fallbackRow = 0,
): string[] {
  for (const row of grid) {
    for (const value of row) {
      const text = String(value ?? "").trim();
      if (text.startsWith(prefix) || (prefix === ADVENTURE_PREFIX && text.startsWith("VELENKA:"))) {
        const normalized = text.replace(/^VELENKA:/, ADVENTURE_PREFIX);
        return prefix === ADVENTURE_PREFIX
          ? parseAdventureIds(normalized)
          : parseEnemyIds(text);
      }
    }
  }
  const fallback = grid[fallbackRow]?.[fallbackCol];
  if (!fallback) return [];
  return prefix === ADVENTURE_PREFIX
    ? parseAdventureIds(String(fallback))
    : parseEnemyIds(String(fallback));
}

async function currentAdventureIds(): Promise<string[]> {
  const cached = mem.__velenkaAdventure__;
  if (cached && Date.now() - cached.at < ADVENTURE_MEM_MS && cached.ids.length > 0) {
    return cached.ids;
  }
  try {
    const ids = parsePrefixedFromGrid(
      await fetchGvizGrid(ADVENTURE_SHEET),
      ADVENTURE_PREFIX,
      25,
      0,
    );
    if (ids.length > 0) {
      mem.__velenkaAdventure__ = { ids, at: Date.now() };
      return ids;
    }
    if (cached?.ids.length) {
      mem.__velenkaAdventure__ = { ids: cached.ids, at: Date.now() };
      return cached.ids;
    }
    mem.__velenkaAdventure__ = { ids: [], at: Date.now() };
    return [];
  } catch {
    return cached?.ids ?? [];
  }
}

export const loadAdventureFn = createServerFn({ method: "GET" }).handler(
  async () => currentAdventureIds(),
);

/** 休息：同角色卡「休息」一樣（applyRest + sheetRestBaseline），逐個成員寫入。
 *  clearTemporary=true（任務開始）：順便清走全部臨時（任務俾）物品／裝備。 */
export async function restTeamMembers(ids: string[], clearTemporary = false): Promise<{ tabId: string; line: string; ok: boolean }[]> {
  await ensureHubLoaded();
  const results: { tabId: string; line: string; ok: boolean }[] = [];
  for (const id of ids) {
    try {
      const live = await resolveCharacter(id);
      const rested = applyRest(live, sheetRestBaseline(live));
      const { clearTemporaryGear } = await import("./sheet-play.ts");
      const cleared = clearTemporary ? clearTemporaryGear(rested) : { character: rested, removed: [] as string[] };
      const next = cleared.character;
      const at = Date.now();
      writeHubCharacter(next, "play", at);
      await savePlaySnapshot(next, at);
      rememberParsed(next);
      const full = fullMap().get(live.tabId);
      if (full) fullMap().set(live.tabId, { character: next, base: full.base });
      results.push({
        tabId: live.tabId,
        ok: true,
        line: `${live.name} 已休息：生命 ${next.hp.current}/${next.hp.max}、能量 ${next.energy.current}/${next.energy.max}、壓力 ${next.stress.current}/${next.stress.max}${cleared.removed.length ? `；清走臨時：${cleared.removed.join("、")}` : ""}`,
      });
    } catch {
      results.push({ tabId: id, ok: false, line: `${id} 休息失敗（找不到角色）` });
    }
  }
  return results;
}

export const prepPartyFn = createServerFn({ method: "POST" })
  .validator(z.object({ kind: z.enum(["hp", "energy", "stress"]) }))
  .handler(async ({ data }) => {
    await ensureHubLoaded();
    const ids = await currentAdventureIds();
    if (ids.length === 0) throw new Error("還沒有組隊");
    const lines: string[] = [];
    for (const id of ids) {
      const live = await resolveCharacter(id);
      let next = live;
      if (data.kind === "hp") {
        const rules = await readGameRules();
        const fit = rules.hpMode === "parts" ? partsForCharacter(live, { heal: true }) : null;
        const parts = fit ? fit.parts : live.parts;
        next = {
          ...live,
          parts,
          hp: clampResource({ ...live.hp, current: fit ? fit.max : live.hp.max, max: fit ? fit.max : live.hp.max }),
        };
        lines.push(`${live.name} 生命 ${next.hp.current}/${next.hp.max}`);
      } else if (data.kind === "energy") {
        next = {
          ...live,
          energy: clampResource({ ...live.energy, current: live.energy.max }),
        };
        lines.push(`${live.name} 能量 ${next.energy.current}/${next.energy.max}`);
      } else {
        const spirit = spiritAttribute(live);
        if (spirit == null) {
          lines.push(`${live.name} 沒有精神屬性，壓力沒改`);
        } else {
          const stored = await readStressBase(live.tabId);
          let temp = Math.max(0, Math.round(live.stressTemp || 0));
          if (temp === 0 && stored != null && live.stress.max > stored) {
            temp = live.stress.max - stored;
          }
          const base = Math.max(0, live.stress.max - temp);
          const bonus = stressMaxBonus(spirit);
          const max = Math.max(0, base + bonus);
          const nextTemp = Math.max(0, bonus);
          next = {
            ...live,
            stressTemp: nextTemp,
            stress: clampResource({ ...live.stress, max }),
          };
          await writeStressBase(live.tabId, Math.max(0, max - nextTemp));
          const sign = bonus >= 0 ? `+${bonus}` : String(bonus);
          lines.push(
            `${live.name} 精神 ${spirit}，壓力上限 ${base}${sign} = ${next.stress.max}（臨時 ${nextTemp}）`,
          );
        }
      }
      if (next === live) continue;
      const at = Date.now();
      writeHubCharacter(next, "play", at);
      await savePlaySnapshot(next, at);
      rememberParsed(next);
      const full = fullMap().get(live.tabId);
      if (full) fullMap().set(live.tabId, { character: next, base: full.base });
    }
    return { count: ids.length, lines };
  });

export const setAdventureFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ids: z.array(z.string().min(1).max(80)).max(12),
      webhook: z.string().max(500).optional(),
      clientWrote: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const raw of data.ids) {
      const id = raw.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    mem.__velenkaAdventure__ = { ids, at: Date.now() };
    const pushed = data.clientWrote
      ? { ok: true as const }
      : await pushToSheet(ADVENTURE_SHEET, data.webhook ?? "", [
          { cell: ADVENTURE_CELL, value: formatAdventureCell(ids) },
        ]);
    return { ids, sheetWritten: wroteOrClient(data.clientWrote, pushed) };
  });

const ENEMY_TTL_MS = 45_000;
const ENEMY_CACHE_VER = 3;

async function attachEnemyPortrait(enemy: Enemy, gid: string): Promise<Enemy> {
  if (enemy.portrait && !enemy.portrait.startsWith("http")) return enemy;
  try {
    const urls = await fetchSheetImageUrls(ENEMY_SPREADSHEET_ID, gid || "0");
    const url = urls[0] ?? (enemy.portrait?.startsWith("http") ? enemy.portrait : null);
    if (!url) return enemy;
    rememberEnemyPortrait(enemy.id, url);
    void primeEnemyPortrait(enemy.id, url);
    return { ...enemy, portrait: enemyPortraitSrc(enemy.id) };
  } catch {
    return enemy;
  }
}

async function loadEnemyCatalog(): Promise<{ enemies: Enemy[]; error?: string }> {
  const cached = mem.__velenkaEnemyCatalog__;
  if (
    cached &&
    cached.ver === ENEMY_CACHE_VER &&
    Date.now() - cached.at < ENEMY_TTL_MS
  ) {
    return { enemies: cached.enemies, error: cached.error };
  }
  try {
    let tabs: { name: string; gid: string }[] = [];
    try {
      tabs = (await listSheetTabs(ENEMY_SPREADSHEET_ID)).filter(
        (t) => t.name.length > 0 && t.name.length < 80 && !ENEMY_SKIP_RE.test(t.name),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "PRIVATE_SHEET") {
        mem.__velenkaEnemyCatalog__ = {
          at: Date.now(),
          enemies: [],
          error: "PRIVATE_SHEET",
          ver: ENEMY_CACHE_VER,
        };
        return { enemies: [], error: "PRIVATE_SHEET" };
      }
    }
    if (tabs.length === 0) {
      tabs = [
        { name: "工作表1", gid: "0" },
        { name: "Sheet1", gid: "0" },
        { name: "敵人", gid: "" },
      ];
    }
    const collected: Enemy[] = [];
    const seen = new Set<string>();
    const tried = new Set<string>();
    for (const tab of tabs) {
      const key = tab.name || tab.gid;
      if (!key || tried.has(key)) continue;
      tried.add(key);
      try {
        const grid = await fetchGvizGrid(tab.name, ENEMY_SPREADSHEET_ID, {
          minRows: 1,
          gid: tab.gid || undefined,
        });
        const parsed = parseEnemySource(tab.name || `e-${tab.gid}`, grid);
        for (const enemy of parsed) {
          if (!isUsefulEnemy(enemy)) continue;
          const id = enemy.id || tab.name;
          if (seen.has(id)) continue;
          seen.add(id);
          collected.push(await attachEnemyPortrait({ ...enemy, id }, tab.gid || "0"));
        }
      } catch {
        /* skip tab */
      }
    }
    mem.__velenkaEnemyCatalog__ = {
      at: Date.now(),
      enemies: collected,
      ver: ENEMY_CACHE_VER,
    };
    return { enemies: collected };
  } catch (err) {
    const error =
      err instanceof Error && err.message === "PRIVATE_SHEET"
        ? "PRIVATE_SHEET"
        : "READ_FAILED";
    mem.__velenkaEnemyCatalog__ = {
      at: Date.now(),
      enemies: [],
      error,
      ver: ENEMY_CACHE_VER,
    };
    return { enemies: [], error };
  }
}

export const loadEnemyCatalogFn = createServerFn({ method: "GET" }).handler(
  async () => loadEnemyCatalog(),
);

export const loadVisibleEnemyIdsFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const cached = mem.__velenkaEnemyVisible__;
    if (cached && Date.now() - cached.at < ADVENTURE_MEM_MS) return cached.ids;
    try {
      const ids = parsePrefixedFromGrid(
        await fetchGvizGrid(ENEMY_SHEET),
        ENEMY_PREFIX,
        25,
        1,
      );
      mem.__velenkaEnemyVisible__ = { ids, at: Date.now() };
      return ids;
    } catch {
      return cached?.ids ?? [];
    }
  },
);

export const loadPublishedEnemiesFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const [{ enemies }, visible] = await Promise.all([
      loadEnemyCatalog(),
      (async () => {
        const cached = mem.__velenkaEnemyVisible__;
        if (cached && Date.now() - cached.at < ADVENTURE_MEM_MS) return cached.ids;
        try {
          const ids = parsePrefixedFromGrid(
            await fetchGvizGrid(ENEMY_SHEET),
            ENEMY_PREFIX,
            25,
            1,
          );
          mem.__velenkaEnemyVisible__ = { ids, at: Date.now() };
          return ids;
        } catch {
          return cached?.ids ?? [];
        }
      })(),
    ]);
    if (visible.length === 0) return [];
    const allow = new Set(visible.map((id) => id.trim().toLowerCase()));
    return enemies.filter(
      (e) =>
        allow.has(e.id.toLowerCase()) || allow.has(e.name.trim().toLowerCase()),
    );
  },
);

export const setVisibleEnemiesFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      ids: z.array(z.string().min(1).max(80)).max(24),
      webhook: z.string().max(500).optional(),
      clientWrote: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const raw of data.ids) {
      const id = raw.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    mem.__velenkaEnemyVisible__ = { ids, at: Date.now() };
    const pushed = data.clientWrote
      ? { ok: true as const }
      : await pushToSheet(ENEMY_SHEET, data.webhook ?? "", [
          { cell: ENEMY_CELL, value: formatEnemyCell(ids) },
        ]);
    return { ids, sheetWritten: wroteOrClient(data.clientWrote, pushed) };
  });
