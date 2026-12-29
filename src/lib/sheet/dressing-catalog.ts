export const DRESS_PARTS = [
  { id: "top", label: "上衣", prompt: "Outfit top" },
  { id: "bottom", label: "下身", prompt: "Bottom" },
  { id: "shoes", label: "鞋", prompt: "Shoes" },
  { id: "accessory", label: "飾物", prompt: "Accessory" },
  { id: "hair", label: "髮型", prompt: "Hairstyle" },
  { id: "expression", label: "表情", prompt: "Expression" },
  { id: "pose", label: "姿勢", prompt: "Pose" },
] as const;

export type DressPartId = (typeof DRESS_PARTS)[number]["id"];
export type DressPick = Record<DressPartId, string>;

export const DRESS_NONE = "不選";

export const DRESS_OPTIONS: Record<DressPartId, readonly string[]> = {
  top: [DRESS_NONE, "白襯衫", "黑高領", "學院制服", "工裝上衣", "針織背心", "立領短外套", "無袖背心", "長風衣"],
  bottom: [DRESS_NONE, "長褲", "西褲", "工裝褲", "寬褲", "短褲", "長裙", "百褶裙", "過膝裙"],
  shoes: [DRESS_NONE, "牛津鞋", "樂福鞋", "布鞋", "短靴", "長靴", "軍靴", "涼鞋", "運動鞋"],
  accessory: [DRESS_NONE, "無飾物", "細項鍊", "耳飾", "手套", "圍巾", "眼鏡", "腰包", "臂章"],
  hair: [DRESS_NONE, "原髮", "短髮", "側分", "寸頭", "長髮", "馬尾", "低髻", "雙麻花"],
  expression: [DRESS_NONE, "平靜", "微笑", "嚴肅", "皺眉", "疲憊", "警覺", "慌張", "得意"],
  pose: [DRESS_NONE, "站立", "抱臂", "行走", "側身", "蹲下", "施法", "鞠躬", "招手"],
};

export const DRESS_DAILY_CAP = 8;

export function emptyPick(): DressPick {
  return {
    top: DRESS_NONE,
    bottom: DRESS_NONE,
    shoes: DRESS_NONE,
    accessory: DRESS_NONE,
    hair: DRESS_NONE,
    expression: DRESS_NONE,
    pose: DRESS_NONE,
  };
}

export function isDressNone(value: string) {
  return !value || value === DRESS_NONE;
}

const SUITS: Record<string, string> = {
  聖誕套裝:
    "Replace the whole costume with one Christmas outfit: a red coat with white fur trim, a Santa hat, a red-and-green scarf, gold bells, and a small gift box. Festive, not horror.",
  變態聖誕套裝:
    "Replace the whole costume with one twisted Christmas outfit: tattered dark-red Christmas clothes, a crooked Santa hat, black bell ornaments, and a crushed gift box. Eerie, not sexual.",
  宴會禮服:
    "Replace the whole costume with one banquet outfit: a burgundy evening gown with a long skirt if the reference reads female, or a formal dark suit if the reference reads male, with dress shoes and no casual jacket over it.",
  調查工裝:
    "Replace the whole costume with one investigator outfit: a brown leather jacket, sturdy work trousers, boots, and a leather waist bag. Practical field clothes.",
};

export function dressPrompt(pick: DressPick) {
  const suit = SUITS[pick.top];
  if (suit) {
    const extras = (["hair", "expression", "pose"] as const)
      .filter((id) => !isDressNone(pick[id]))
      .map((id) => {
        const part = DRESS_PARTS.find((row) => row.id === id);
        return `${part?.prompt ?? id}: ${pick[id]}`;
      });
    return [
      "Use the supplied character reference as the identity anchor. Generate the exact same character: same face, age, body proportions, skin tone, eye colour and signature features. Match the reference picture's illustration quality exactly: same painterly finish, same sharpness, same lighting and the same level of detail. Do not simplify, do not switch to a cartoon, a photo, or a lower-detail style.",
      suit,
      extras.length
        ? extras.join("; ")
        : "Keep the original hairstyle, expression and pose from the reference.",
      "Semi-realistic Japanese Noir, premium RPG key-art refinement, painterly shading, clean silhouette.",
      "Full body standee, the same framing as the reference. The figure fills the frame: top of the head near the top edge, feet touching the bottom edge, no large empty margin, do not zoom out, do not make the character smaller. Head about one seventh of the body height. Background is one flat solid magenta #FF00FF, every pixel the same colour. No buildings, no street, no sky, no ground, no shadow, no props. Do not copy the reference background. No text, no watermark, no extra limbs, no white fringe, no sticker outline. Natural joints and garment joins.",
    ].join(" ");
  }
  const chosen = DRESS_PARTS.filter((part) => !isDressNone(pick[part.id]));
  const keep = DRESS_PARTS.filter((part) => isDressNone(pick[part.id]));
  const changes = chosen.length
    ? chosen.map((part) => `${part.prompt}: ${pick[part.id]}`).join("; ")
    : "No clothing or pose changes.";
  const untouched = keep.length
    ? `Keep the original ${keep.map((part) => part.prompt.toLowerCase()).join(", ")} from the reference.`
    : "Apply every selected part.";
  return [
    "Use the supplied character reference as the identity anchor. Generate the exact same character: same face, age, body proportions, skin tone, eye colour and signature features. Match the reference picture's illustration quality exactly: same painterly finish, same sharpness, same lighting and the same level of detail. Do not simplify, do not switch to a cartoon, a photo, or a lower-detail style. Change only the selected parts below. Unselected parts stay exactly as in the reference.",
    changes,
    untouched,
    "Semi-realistic Japanese Noir, premium RPG key-art refinement, painterly shading, clean silhouette.",
    "Full body standee, the same framing as the reference. The figure fills the frame: top of the head near the top edge, feet touching the bottom edge, no large empty margin, do not zoom out, do not make the character smaller. Head about one seventh of the body height. Background is one flat solid magenta #FF00FF, every pixel the same colour. No buildings, no street, no sky, no ground, no shadow, no props. Do not copy the reference background. No text, no watermark, no extra limbs, no white fringe, no sticker outline. Natural joints and garment joins.",
  ].join(" ");
}

export function dressName(pick: DressPick) {
  const chosen = DRESS_PARTS.map((part) => pick[part.id]).filter((value) => !isDressNone(value));
  return chosen.length ? chosen.slice(0, 2).join(" · ") : DRESS_NONE;
}
