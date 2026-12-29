import type { BodyParts, Character } from "./types.ts";
import { baseBodyValue, clampPartsToCaps, HP_MIGRATION_VERSION, HP_RULES_BATCH1, partMaxFromBody, totalHpFromBody } from "./hp-rules.ts";

export const VITALS_FORMULA = 2;

export const PART_IDS = ["head", "torso", "lhand", "rhand", "lfoot", "rfoot"] as const;

export const PART_LABEL: Record<(typeof PART_IDS)[number], string> = {
  head: "頭",
  torso: "軀幹",
  lhand: "左手",
  rhand: "右手",
  lfoot: "左腳",
  rfoot: "右腳",
};

function attrValue(character: Character, skill: string): number | null {
  const row = character.attributes?.find((item) => item.skillName.trim() === skill);
  if (!row) return null;
  const value = Math.round(Number(row.value));
  return Number.isFinite(value) ? value : null;
}

function skillNumber(row: { skillValue: number; value: number }) {
  const raw = Math.round(Number(row.skillValue));
  if (Number.isFinite(raw)) return Math.max(0, raw);
  const value = Math.round(Number(row.value));
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function isGuardSkill(name: string) {
  const key = name.trim().replace(/[／]/g, "/").replace(/\s+/g, "");
  return key === "防禦/承受" || key === "耐力/承受";
}

function guardAdjust(character: Character) {
  if ((character.specialties ?? []).some((item) => isGuardSkill(item.value))) return 3;
  const weak = [character.weakness?.name, ...(character.weakList ?? [])].filter(Boolean) as string[];
  if (weak.some((name) => isGuardSkill(name))) return -3;
  return 0;
}

/** 體術技能值。不算傷勢，避免和部位血量互相循環。 */
export function bodySkillValue(character: Character) {
  const row = character.attributes?.find((item) => item.skillName.trim() === "體術" || item.name.trim() === "體術");
  return row ? skillNumber(row) : 0;
}

/** 防禦/承受。跟所屬技能的數值，專長 +3、弱點 −3。沒有這條就是 0。 */
export function guardSkillValue(character: Character) {
  const rows = character.attributes ?? [];
  const row =
    rows.find((item) => (item.skillName.trim() === "體術" || item.name.trim() === "體術") && item.specialties.some(isGuardSkill)) ??
    rows.find((item) => item.specialties.some(isGuardSkill));
  if (!row) return 0;
  return Math.max(0, skillNumber(row) + guardAdjust(character));
}

function bar(
  current: number,
  oldMax: number,
  nextMax: number,
  label: string,
  emptyStartsAtZero = false,
): Character["hp"] {
  const max = Math.max(0, Math.round(nextMax));
  const unset = Math.round(oldMax) <= 0 && Math.round(current) <= 0;
  if (unset && emptyStartsAtZero) return { current: 0, max, label };
  const wasFull = Math.round(current) >= Math.round(oldMax);
  const next = wasFull ? max : Math.min(Math.max(0, Math.round(current)), max);
  return { current: next, max, label };
}

/** Legacy: HP = 4 + 靈巧. Batch 1 (vitalsFormula 3): HP = 6 + base 體術. Energy stays 3+感知. Stress is 2+精神, and the card ceiling is 5. */
export function applyFormulaVitals(character: Character): Character {
  const dex = attrValue(character, "靈巧");
  const sense = attrValue(character, "感知");
  const spirit = attrValue(character, "精神");
  const batch1 = character.vitalsFormula === HP_RULES_BATCH1;
  const hp = bar(
    character.hp?.current ?? 0,
    character.hp?.max ?? 0,
    batch1 ? totalHpFromBody(baseBodyValue(character)) : dex == null ? (character.hp?.max ?? 0) : 4 + dex,
    "生命",
  );
  const energy = bar(
    character.energy?.current ?? 0,
    character.energy?.max ?? 0,
    sense == null ? (character.energy?.max ?? 0) : 3 + sense,
    "能量",
  );
  const stress = bar(
    character.stress?.current ?? 0,
    character.stress?.max ?? 0,
    spirit == null ? (character.stress?.max ?? 0) : Math.min(5, 2 + spirit),
    "壓力",
    true,
  );
  const next: Character = {
    ...character,
    hp,
    energy,
    stress,
    nativeEnergyMax: energy.max,
    nativeStressMax: stress.max,
    vitalsFormula: batch1 ? HP_RULES_BATCH1 : VITALS_FORMULA,
  };
  if (batch1) {
    const caps = partMaxFromBody(baseBodyValue(character));
    next.parts = character.parts ? clampPartsToCaps(character.parts, caps) : caps;
    next.downed = hp.current <= 0;
  } else if (character.parts) next.parts = alignParts(character.parts, hp.current, hp.max);
  return next;
}

/** New characters only. Callers must not use this while reading an old card. */
export function sealBatch1Vitals(character: Character): Character {
  const next = applyFormulaVitals({ ...character, vitalsFormula: HP_RULES_BATCH1 });
  if (next.hpMigration?.version === HP_MIGRATION_VERSION) return next;
  return {
    ...next,
    hpMigration: {
      version: HP_MIGRATION_VERSION,
      rules: HP_RULES_BATCH1,
      status: "created",
      oldMax: null,
      oldCurrent: null,
      newMax: next.hp.max,
      suggestedCurrent: next.hp.current,
    },
  };
}

export type PartMark = "ok" | "hurt" | "crippled";
export type PartMarks = Record<(typeof PART_IDS)[number], PartMark>;

export function emptyMarks(): PartMarks {
  return { head: "ok", torso: "ok", lhand: "ok", rhand: "ok", lfoot: "ok", rfoot: "ok" };
}

export function normalizeMarks(raw: unknown): PartMarks {
  const row = (raw ?? {}) as Partial<PartMarks>;
  const marks = emptyMarks();
  for (const id of PART_IDS) {
    marks[id] = row[id] === "hurt" || row[id] === "crippled" ? row[id] : "ok";
  }
  return marks;
}

export function emptyParts(): BodyParts {
  return { head: 0, torso: 0, lhand: 0, rhand: 0, lfoot: 0, rfoot: 0 };
}

export type PartSlot = { normal: number; yellow: number };
export type PartHpBase = Record<(typeof PART_IDS)[number], PartSlot>;
export type PartRates = { bodyPercent: number; guardPercent: number };

export const SPLIT_ORDER = ["torso", "head", "lhand", "rhand", "lfoot", "rfoot"] as const;

export function defaultPartBase(): PartHpBase {
  return {
    head: { normal: 1, yellow: 0 },
    torso: { normal: 1, yellow: 0 },
    lhand: { normal: 1, yellow: 0 },
    rhand: { normal: 1, yellow: 0 },
    lfoot: { normal: 1, yellow: 0 },
    rfoot: { normal: 1, yellow: 0 },
  };
}

export function defaultPartRates(): PartRates {
  return { bodyPercent: 0, guardPercent: 0 };
}

function slotNum(value: unknown) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(30, n));
}

function rateNum(value: unknown) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(300, n));
}

export function normalizePartBase(raw: unknown): PartHpBase {
  const base = defaultPartBase();
  const row = (raw ?? {}) as Partial<Record<(typeof PART_IDS)[number], Partial<PartSlot>>>;
  for (const id of PART_IDS) {
    const slot = row[id] ?? {};
    base[id] = {
      normal: slotNum(slot.normal ?? base[id].normal),
      yellow: slotNum(slot.yellow ?? base[id].yellow),
    };
  }
  return base;
}

export function normalizePartRates(raw: unknown): PartRates {
  const row = (raw ?? {}) as Partial<PartRates>;
  return {
    bodyPercent: rateNum(row.bodyPercent),
    guardPercent: rateNum(row.guardPercent),
  };
}

let partBase = defaultPartBase();
let partRates = defaultPartRates();
let formulaOn = false;

export function setPartBase(raw: unknown) {
  partBase = normalizePartBase(raw);
}

export function currentPartBase() {
  return partBase;
}

export function setPartRates(raw: unknown) {
  partRates = normalizePartRates(raw);
}

export function currentPartRates() {
  return partRates;
}

export function setPartFormula(on: boolean) {
  formulaOn = on;
}

export function statPartBonus(stat: number, percent: number) {
  return Math.floor((Math.max(0, Math.round(stat)) * Math.max(0, Math.round(percent))) / 100);
}

/** 部位上限 = 底數 + 向下取整(體術 × 百分比) + 向下取整(防禦/承受 × 比率)。 */
export function partCaps(
  body: number,
  guard: number,
  base: PartHpBase = partBase,
  rates: PartRates = partRates,
): BodyParts {
  const extra = statPartBonus(body, rates.bodyPercent) + statPartBonus(guard, rates.guardPercent);
  const parts = emptyParts();
  for (const id of PART_IDS) parts[id] = Math.max(0, base[id].normal) + extra;
  return parts;
}

export function partsForCharacter(character: Character, opts?: { heal?: boolean }) {
  const caps = partCaps(bodySkillValue(character), guardSkillValue(character));
  const max = sumParts(caps);
  const oldMax = Math.max(0, Math.round(character.hp?.max ?? 0));
  const oldCur = Math.max(0, Math.round(character.hp?.current ?? 0));
  const wasFull = oldMax > 0 && oldCur >= oldMax;
  const current = opts?.heal || wasFull ? max : Math.min(oldCur, max);
  const parts = alignToCaps(opts?.heal ? undefined : character.parts, current, caps);
  return { caps, parts, max, current: sumParts(parts) };
}

/** Fill the pool in order: torso, head, then hands and feet. Each part takes its normal base first. */
export function partMaxes(max: number, base: PartHpBase = partBase): BodyParts {
  const total = Math.max(0, Math.round(max));
  const parts = emptyParts();
  let left = total;
  for (const id of SPLIT_ORDER) {
    const give = Math.min(Math.max(0, base[id].normal), left);
    parts[id] = give;
    left -= give;
  }
  let i = 0;
  while (left > 0 && i < total + SPLIT_ORDER.length) {
    parts[SPLIT_ORDER[i % SPLIT_ORDER.length]] += 1;
    left -= 1;
    i += 1;
  }
  return parts;
}

export function markForPart(id: (typeof PART_IDS)[number], value: number, cap: number, base: PartHpBase = partBase): PartMark {
  if (cap <= 0) return "ok";
  if (value <= 0) return "crippled";
  const yellow = Math.max(0, Math.round(base[id].yellow));
  if (yellow > 0 && value <= yellow) return "hurt";
  return "ok";
}

export function sumParts(parts: BodyParts) {
  return PART_IDS.reduce((sum, id) => sum + Math.max(0, Math.round(parts[id] || 0)), 0);
}

export function fillParts(current: number, caps: BodyParts): BodyParts {
  const parts = emptyParts();
  let left = Math.max(0, Math.round(current));
  for (const id of SPLIT_ORDER) {
    const take = Math.min(Math.max(0, caps[id]), left);
    parts[id] = take;
    left -= take;
  }
  return parts;
}

export function normalizeParts(raw: unknown): BodyParts | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Partial<BodyParts>;
  const parts = emptyParts();
  for (const id of PART_IDS) {
    const n = Math.round(Number(row[id]));
    parts[id] = Number.isFinite(n) ? Math.max(0, n) : 0;
  }
  return parts;
}

export function alignParts(stored: BodyParts | undefined, current: number, max: number): BodyParts {
  const caps = partMaxes(max);
  if (!stored) return fillParts(Math.min(current, max), caps);
  const clamped = emptyParts();
  for (const id of PART_IDS) clamped[id] = Math.min(caps[id], Math.max(0, Math.round(stored[id] || 0)));
  if (sumParts(clamped) === Math.max(0, Math.round(current))) return clamped;
  return fillParts(Math.min(Math.max(0, current), Math.max(0, max)), caps);
}

export function alignToCaps(stored: BodyParts | undefined, current: number, caps: BodyParts): BodyParts {
  const room = sumParts(caps);
  const goal = Math.min(Math.max(0, Math.round(current)), room);
  if (!stored) return fillParts(goal, caps);
  const clamped = emptyParts();
  for (const id of PART_IDS) clamped[id] = Math.min(caps[id], Math.max(0, Math.round(stored[id] || 0)));
  if (sumParts(clamped) === goal) return clamped;
  return fillParts(goal, caps);
}

export function marksForCaps(parts: BodyParts, caps: BodyParts): PartMarks {
  const marks = emptyMarks();
  for (const id of PART_IDS) marks[id] = markForPart(id, parts[id], caps[id]);
  return marks;
}

/** Yellow and red follow the live part HP, not a stored flag. */
export function resolvePartMarks(
  parts: BodyParts | undefined,
  current: number,
  max: number,
  stored?: Partial<PartMarks> | null,
  character?: Character,
): PartMarks {
  if (character?.vitalsFormula === HP_RULES_BATCH1) {
    const caps = partMaxFromBody(baseBodyValue(character));
    const shown = parts ? clampPartsToCaps(parts, caps) : caps;
    return marksForCaps(shown, caps);
  }
  if (formulaOn && character) {
    const caps = partCaps(bodySkillValue(character), guardSkillValue(character));
    return marksForCaps(alignToCaps(parts, current, caps), caps);
  }
  if (!parts) return normalizeMarks(stored);
  const shown = alignParts(parts, current, max);
  const caps = partMaxes(max);
  const marks = emptyMarks();
  for (const id of PART_IDS) marks[id] = markForPart(id, shown[id], caps[id]);
  return marks;
}

const DEBUFF_CAP = -4;

export type PartTune = {
  headHurtSense: number;
  headHurtSpirit: number;
  headHurtSocial: number;
  headHurtKnowledge: number;
  headRedSense: number;
  headRedSpirit: number;
  headRedSocial: number;
  headRedKnowledge: number;
  torsoHurtBody: number;
  torsoRedBody: number;
  torsoRedInit: number;
  handHurtDex: number;
  handRedDex: number;
  handCap: number;
  footHurtBody: number;
  footRedBody: number;
  footRedInit: number;
  footRedJump: number;
  bothFeetZero: boolean;
  cap: number;
};

export function defaultPartTune(): PartTune {
  return {
    headHurtSense: -1,
    headHurtSpirit: -1,
    headHurtSocial: -1,
    headHurtKnowledge: 0,
    headRedSense: -2,
    headRedSpirit: -2,
    headRedSocial: -2,
    headRedKnowledge: -1,
    torsoHurtBody: -1,
    torsoRedBody: -2,
    torsoRedInit: -2,
    handHurtDex: -1,
    handRedDex: -2,
    handCap: -3,
    footHurtBody: -1,
    footRedBody: -1,
    footRedInit: -1,
    footRedJump: -1,
    bothFeetZero: true,
    cap: -4,
  };
}

function tuneNum(value: unknown, fallback: number) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(-8, Math.min(0, n));
}

export function normalizePartTune(raw: unknown): PartTune {
  const base = defaultPartTune();
  const row = (raw ?? {}) as Partial<PartTune>;
  const next = { ...base };
  (Object.keys(base) as (keyof PartTune)[]).forEach((key) => {
    if (key === "bothFeetZero") {
      next.bothFeetZero = row.bothFeetZero == null ? base.bothFeetZero : Boolean(row.bothFeetZero);
      return;
    }
    if (key === "cap" || key === "handCap") {
      const n = Math.round(Number(row[key]));
      next[key] = Number.isFinite(n) ? Math.max(-8, Math.min(-1, n)) : base[key];
      return;
    }
    next[key] = tuneNum(row[key], base[key]);
  });
  return next;
}

let partTune = defaultPartTune();

export function setPartTune(raw: unknown) {
  partTune = normalizePartTune(raw);
}

export type PartDebuff = {
  體術: number;
  靈巧: number;
  感知: number;
  精神: number;
  社交: number;
  知識: number;
  initiative: number;
  jump: number;
  jumpZero: boolean;
};

function clampDebuff(value: number, floor = partTune.cap) {
  return Math.max(floor, Math.min(0, value));
}

/** Display-only wound modifiers. Yellow stays on the part. Red replaces it and cuts main stats. */
export function partDebuff(raw?: Partial<PartMarks> | null, tune: PartTune = partTune): PartDebuff {
  const marks = normalizeMarks(raw);
  const cap = tune.cap;
  let body = 0;
  let dex = 0;
  let sense = 0;
  let spirit = 0;
  let social = 0;
  let knowledge = 0;
  let initiative = 0;
  let jump = 0;
  if (marks.head === "crippled") {
    sense += tune.headRedSense;
    spirit += tune.headRedSpirit;
    social += tune.headRedSocial;
    knowledge += tune.headRedKnowledge;
  }
  if (marks.torso === "crippled") {
    body += tune.torsoRedBody;
    initiative += tune.torsoRedInit;
  }
  for (const id of ["lhand", "rhand"] as const) {
    if (marks[id] === "crippled") dex += tune.handRedDex;
  }
  dex = Math.max(tune.handCap, dex);
  let feetOut = 0;
  for (const id of ["lfoot", "rfoot"] as const) {
    if (marks[id] === "crippled") {
      body += tune.footRedBody;
      initiative += tune.footRedInit;
      jump += tune.footRedJump;
      feetOut += 1;
    }
  }
  return {
    體術: clampDebuff(body, cap),
    靈巧: clampDebuff(dex, cap),
    感知: clampDebuff(sense, cap),
    精神: clampDebuff(spirit, cap),
    社交: clampDebuff(social, cap),
    知識: clampDebuff(knowledge, cap),
    initiative: clampDebuff(initiative, cap),
    jump: feetOut >= 2 && tune.bothFeetZero ? 0 : clampDebuff(jump, cap),
    jumpZero: feetOut >= 2 && tune.bothFeetZero,
  };
}

const WOUND_SKILLS = ["體術", "靈巧", "感知", "精神", "社交", "知識"] as const;

export function woundSkillDelta(skill: string, raw?: Partial<PartMarks> | null) {
  const row = partDebuff(raw);
  for (const name of WOUND_SKILLS) {
    if (skill.includes(name)) return row[name];
  }
  return 0;
}

export function partLocalNotes(raw?: Partial<PartMarks> | null) {
  const marks = normalizeMarks(raw);
  const yellow: string[] = [];
  const red: string[] = [];
  for (const id of PART_IDS) {
    if (marks[id] === "hurt") yellow.push(`${PART_LABEL[id]}受傷`);
    if (marks[id] === "crippled") red.push(`${PART_LABEL[id]}不能用`);
  }
  return { yellow, red };
}

export function partDebuffLines(raw?: Partial<PartMarks> | null) {
  const row = partDebuff(raw);
  const lines: string[] = [];
  for (const name of WOUND_SKILLS) {
    if (row[name]) lines.push(`${name} −${Math.abs(row[name])}`);
  }
  if (row.initiative) lines.push(`先攻 −${Math.abs(row.initiative)}`);
  if (row.jumpZero) lines.push("跳躍 0");
  else if (row.jump) lines.push(`跳躍 −${Math.abs(row.jump)}`);
  return lines;
}
