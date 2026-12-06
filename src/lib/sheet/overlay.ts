import { useSyncExternalStore } from "react";
import type { Character, StatField } from "./types.ts";
import { APPS_SCRIPT_WEBHOOK, isLiveWebhook } from "./types.ts";
import { ensureCharacter } from "./parse.ts";

const PREFIX = "velenka-overlay:";
const FULL_PREFIX = "velenka-full:";
const REST_PREFIX = "velenka-rest:";
export const WEBHOOK_KEY = "velenka-webhook";
export const WEBHOOK_OK_KEY = "velenka-webhook-ok";

let sharedWebhook = "";

export function setSharedWebhook(url: string) {
  sharedWebhook = isLiveWebhook(url) ? url.trim().replace(/\/$/, "") : "";
  emitWebhook();
}

type Overlay = Partial<
  Record<StatField, { value: number; lastSeen: number }>
>;

type FullOverlay = {
  character: Character;
  base: Character;
};

function key(id: string) {
  return PREFIX + id.trim().toLowerCase();
}

function fullKey(id: string) {
  return FULL_PREFIX + id.trim().toLowerCase();
}

export function readOverlay(id: string): Overlay {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(key(id));
    return raw ? (JSON.parse(raw) as Overlay) : {};
  } catch {
    return {};
  }
}

export function writeOverlay(
  id: string,
  field: StatField,
  value: number,
  lastSeen: number,
) {
  if (typeof window === "undefined") return;
  const next = { ...readOverlay(id), [field]: { value, lastSeen } };
  window.localStorage.setItem(key(id), JSON.stringify(next));
}

export function readFullOverlay(id: string): FullOverlay | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(fullKey(id));
    return raw ? (JSON.parse(raw) as FullOverlay) : null;
  } catch {
    return null;
  }
}

export function writeFullOverlay(id: string, character: Character, base: Character) {
  if (typeof window === "undefined") return;
  const payload: FullOverlay = { character, base };
  window.localStorage.setItem(fullKey(id), JSON.stringify(payload));
}

export function clearFullOverlay(id: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(fullKey(id));
}

export function clearImportedLocalState(ids?: string[]) {
  if (typeof window === "undefined") return;
  const prefixes = [PREFIX, FULL_PREFIX, REST_PREFIX];
  if (ids && ids.length > 0) {
    for (const id of ids) {
      const k = id.trim().toLowerCase();
      window.localStorage.removeItem(PREFIX + k);
      window.localStorage.removeItem(FULL_PREFIX + k);
      window.localStorage.removeItem(REST_PREFIX + k);
    }
    return;
  }
  const drop: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key && prefixes.some((p) => key.startsWith(p))) drop.push(key);
  }
  for (const key of drop) window.localStorage.removeItem(key);
}

export function pinVitals(id: string, character: Character) {
  const live = ensureCharacter(character);
  writeOverlay(id, "hp", live.hp.current, live.hp.current);
  writeOverlay(id, "energy", live.energy.current, live.energy.current);
  writeOverlay(id, "stress", live.stress.current, live.stress.current);
}

export function mergeLocal(_id: string, character: Character): Character {
  return ensureCharacter(character);
}

export function clearOverlayFields(id: string, fields: StatField[]) {
  if (typeof window === "undefined") return;
  const next = { ...readOverlay(id) };
  for (const field of fields) delete next[field];
  if (Object.keys(next).length === 0) {
    window.localStorage.removeItem(key(id));
    return;
  }
  window.localStorage.setItem(key(id), JSON.stringify(next));
}

export type RestBaseline = { energyMax: number; stressMax: number };

function restKey(id: string) {
  return REST_PREFIX + id.trim().toLowerCase();
}

export function readRestBaseline(id: string): RestBaseline | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(restKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RestBaseline;
    if (
      typeof parsed?.energyMax !== "number" ||
      typeof parsed?.stressMax !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeRestBaseline(id: string, baseline: RestBaseline) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(restKey(id), JSON.stringify(baseline));
}

export function ensureRestBaseline(id: string, character: Character): RestBaseline {
  const existing = readRestBaseline(id);
  if (existing) return existing;
  const live = ensureCharacter(character);
  const baseline = {
    energyMax: live.energy.max,
    stressMax: Math.max(0, live.stress.max - (live.stressTemp || 0)),
  };
  writeRestBaseline(id, baseline);
  return baseline;
}

export function isRested(character: Character, rest: RestBaseline): boolean {
  return (
    character.energy.max === rest.energyMax &&
    character.stress.max === rest.stressMax &&
    character.energy.current === rest.energyMax &&
    character.stress.current === 0 &&
    character.hp.current >= character.hp.max
  );
}

export function readWebhook(): string {
  if (typeof window === "undefined") return APPS_SCRIPT_WEBHOOK;
  try {
    const stored = window.localStorage.getItem(WEBHOOK_KEY);
    const v = (stored?.trim() || sharedWebhook || APPS_SCRIPT_WEBHOOK).replace(
      /\/$/,
      "",
    );
    return isLiveWebhook(v) ? v : "";
  } catch {
    return isLiveWebhook(sharedWebhook) ? sharedWebhook : "";
  }
}

export function writeWebhook(url: string) {
  if (typeof window === "undefined") return;
  const v = url.trim().replace(/\/$/, "");
  try {
    if (!v || !isLiveWebhook(v)) {
      window.localStorage.removeItem(WEBHOOK_KEY);
      window.localStorage.removeItem(WEBHOOK_OK_KEY);
      emitWebhook();
      return;
    }
    window.localStorage.setItem(WEBHOOK_KEY, v);
  } catch {
    /* ignore */
  }
  emitWebhook();
}

export function readWebhookOk(): boolean {
  if (typeof window === "undefined") return false;
  if (!readWebhook()) return false;
  try {
    return window.localStorage.getItem(WEBHOOK_OK_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeWebhookOk(ok: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (ok && readWebhook()) window.localStorage.setItem(WEBHOOK_OK_KEY, "1");
    else window.localStorage.removeItem(WEBHOOK_OK_KEY);
  } catch {
    /* ignore */
  }
  emitWebhook();
}

const webhookListeners = new Set<() => void>();

function emitWebhook() {
  webhookListeners.forEach((fn) => fn());
}

export function isSheetConnected(): boolean {
  return Boolean(readWebhook());
}

export function useSheetConnected(): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      webhookListeners.add(onStoreChange);
      return () => webhookListeners.delete(onStoreChange);
    },
    isSheetConnected,
    () => true,
  );
}
