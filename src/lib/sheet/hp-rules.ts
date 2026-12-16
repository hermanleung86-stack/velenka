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

/** Keep a new character's free assignment even if the live sheet script still ranks the top three. */
export function stampAttributeScores<T extends Character>(
  character: T,
  scores: Partial<Record<string, number>> | null | undefined,
): T {
  if (!scores || (!assignmentFits(scores, false) && !assignmentFits(scores, true))) return character;
  const attributes = (character.attributes ?? []).map((row) => {
    const label = `${row.skillName || ""} ${row.name || ""}`;
    const hit = ATTR_NAMES.find((name) => label.includes(name));
    if (!hit || !Number.isFinite(Number(scores[hit]))) return row;
    return { ...row, value: Math.round(Number(scores[hit])) };
  });
  return { ...character, attributes };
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

/** Attribute column. Not skill training, not armor Temp. HP and the skill header share this. */
export function baseAttributeValue(row: { value?: number; skillValue?: number } | null | undefined) {
  if (!row) return 0;
  const base = Math.round(Number(row.value));
  if (Number.isFinite(base) && base > 0) return base;
  const skill = Math.round(Number(row.skillValue));
  if ((!Number.isFinite(base) || base <= 0) && Number.isFinite(skill) && skill > 0) return skill;
  return Number.isFinite(base) ? Math.max(0, base) : 0;
}

/** Column C on the 體術 row. Ignores armor, wounds, and skillValue training. */
export function baseBodyValue(character: Character) {
  const row = (character.attributes ?? []).find((item) => item.skillName.trim() === "體術" || item.name.trim() === "體術");
  return baseAttributeValue(row);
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

/** Full bars stay full. Injured bars keep the same missing HP. Callers handle 0 and missing data. */
export function suggestMigratedCurrent(oldCurrent: number, oldMax: number, newMax: number) {
  const current = Math.max(0, Math.round(oldCurrent));
  const previous = Math.max(0, Math.round(oldMax));
  const next = Math.max(0, Math.round(newMax));
  if (current >= previous) return next;
  return Math.max(0, Math.min(next, next - (previous - current)));
}

/** Stamped on a card only when a migration is explicitly committed, or when a new card is sealed. */
export const HP_MIGRATION_VERSION = 1;

export type HpMigrationStatus =
  | "created"
  | "already"
  | "full"
  | "wounded"
  | "zero"
  | "dead"
  | "anomaly"
  | "gm-confirm";

export type HpMigrationRecord = {
  version: number;
  rules: number;
  status: Exclude<HpMigrationStatus, "already">;
  oldMax: number | null;
  oldCurrent: number | null;
  newMax: number;
  suggestedCurrent: number | null;
};

export type HpMigrationPreview = {
  id: string;
  name: string;
  rules: "old" | "new";
  body: number;
  oldMax: number | null;
  oldCurrent: number | null;
  newMax: number;
  suggestedCurrent: number | null;
  oldParts: BodyParts | null;
  newPartMax: BodyParts;
  status: HpMigrationStatus;
  version: number;
  dead: boolean;
  /** Always false from the preview. Committing is a separate call and is not wired to storage. */
  writable: false;
  note: string;
};

function hpPair(character: Character) {
  const hp = character.hp;
  if (!hp || typeof hp !== "object") return { current: null as number | null, max: null as number | null, missing: true };
  const current = Number(hp.current);
  const max = Number(hp.max);
  if (!Number.isFinite(current) || !Number.isFinite(max)) return { current: null, max: null, missing: true };
  return { current: Math.round(current), max: Math.round(max), missing: false };
}

/** In-play card. Keeps the stored injury, then clamps it to the batch-1 caps. Does not refill. */
export function clampLiveHp(character: Character): Character {
  const max = totalHpFromBody(baseBodyValue(character));
  const caps = partMaxFromBody(baseBodyValue(character));
  const current = Math.min(max, Math.max(0, Math.round(Number(character.hp?.current) || 0)));
  const parts = character.parts ? clampPartsToCaps(character.parts, caps) : undefined;
  const hpSame = character.hp?.current === current && character.hp?.max === max;
  const partsSame = JSON.stringify(character.parts ?? null) === JSON.stringify(parts ?? null);
  if (character.vitalsFormula === HP_RULES_BATCH1 && hpSame && partsSame) return character;
  return {
    ...character,
    vitalsFormula: HP_RULES_BATCH1,
    hp: { current, max, label: character.hp?.label || "生命" },
    parts,
    downed: current <= 0,
  };
}

export function readHpMigration(raw: unknown): HpMigrationRecord | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Partial<HpMigrationRecord>;
  if (row.version !== HP_MIGRATION_VERSION) return undefined;
  if (row.rules !== HP_RULES_BATCH1) return undefined;
  const status = row.status;
  if (status !== "created" && status !== "full" && status !== "wounded" && status !== "zero" && status !== "dead" && status !== "anomaly" && status !== "gm-confirm") {
    return undefined;
  }
  return {
    version: HP_MIGRATION_VERSION,
    rules: HP_RULES_BATCH1,
    status,
    oldMax: Number.isFinite(Number(row.oldMax)) ? Math.round(Number(row.oldMax)) : null,
    oldCurrent: Number.isFinite(Number(row.oldCurrent)) ? Math.round(Number(row.oldCurrent)) : null,
    newMax: Math.max(0, Math.round(Number(row.newMax) || 0)),
    suggestedCurrent: Number.isFinite(Number(row.suggestedCurrent)) ? Math.round(Number(row.suggestedCurrent)) : null,
  };
}

export function migrationRecorded(character: Character) {
  return character.vitalsFormula === HP_RULES_BATCH1 && character.hpMigration?.version === HP_MIGRATION_VERSION;
}

export function planHpMigration(character: Character, opts?: { dead?: boolean }): HpMigrationPreview {
  const dead = Boolean(opts?.dead);
  const body = baseBodyValue(character);
  const newMax = totalHpFromBody(body);
  const newPartMax = partMaxFromBody(body);
  const pair = hpPair(character);
  const oldParts = character.parts ? { ...character.parts } : null;
  const recorded = migrationRecorded(character);
  let status: HpMigrationStatus = "wounded";
  let suggested: number | null = null;
  let note = "";
  if (recorded) {
    status = "already";
    suggested = pair.current;
    note = "已有 HP 規則版本和遷移紀錄，不會再遷移一次。";
  } else if (dead) {
    status = "dead";
    suggested = pair.current;
    note = "已死亡。保留死亡狀態和現有生命，不會因遷移復活。沒有部位紀錄就不推測。這列沒有寫入。";
  } else if (pair.missing || pair.max == null || pair.max <= 0) {
    status = "anomaly";
    suggested = null;
    note = "舊最大生命是 0，或生命資料缺失。標成異常，交由 GM 處理。不推測部位現值。這列沒有寫入。";
  } else if ((pair.current ?? 0) <= 0) {
    status = "zero";
    suggested = 0;
    note = "原本生命是 0。遷移後維持 0，不會復活。沒有部位紀錄就不推測。這列沒有寫入。";
  } else if ((pair.current ?? 0) >= pair.max) {
    status = "full";
    suggested = newMax;
    note = "原本滿血。遷移後維持滿血。沒有部位紀錄就不推測現值。這列沒有寫入。";
  } else {
    const kept = newMax - (pair.max - (pair.current ?? 0));
    if (kept <= 0) {
      status = "gm-confirm";
      suggested = 0;
      note = "保留已損失生命會讓仍存活的角色變成 0。必須由 GM 確認後才可以套用。現在沒有寫入。";
    } else {
      status = "wounded";
      suggested = Math.min(newMax, kept);
      note = "保留已損失的總生命。沒有部位紀錄就不推測。這列沒有寫入。";
    }
  }
  if (!recorded && character.vitalsFormula === HP_RULES_BATCH1) {
    note = `已是新 HP 公式，但沒有遷移紀錄。不會自動補寫。${note}`;
  }
  return {
    id: character.tabId,
    name: character.name || character.tabId,
    rules: character.vitalsFormula === HP_RULES_BATCH1 ? "new" : "old",
    body,
    oldMax: pair.max,
    oldCurrent: pair.current,
    newMax,
    suggestedCurrent: suggested,
    oldParts,
    newPartMax,
    status,
    version: HP_MIGRATION_VERSION,
    dead,
    writable: false,
    note,
  };
}

/** Pure transform. Storage callers must not use this until a migration run is approved. */
export function commitHpMigration(
  character: Character,
  opts?: { dead?: boolean; gmConfirmZero?: boolean },
): { character: Character; plan: HpMigrationPreview; applied: boolean } {
  const plan = planHpMigration(character, { dead: opts?.dead });
  const needsConfirm = plan.status === "gm-confirm" && !opts?.gmConfirmZero;
  const blocked =
    plan.status === "already" ||
    plan.status === "dead" ||
    plan.status === "anomaly" ||
    needsConfirm ||
    plan.suggestedCurrent == null;
  if (blocked) return { character, plan, applied: false };
  const status = plan.status === "gm-confirm" ? "gm-confirm" : plan.status;
  const next: Character = {
    ...character,
    vitalsFormula: HP_RULES_BATCH1,
    hp: {
      current: plan.suggestedCurrent ?? 0,
      max: plan.newMax,
      label: character.hp?.label || "生命",
    },
    energy: character.energy,
    stress: character.stress,
    parts: character.parts ? { ...character.parts } : undefined,
    downed: plan.suggestedCurrent === 0 ? true : character.downed,
    hpMigration: {
      version: HP_MIGRATION_VERSION,
      rules: HP_RULES_BATCH1,
      status: status === "already" ? "created" : status,
      oldMax: plan.oldMax,
      oldCurrent: plan.oldCurrent,
      newMax: plan.newMax,
      suggestedCurrent: plan.suggestedCurrent,
    },
  };
  return { character: next, plan, applied: true };
}

export function previewHpMigration(character: Character, opts?: { dead?: boolean }): HpMigrationPreview {
  return planHpMigration(character, opts);
}
