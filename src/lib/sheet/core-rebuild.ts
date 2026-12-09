import { applyLifeDefaults } from "./character-draft.ts";
import { emptyLoadout } from "./gear.ts";
import { ATTR_NAMES, assignmentFits, baseAttributeValue, type AttrName } from "./hp-rules.ts";
import { ensureCharacter } from "./parse.ts";
import { starterGear } from "./sheet-play.ts";
import { emptyStressBreaks } from "./stress-break.ts";
import type { AttributeBlock, Character } from "./types.ts";
import { emptyMarks, sealBatch1Vitals } from "./vitals.ts";

/** One-time citizen rebuild. Missing or any other value means the card is still on the old file. */
export const CORE_REBUILD = 1;

const JOB: Record<string, string> = {
  術士學生: "學生",
  靈探: "靈探",
  執法隊: "特殊部隊",
  邊防軍: "小隊長",
};

const ORG: Record<string, string> = {
  術士學生: "術士學院",
  靈探: "黑貓偵探社",
  執法隊: "執法隊",
  邊防軍: "邊防軍",
};

export type RebuildAnswers = {
  name: string;
  gender: string;
  height: string;
  physique: string;
  origin: string;
  alignment: string;
  legality: string;
  bio: string;
  traits: string[];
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
  const element = String(character.elementName ?? "").trim();
  const spells = (character.spells ?? []).some((row) => String(row?.name ?? "").trim());
  const ordinary = /普通人/.test(tags) && !element && !spells;
  const caster: "是" | "不是" =
    series === "術士學生" || (!ordinary && (Boolean(element) || spells || /術士/.test(tags))) ? "是" : "不是";
  return {
    series: series || String(character.affiliation || character.occupation || "未記錄"),
    caster,
    element,
    known: Boolean(series),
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
    name: character.name || "",
    series: identity.series,
    caster: identity.caster,
    element: identity.element,
    priorAttrs: priorAttrLine(character),
  };
}

function heightCm(raw: string) {
  const text = raw.trim().toLowerCase().replace(/cm$/i, "").trim();
  const chi = text.match(/^(\d+)\s*尺\s*(\d+)?\s*寸?$/);
  if (chi) return Math.round(Number(chi[1]) * (100 / 3) + Number(chi[2] ?? 0) * (10 / 3));
  if (/^\d{2,3}$/.test(text)) return Number(text);
  return null;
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
export function applyCoreRebuild(raw: Character, input: RebuildAnswers): Character {
  if (raw.coreRebuild === CORE_REBUILD) throw new Error("這張角色已經重整過");
  const character = ensureCharacter(raw);
  const identity = lockedIdentity(character);
  const mage = identity.caster === "是";
  const name = input.name.trim();
  if (!name) throw new Error("請輸入名字");
  const cm = heightCm(input.height);
  if (cm == null || cm < 135 || cm > 210) throw new Error("身高要在 135 到 210 厘米之間");
  if (input.gender !== "男" && input.gender !== "女") throw new Error("請選擇性別");
  if (!assignmentFits(input.scores, mage)) throw new Error(mage ? "術士要剛好用完 4、3、3、2、2、1" : "普通人要剛好用完 5、4、3、3、2、1");
  const skill1 = input.skill1.trim();
  const skill2 = input.skill2.trim();
  const weak = input.weak.trim();
  if (!skill1 || !skill2 || skill1 === skill2) throw new Error("請選擇兩個不同的強項");
  if (!weak || weak === skill1 || weak === skill2) throw new Error("弱點不能和強項相同");
  const traits = input.traits.map((item) => item.trim()).filter(Boolean).slice(0, 4);
  const life = applyLifeDefaults({
    sheetName: character.tabId,
    name,
    gender: input.gender,
    age: "",
    height: `${cm}cm`,
    physique: input.physique.trim(),
    origin: input.origin.trim(),
    alignment: input.alignment.trim(),
    legality: input.legality.trim(),
    occupation: identity.known ? JOB[identity.series] || character.occupation : character.occupation,
    affiliation: identity.known ? ORG[identity.series] || character.affiliation : character.affiliation,
    wealth: "",
    bio: input.bio.trim(),
    traits,
    attributes: [...ATTR_NAMES],
    attributeScores: input.scores,
    bestSkills: [skill1, skill2],
    worstSkill: weak,
  });
  const drafted: Character = {
    ...character,
    tabId: character.tabId,
    name: life.name,
    gender: life.gender,
    age: life.age,
    height: life.height,
    physique: life.physique,
    origin: life.origin,
    alignment: life.alignment,
    legality: life.legality,
    occupation: life.occupation,
    affiliation: life.affiliation,
    wealth: life.wealth,
    bio: life.bio,
    traits: life.traits,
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
    gear: starterGear() ?? emptyLoadout(),
    hp: { current: 0, max: 0, label: "生命" },
    energy: { current: 0, max: 0, label: "能量" },
    stress: { current: 0, max: 0, label: "壓力" },
    parts: undefined,
    partMarks: emptyMarks(),
    downed: false,
    nameBlood: false,
    stressTemp: 0,
    stressBreaks: emptyStressBreaks(),
    vitalsFormula: 3,
    spells: character.spells,
    cantrips: character.cantrips,
    elementName: character.elementName,
    elementIcon: character.elementIcon,
    elementProficiency: character.elementProficiency,
    portrait: character.portrait,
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
