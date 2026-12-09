import { armorRow, legacyGearAdvice, SHIELDS, weaponById } from "./gear.ts";
import {
  baseAttributeValue,
  baseBodyValue,
  commitHpMigration,
  partMaxFromBody,
  previewHpMigration,
  type HpMigrationPreview,
} from "./hp-rules.ts";
import { applySheetAction, cardInitiative, cardMovement, starterGear } from "./sheet-play.ts";
import type { Character } from "./types.ts";

export type GearChoice = {
  weapons?: { name: string; templateId: string }[];
  armorAp?: number | null;
  shield?: "small" | "medium" | "large" | null;
};

export type CombatMigrationPreview = HpMigrationPreview & {
  preserved: string;
  skills: { name: string; oldSkill: number; base: number }[];
  moveOld: number;
  moveNext: string;
  initiativeOld: number;
  initiativeNext: number | null;
  unmapped: { kind: "weapon" | "armor" | "item"; name: string; detail: string }[];
};

const PRESERVED = "保留基本屬性、強項、弱點、身份、金錢、圖片、術式、Energy、精神壓力和角色擁有權。";

function deskNote(plan: HpMigrationPreview) {
  let note = plan.note;
  if (plan.status === "full" || plan.status === "wounded" || plan.status === "zero") {
    note = note.replace("這列沒有寫入。", "勾選並按下遷移才會寫入。");
  } else if (plan.status === "gm-confirm") {
    note = note.replace("現在沒有寫入。", "勾選並確認總生命變成 0 才會寫入。");
  }
  return `${note} 六部位改為新上限，不沿用舊部位現值。舊武器、護甲和盾不自動對應。${PRESERVED}`;
}

export function previewCombatMigration(character: Character, gear?: GearChoice): CombatMigrationPreview {
  const plan = previewHpMigration(character);
  const sample = commitCombatMigration(character, { gmConfirmZero: true, gear, dead: plan.dead });
  const next = sample.applied ? sample.character : character;
  const advice = legacyGearAdvice(character);
  const unmapped = [
    ...advice.weapons.map((row) => ({ kind: "weapon" as const, name: row.name, detail: row.note })),
    ...advice.armors.map((row) => ({ kind: "armor" as const, name: row.name, detail: row.note })),
    ...(character.items ?? []).filter((name) => name?.trim()).map((name) => ({
      kind: "item" as const,
      name,
      detail: "舊道具保留。尺寸未確認，不放進新背包。",
    })),
  ];
  const move = cardMovement(next);
  return {
    ...plan,
    preserved: PRESERVED,
    skills: (character.attributes ?? []).map((attr) => ({
      name: String(attr.skillName || attr.name || ""),
      oldSkill: Math.round(Number(attr.skillValue) || 0),
      base: baseAttributeValue(attr),
    })),
    moveOld: Math.round(Number(character.move) || 0),
    moveNext: move.zone ? "1 Zone" : String(move.value),
    initiativeOld: Math.round(Number(character.initiative) || 0),
    initiativeNext: sample.applied ? cardInitiative(next, 0, 0).value : null,
    unmapped,
    note: deskNote(plan),
  };
}

export function commitCombatMigration(
  character: Character,
  opts?: { dead?: boolean; gmConfirmZero?: boolean; gear?: GearChoice },
) {
  const hp = commitHpMigration(character, opts);
  const gearNotes: string[] = [];
  if (!hp.applied) return { character, plan: hp.plan, applied: false as const, gearNotes };
  let next: Character = {
    ...hp.character,
    parts: partMaxFromBody(baseBodyValue(character)),
    gear: hp.character.gear ?? starterGear(),
    energy: character.energy,
    stress: character.stress,
    spells: character.spells,
    attributes: character.attributes,
    specialties: character.specialties,
    weakness: character.weakness,
    wealth: character.wealth,
    portrait: character.portrait,
    weapons: character.weapons,
    armors: character.armors,
    items: character.items,
    downtime: character.downtime,
  };
  if (opts?.gear && next.gear) next = applyGearChoices(next, character, opts.gear, gearNotes);
  return { character: next, plan: hp.plan, applied: true as const, gearNotes };
}

function applyGearChoices(next: Character, before: Character, choice: GearChoice, notes: string[]): Character {
  let current = next;
  const names = new Set((before.weapons ?? []).map((row) => row.name.trim()).filter(Boolean));
  for (const pick of choice.weapons ?? []) {
    const name = pick.name.trim();
    const templateId = pick.templateId.trim();
    if (!name || !templateId) continue;
    if (!names.has(name)) {
      notes.push(`${name} 不在這張角色的舊武器裡，沒有對應。`);
      continue;
    }
    const template = weaponById(templateId);
    if (!template || template.kind === "unarmed") {
      notes.push(`${name} 沒有指定已確認武器，沒有猜測。`);
      continue;
    }
    const result = applySheetAction(current, { kind: "hold", id: `migrate-hold-${templateId}`, templateId }, {});
    if ("error" in result) {
      notes.push(`${name}：${result.error}`);
      continue;
    }
    current = result.character;
    notes.push(`${name} → ${template.name}`);
  }
  if (choice.armorAp != null) {
    if (!armorRow(choice.armorAp)) notes.push("沒有這一級已確認護甲，沒有猜測。");
    else {
      const result = applySheetAction(current, { kind: "armor", id: `migrate-armor-${choice.armorAp}`, ap: choice.armorAp }, {});
      if ("error" in result) notes.push(result.error);
      else {
        current = result.character;
        notes.push(`護甲 AP${choice.armorAp}`);
      }
    }
  }
  if (choice.shield) {
    if (!SHIELDS[choice.shield]) notes.push("沒有這面盾，沒有猜測。");
    else {
      const result = applySheetAction(current, { kind: "shield", id: `migrate-shield-${choice.shield}`, size: choice.shield }, {});
      if ("error" in result) notes.push(result.error);
      else {
        current = result.character;
        notes.push(choice.shield === "small" ? "小盾" : choice.shield === "medium" ? "中盾" : "大盾");
      }
    }
  }
  return current;
}
