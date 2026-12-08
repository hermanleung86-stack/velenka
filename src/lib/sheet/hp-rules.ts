import type { BodyParts, Character } from "./types.ts";

/** Batch 1 HP. Old cards stay on vitalsFormula 2. */
export const HP_RULES_BATCH1 = 3;

export const ATTR_NAMES = ["體術", "靈巧", "感知", "社交", "知識", "精神"] as const;
export type AttrName = (typeof ATTR_NAMES)[number];

export const ORDINARY_POOL = [5, 4, 3, 3, 2, 1] as const;
export const SORCERER_POOL = [4, 3, 3, 2, 2, 1] as const;

export const PART_KEYS = ["head", "torso", "lhand", "rhand", "lfoot", "rfoot"] as const;
export type PartKey = (typeof PART_KEYS)[number];

export const ENDURANCE_SKILL = "耐力/承受";
export const LEGACY_GUARD_SKILL = "防禦/承受";

export function poolFor(mage: boolean): number[] {
  return [...(mage ? SORCERER_POOL : ORDINARY_POOL)];
}

export function poolTotal(mage: boolean) {
  return poolFor(mage).reduce((sum, value) => sum + value, 0);
}

export function assignmentFits(scores: Partial<Record<string, number>>, mage: boolean) {
  const pool = poolFor(mage).slice().sort((a, b) => a - b);
  const got = ATTR_NAMES.map((name) => Math.round(Number(scores[name])));
  if (got.some((value) => !Number.isFinite(value))) return false;
  got.sort((a, b) => a - b);
  return got.every((value, index) => value === pool[index]);
}

export function formatAssignment(scores: Partial<Record<string, number>>) {
  return ATTR_NAMES.filter((name) => Number.isFinite(Number(scores[name]))).map((name) => `${name}:${Math.round(Number(scores[name]))}`).join("|");
}

export function parseAssignment(raw: string): Partial<Record<AttrName, number>> {
  const scores: Partial<Record<AttrName, number>> = {};
  for (const part of raw.split("|")) {
    const [name, value] = part.split(":");
    if (!(ATTR_NAMES as readonly string[]).includes(name ?? "")) continue;
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) continue;
    scores[name as AttrName] = n;
  }
  return scores;
}

/** Values still available for this attribute. Its own current pick stays selectable. */
export function remainingValues(mage: boolean, scores: Partial<Record<string, number>>, except?: string) {
  const left = poolFor(mage);
  for (const name of ATTR_NAMES) {
    if (name === except) continue;
    const value = scores[name];
    if (value == null || !Number.isFinite(Number(value))) continue;
    const index = left.indexOf(Math.round(Number(value)));
    if (index >= 0) left.splice(index, 1);
  }
  return left;
}

/** Column C on the 體術 row. Ignores armor, wounds, and skillValue training. */
export function baseBodyValue(character: Character) {
  const row = (character.attributes ?? []).find((item) => item.skillName.trim() === "體術" || item.name.trim() === "體術");
  if (!row) return 0;
  const base = Math.round(Number(row.value));
  if (Number.isFinite(base) && base > 0) return base;
  const skill = Math.round(Number(row.skillValue));
  if ((!Number.isFinite(base) || base <= 0) && Number.isFinite(skill) && skill > 0) return skill;
  return Number.isFinite(base) ? Math.max(0, base) : 0;
}

export function totalHpFromBody(body: number) {
  return 6 + Math.max(0, Math.round(body));
}

export function handHp(body: number) {
  const s = Math.max(0, Math.round(body));
  if (s <= 0) return 0;
  if (s === 1) return 2;
  if (s === 2) return 3;
  return 3 + Math.floor((s - 1) / 2);
}

export function footHp(body: number) {
  const s = Math.max(0, Math.round(body));
  if (s <= 0) return 0;
  return 3 + Math.floor(s / 2);
}

export function partMaxFromBody(body: number): BodyParts {
  const s = Math.max(0, Math.round(body));
  const hand = handHp(s);
  const foot = footHp(s);
  return {
    head: 3,
    torso: 2 + s,
    lhand: hand,
    rhand: hand,
    lfoot: foot,
    rfoot: foot,
  };
}

export function clampPartsToCaps(parts: BodyParts, caps: BodyParts): BodyParts {
  const next = partMaxFromBody(0);
  for (const id of PART_KEYS) next[id] = Math.min(caps[id], Math.max(0, Math.round(parts[id] || 0)));
  return next;
}

export function applyHpDamage(
  hp: { current: number; max: number },
  parts: BodyParts,
  part: PartKey,
  amount: number,
) {
  const dmg = Math.max(0, Math.round(Number(amount) || 0));
  const nextParts = { ...parts };
  const before = Math.max(0, Math.round(nextParts[part] || 0));
  nextParts[part] = Math.max(0, before - dmg);
  const current = Math.max(0, Math.round(hp.current) - dmg);
  return {
    hp: { current, max: Math.max(0, Math.round(hp.max)) },
    parts: nextParts,
    dying: current === 0,
    overflow: Math.max(0, dmg - before),
  };
}

/** Full bars stay full. Otherwise keep the same missing HP, never below 0. */
export function suggestMigratedCurrent(oldCurrent: number, oldMax: number, newMax: number) {
  const current = Math.max(0, Math.round(oldCurrent));
  const previous = Math.max(0, Math.round(oldMax));
  const next = Math.max(0, Math.round(newMax));
  if (previous <= 0 || current >= previous) return next;
  return Math.max(0, Math.min(next, next - (previous - current)));
}

export type HpMigrationPreview = {
  id: string;
  name: string;
  rules: "old" | "new";
  body: number;
  oldMax: number;
  oldCurrent: number;
  newMax: number;
  suggestedCurrent: number;
  oldParts: BodyParts | null;
  newPartMax: BodyParts;
  note: string;
};

export function previewHpMigration(character: Character): HpMigrationPreview {
  const body = baseBodyValue(character);
  const newMax = totalHpFromBody(body);
  const newPartMax = partMaxFromBody(body);
  const oldMax = Math.max(0, Math.round(character.hp?.max ?? 0));
  const oldCurrent = Math.max(0, Math.round(character.hp?.current ?? 0));
  const already = character.vitalsFormula === HP_RULES_BATCH1;
  const oldParts = character.parts ? { ...character.parts } : null;
  return {
    id: character.tabId,
    name: character.name || character.tabId,
    rules: already ? "new" : "old",
    body,
    oldMax,
    oldCurrent,
    newMax,
    suggestedCurrent: already ? oldCurrent : suggestMigratedCurrent(oldCurrent, oldMax, newMax),
    oldParts,
    newPartMax,
    note: already
      ? "已是新公式。這列只對照，不會再改。"
      : "尚未寫入。建議保留已損失的總生命；原本滿血就維持滿血。部位若原本沒有紀錄，不推測現值。",
  };
}
