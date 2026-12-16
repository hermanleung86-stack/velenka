import { ATTR_NAMES, assignmentFits, baseAttributeValue, type AttrName } from "./hp-rules.ts";
import { starterGear } from "./gear.ts";
import { emptyStressBreaks } from "./stress-break.ts";
import type { AttributeBlock, Character } from "./types.ts";
import { emptyMarks, sealBatch1Vitals } from "./vitals.ts";

/** One-time citizen rebuild. Missing or any other value means the card is still on the old file. */
export const CORE_REBUILD = 1;

export const REBUILD_STEPS = ["attrs", "skill1", "weak"] as const;

export type RebuildAnswers = {
  scores: Partial<Record<AttrName, number>>;
  skill1: string;
  skill2: string;
  weak: string;
  at?: number;
};

export function needsCoreRebuild(character: { tabId?: string; coreRebuild?: number } | null | undefined) {
  if (!character) return false;
  if (String(character.tabId ?? "").startsWith("sheetlab-")) return false;
  return character.coreRebuild !== CORE_REBUILD;
}

export function lockedIdentity(character: Character) {
  const occ = `${character.occupation ?? ""} ${character.affiliation ?? ""}`;
  let series = "";
  if (/學生|學院/.test(occ)) series = "術士學生";
  else if (/執法|特殊部隊/.test(occ)) series = "執法隊";
  else if (/邊防|小隊長/.test(occ)) series = "邊防軍";
  else if (/靈探|黑貓/.test(occ)) series = "靈探";
  const tags = (character.tags ?? []).join(" ");
  const rawElement = String(character.elementName ?? "").trim();
  const element = rawElement === "無" ? "" : rawElement;
  const spells = (character.spells ?? []).some((row) => String(row?.name ?? "").trim());
  const ordinary = /普通人/.test(tags);
  const caster: "是" | "不是" =
    !ordinary && (series === "術士學生" || Boolean(element) || spells || /術士/.test(tags)) ? "是" : "不是";
  return {
    series: series || String(character.affiliation || character.occupation || "未記錄"),
    caster,
    element,
  };
}

export function priorAttrLine(character: Character) {
  return ATTR_NAMES.map((name) => {
    const row = (character.attributes ?? []).find((item) => item.skillName?.trim() === name || item.name?.trim() === name);
    return `${name} ${baseAttributeValue(row)}`;
  }).join("、");
}

export function rebuildBrief(character: Character) {
  const identity = lockedIdentity(character);
  return {
    tabId: character.tabId,
    series: identity.series,
    caster: identity.caster,
    element: identity.element,
    priorAttrs: priorAttrLine(character),
  };
}

function withScores(character: Character, scores: Partial<Record<AttrName, number>>): AttributeBlock[] {
  const existing = character.attributes ?? [];
  return ATTR_NAMES.map((name) => {
    const row = existing.find((item) => item.skillName?.trim() === name || item.name?.trim() === name);
    const value = Math.round(Number(scores[name]));
    return {
      name: row?.name || name,
      value,
      skillName: name,
      skillValue: value,
      specialties: row?.specialties?.length ? row.specialties : [],
    };
  });
}

/** Builds the rebuilt card. Does not write. Refuses a card that is already marked done. */
export function applyCoreRebuild(character: Character, input: RebuildAnswers): Character {
  if (character.coreRebuild === CORE_REBUILD) throw new Error("這張角色已經重整過");
  const mage = lockedIdentity(character).caster === "是";
  if (!assignmentFits(input.scores, mage)) throw new Error(mage ? "術士要剛好用完 4、3、3、2、2、1" : "普通人要剛好用完 5、4、3、3、2、1");
  const skill1 = input.skill1.trim();
  const skill2 = input.skill2.trim();
  const weak = input.weak.trim();
  if (!skill1 || !skill2 || skill1 === skill2) throw new Error("請選擇兩個不同的強項");
  if (!weak || weak === skill1 || weak === skill2) throw new Error("弱點不能和強項相同");
  const drafted: Character = {
    ...character,
    attributes: withScores(character, input.scores),
    specialties: [
      { label: "專長1", value: skill1 },
      { label: "專長2", value: skill2 },
    ],
    weakness: { name: weak, effect: "-3" },
    weakList: [],
    weapons: [],
    armors: [],
    armor: 0,
    gear: starterGear(),
    hp: { current: 0, max: 0, label: "生命" },
    energy: { current: 0, max: 0, label: "能量" },
    stress: { current: 0, max: 0, label: "壓力" },
    parts: undefined,
    partMarks: emptyMarks(),
    downed: false,
    nameBlood: false,
    stressTemp: 0,
    stressBreaks: emptyStressBreaks(),
    hpMigration: undefined,
    vitalsFormula: 3,
    downtime: character.downtime ? { ...character.downtime, wounds: [] } : character.downtime,
  };
  const sealed = sealBatch1Vitals(drafted);
  return {
    ...sealed,
    hp: { ...sealed.hp, current: sealed.hp.max },
    energy: { ...sealed.energy, current: sealed.energy.max },
    stress: { ...sealed.stress, current: 0 },
    downed: false,
    coreRebuild: CORE_REBUILD,
    coreRebuildAt: input.at ?? Date.now(),
  };
}
