import type { Character } from "./types.ts";

const STARTING_CASH = new Map([
  ["富人", 1000], ["富戶", 1000], ["貴族", 450], ["菁英", 180], ["官戶", 160], ["法戶", 160],
  ["香戶", 150], ["軍戶", 120], ["平民", 80], ["山民", 40], ["貧民", 0],
]);

export function cashBalance(character: Pick<Character, "origin" | "downtime">) {
  const cash = Math.max(0, Math.round(Number(character.downtime?.cash) || 0));
  // Old cards used zero as the default before starting cash existed.
  if (cash > 0 || character.downtime?.cashInitialized) return cash;
  return STARTING_CASH.get(character.origin?.trim()) ?? 60;
}
