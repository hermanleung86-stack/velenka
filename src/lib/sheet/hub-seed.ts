import type { HubEntry, HubState } from "./hub.ts";

const rawCards = (typeof import.meta.glob === "function"
  ? import.meta.glob("../../data/hub/cards/*.json", {
      eager: true,
      query: "?raw",
      import: "default",
    })
  : {}) as Record<string, string>;

export function seedHubState(): HubState {
  const entries: Record<string, HubEntry> = {};
  for (const text of Object.values(rawCards)) {
    try {
      const row = JSON.parse(text) as HubEntry;
      const id = row?.character?.tabId?.trim().toLowerCase();
      if (!id) continue;
      entries[id] = row;
    } catch {
      /* skip a broken card */
    }
  }
  return { sheetOpen: false, pulledAt: 0, playAt: 0, wipeAt: 0, entries };
}
