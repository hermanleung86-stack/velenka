import { stripMarks } from "./parse.ts";
import type { Character } from "./types.ts";

export const STRENGTH_BONUS = 3;
export const WEAKNESS_PENALTY = -3;

export type SkillTone = "strong" | "weak" | "neutral";

export function skillKey(value: string): string {
  const key = stripMarks(value)
    .replace(/[／]/g, "/")
    .replace(/\s+/g, "");
  if (
    key === "危機感知" ||
    key === "危險感知" ||
    key === "危險/感知" ||
    key === "危機/預感" ||
    key === "危機/感知"
  ) {
    return "危險/預感";
  }
  if (key === "防禦/承受" || key === "耐力/承受") return "耐力/承受";
  return key.toLowerCase();
}

/** 危機感知、危險/感知 都當成 危險/預感，數值才跟同一條技能走。 */
export function skillLabel(value: string): string {
  const key = skillKey(value);
  if (key === "危險/預感") return "危險/預感";
  if (key === "耐力/承受") return "耐力/承受";
  return value;
}

export function sameSkill(a: string, b: string): boolean {
  const ka = skillKey(a);
  const kb = skillKey(b);
  return ka.length > 0 && ka === kb;
}

export function strengthNames(character: Character): string[] {
  return character.specialties.map((s) => s.value).filter(Boolean);
}

export function weaknessNames(character: Character): string[] {
  const first = character.weakness?.name?.trim() ? [character.weakness.name.trim()] : [];
  const rest = (character.weakList ?? []).map((name) => name.trim()).filter(Boolean);
  return [...first, ...rest];
}

export function packWeakness(names: string[]): Pick<Character, "weakness" | "weakList"> {
  const list = names.map((name) => name.trim()).filter(Boolean);
  return {
    weakness: list[0] ? { name: list[0], effect: String(WEAKNESS_PENALTY) } : null,
    weakList: list.slice(1),
  };
}

export function weaknessName(character: Character): string | null {
  return weaknessNames(character)[0] ?? null;
}

export function skillTone(
  skill: string,
  character: Character,
): SkillTone {
  if (weaknessNames(character).some((name) => sameSkill(skill, name))) return "weak";
  if (strengthNames(character).some((s) => sameSkill(skill, s))) return "strong";
  return "neutral";
}

export function skillTotal(base: number, tone: SkillTone): number {
  if (tone === "strong") return base + STRENGTH_BONUS;
  if (tone === "weak") return base + WEAKNESS_PENALTY;
  return base;
}

export function formatMod(tone: SkillTone): string {
  if (tone === "strong") return `+${STRENGTH_BONUS}`;
  if (tone === "weak") return `−${Math.abs(WEAKNESS_PENALTY)}`;
  return "";
}

export function cycleSkillTone(
  character: Character,
  skill: string,
): Character {
  const tone = skillTone(skill, character);
  const label = stripMarks(skill);
  if (tone === "neutral") {
    const next = character.specialties.filter((s) => !sameSkill(s.value, skill));
    if (next.length >= 3) next.pop();
    next.push({ label: `專長${next.length + 1}`, value: label });
    const kept = weaknessNames(character).filter((name) => !sameSkill(name, skill));
    return {
      ...character,
      specialties: next.map((s, i) => ({ ...s, label: `專長${i + 1}` })),
      ...packWeakness(kept),
    };
  }
  if (tone === "strong") {
    const kept = [...weaknessNames(character).filter((name) => !sameSkill(name, skill)), label];
    return {
      ...character,
      specialties: character.specialties
        .filter((s) => !sameSkill(s.value, skill))
        .map((s, i) => ({ ...s, label: `專長${i + 1}` })),
      ...packWeakness(kept),
    };
  }
  return {
    ...character,
    ...packWeakness(weaknessNames(character).filter((name) => !sameSkill(name, skill))),
  };
}
