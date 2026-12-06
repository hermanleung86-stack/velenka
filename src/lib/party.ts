const KEY = "velenka-party";
const HUD_KEY = "velenka-party-hud";
const ENEMY_KEY = "velenka-room-enemies";

export function readParty(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function writeParty(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

export function toggleParty(id: string, current: string[]): string[] {
  const key = id.trim();
  if (!key) return current;
  const next = current.includes(key)
    ? current.filter((x) => x !== key)
    : [...current, key];
  writeParty(next);
  return next;
}

function parsePrefixedIds(raw: string, prefix: string): string[] {
  const text = raw.replace(new RegExp(`^${prefix}\\s*`, "u"), "").trim();
  if (!text) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[,，\s]+/)) {
    const id = part.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= 24) break;
  }
  return out;
}

export function parseAdventureIds(raw: string): string[] {
  return parsePrefixedIds(raw.replace(/^VELENKA:/, "冒險:"), "冒險:");
}

export function formatAdventureCell(ids: string[]): string {
  return ids.length ? `冒險:${ids.join(",")}` : "";
}

export function parseEnemyIds(raw: string): string[] {
  return parsePrefixedIds(raw, "敵人:");
}

export function formatEnemyCell(ids: string[]): string {
  return ids.length ? `敵人:${ids.join(",")}` : "";
}

export function readRoomEnemies(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ENEMY_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function writeRoomEnemies(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ENEMY_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

export function toggleRoomEnemy(id: string, current: string[]): string[] {
  const key = id.trim();
  if (!key) return current;
  const next = current.includes(key)
    ? current.filter((x) => x !== key)
    : [...current, key];
  writeRoomEnemies(next);
  return next;
}

export function readHudOpen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(HUD_KEY) === "open";
  } catch {
    return false;
  }
}

export function writeHudOpen(open: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HUD_KEY, open ? "open" : "min");
  } catch {
    /* ignore */
  }
}
