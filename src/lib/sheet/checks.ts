export const STANDARD_DCS = [5, 8, 10, 13, 15, 18, 20, 25, 30] as const;

export type DieMode = "normal" | "advantage" | "disadvantage";

export type ModLine = { source: string; value: number };

export function highestTraining(values: number[]) {
  const nums = values.map((value) => Math.round(Number(value))).filter((value) => Number.isFinite(value));
  if (nums.length === 0) return 0;
  return Math.max(...nums);
}

export function opposedSources(advantage: number, disadvantage: number) {
  const adv = Math.max(0, Math.round(advantage));
  const dis = Math.max(0, Math.round(disadvantage));
  const cancelled = Math.min(adv, dis);
  const net = adv - dis;
  const mode: DieMode = net > 0 ? "advantage" : net < 0 ? "disadvantage" : "normal";
  return { advantage: adv, disadvantage: dis, cancelled, mode };
}

export function clampDie(value: number) {
  const die = Math.round(Number(value));
  if (!Number.isFinite(die) || die < 1 || die > 20) return null;
  return die;
}

export function keptDie(mode: DieMode, first: number, second?: number) {
  const a = clampDie(first);
  const b = second == null ? a : clampDie(second);
  if (a == null || b == null) return null;
  if (mode === "advantage") return Math.max(a, b);
  if (mode === "disadvantage") return Math.min(a, b);
  return a;
}

export function checkTotal(input: {
  die: number;
  attribute: number;
  origin: number;
  trainings: number[];
  conditions: ModLine[];
  situation: ModLine[];
}) {
  const training = highestTraining(input.trainings);
  const lines: ModLine[] = [
    { source: "D20", value: input.die },
    { source: "屬性", value: Math.round(input.attribute) },
    { source: "Origin", value: Math.round(input.origin) },
    { source: "Training", value: training },
    ...input.conditions.map((row) => ({ source: row.source, value: Math.round(row.value) })),
    ...input.situation.map((row) => ({ source: row.source, value: Math.round(row.value) })),
  ];
  const total = lines.reduce((sum, row) => sum + row.value, 0);
  return { total, training, lines };
}

export type CheckBand = "excellent" | "success" | "mild" | "severe";

export function nonCombatBand(total: number, dc: number): CheckBand {
  if (total >= dc + 5) return "excellent";
  if (total >= dc) return "success";
  if (total >= dc - 4) return "mild";
  return "severe";
}

export const CHECK_BAND_LABEL: Record<CheckBand, string> = {
  excellent: "卓越成功",
  success: "成功",
  mild: "輕微失敗或代價",
  severe: "嚴重失敗",
};

export type AttackGrade = { hit: boolean; bonus: number; label: string };

/** Playtest baseline. Natural 20 and the DC+5 bonus do not stack. */
export function attackGrade(die: number, total: number, dc: number): AttackGrade {
  if (die === 1) return { hit: false, bonus: 0, label: "自然 1，自動失敗" };
  if (die === 20) return { hit: true, bonus: 2, label: "自然 20，自動命中，基礎傷害 +2" };
  if (total >= dc + 5) return { hit: true, bonus: 1, label: "達 DC+5，基礎傷害 +1" };
  if (total >= dc) return { hit: true, bonus: 0, label: "達 DC，正常基礎傷害" };
  return { hit: false, bonus: 0, label: "低於 DC，未命中" };
}

export type DodgeGrade = { dodged: boolean; bonus: number; label: string };

export function dodgeGrade(die: number, total: number, dc: number): DodgeGrade {
  if (die === 1) return { dodged: false, bonus: 2, label: "自然 1，自動受擊，基礎傷害 +2" };
  if (die === 20 || total >= dc) return { dodged: true, bonus: 0, label: "完全閃避" };
  if (total >= dc - 4) return { dodged: false, bonus: 0, label: "低於 DC 1–4，正常基礎傷害" };
  return { dodged: false, bonus: 1, label: "低於 DC 5 或以上，基礎傷害 +1" };
}
