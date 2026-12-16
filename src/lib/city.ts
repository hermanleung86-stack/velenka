import type { RosterEntry } from "@/lib/sheet/types";

export const CITY_PINS = [
  { id: "hall", label: "瓦倫卡市政廳", match: /市政|市政府|廳/ },
  { id: "college", label: "術士學院", match: /學院|術士/ },
  { id: "cats", label: "黑貓偵探社", match: /黑貓|偵探/ },
  { id: "city", label: "市區", match: /.*/ },
] as const;

export type PinId = (typeof CITY_PINS)[number]["id"];

export function pinForAffiliation(affiliation: string): PinId {
  const text = affiliation.trim();
  if (!text) return "city";
  for (const pin of CITY_PINS) {
    if (pin.id === "city") continue;
    if (pin.match.test(text)) return pin.id;
  }
  return "city";
}

export function pinLabel(id: PinId): string {
  return CITY_PINS.find((p) => p.id === id)?.label ?? "市區";
}

export function presenceLine(affiliation: string): string | null {
  const text = affiliation.trim();
  if (!text) return null;
  return `目前所在：${text}`;
}

export function matchRoster(
  name: string,
  roster: RosterEntry[],
): RosterEntry | undefined {
  const n = name.trim().toLowerCase();
  if (!n) return undefined;
  return roster.find(
    (e) => e.id.trim().toLowerCase() === n || e.name.trim().toLowerCase() === n,
  );
}

export function formatSyncTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
