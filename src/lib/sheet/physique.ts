export const PHYSIQUES = ["瘦弱", "偏瘦", "普通", "健壯", "微胖", "肥胖"] as const;
export type Physique = (typeof PHYSIQUES)[number];

const SHAPE: Record<Physique, string> = {
  瘦弱: "very slender build, narrow shoulders and a light frame, with an adult jaw and adult hands",
  偏瘦: "lean build, a little narrow through the torso",
  普通: "average adult build",
  健壯: "sturdy muscular build, broader shoulders and solid arms, not fat",
  微胖: "soft heavier build, a rounder torso, not a giant",
  肥胖: "heavy broad build, a wide torso and thicker limbs",
};

export function isPhysique(value: string): value is Physique {
  return (PHYSIQUES as readonly string[]).includes(value);
}

/** Map an old weight number or appearance note onto one of the six builds. */
export function toPhysique(raw: string | undefined, gender?: string, height?: string): Physique {
  const text = (raw ?? "").trim();
  if (isPhysique(text)) return text;
  const compact = text.replace(/\s+/g, "");
  if (/瘦削式肥胖|微胖|小胖|豐腴|健康肥/.test(compact)) return "微胖";
  if (/龐形|巨物|肥胖|高大肥|胖胖/.test(compact)) return "肥胖";
  if (/健壯|超健|健碩|强壯|強壯|大隻/.test(compact)) return "健壯";
  if (/瘦弱|矮瘦/.test(compact)) return "瘦弱";
  if (/偏瘦|辣妹/.test(compact) || compact === "瘦") return "偏瘦";
  if (/一般|均衡|靈活|標準|普通|高大/.test(compact)) return "普通";
  const kgMatch = compact.match(/(\d+(?:\.\d+)?)(?:kg|公斤)/i) ?? (compact.match(/^\d+(?:\.\d+)?$/) ? [compact, compact] : null);
  const kg = kgMatch ? Number(kgMatch[1]) : 0;
  if (kg >= 30 && kg <= 200) {
    const cm = Number(String(height ?? "").replace(/[^\d.]/g, ""));
    const metres = cm >= 100 && cm <= 230 ? cm / 100 : 0;
    const bmi = metres ? kg / (metres * metres) : 0;
    if (bmi) {
      if (bmi < 17) return "瘦弱";
      if (bmi < 18.5) return "偏瘦";
      if (bmi < 23) return "普通";
      if (bmi < 28) return "微胖";
      return "肥胖";
    }
    const female = /女/.test(gender ?? "");
    const bands = female ? [48, 55, 68, 85] : [55, 65, 80, 100];
    if (kg < bands[0]) return "瘦弱";
    if (kg < bands[1]) return "偏瘦";
    if (kg < bands[2]) return "普通";
    if (kg < bands[3]) return "微胖";
    return "肥胖";
  }
  return "普通";
}

export function physiqueShape(value: string | undefined) {
  return SHAPE[isPhysique(value ?? "") ? (value as Physique) : toPhysique(value)];
}
