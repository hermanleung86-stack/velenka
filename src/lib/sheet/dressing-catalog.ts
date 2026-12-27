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

export const DRESS_OPTIONS: Record<DressPartId, readonly string[]> = {
  top: ["白襯衫", "黑高領", "學院制服", "工裝上衣", "針織背心", "立領短外套", "無袖背心", "長風衣"],
  bottom: ["長褲", "西褲", "工裝褲", "寬褲", "短褲", "長裙", "百褶裙", "過膝裙"],
  shoes: ["牛津鞋", "樂福鞋", "布鞋", "短靴", "長靴", "軍靴", "涼鞋", "運動鞋"],
  accessory: ["無飾物", "細項鍊", "耳飾", "手套", "圍巾", "眼鏡", "腰包", "臂章"],
  hair: ["原髮", "短髮", "側分", "寸頭", "長髮", "馬尾", "低髻", "雙麻花"],
  expression: ["平靜", "微笑", "嚴肅", "皺眉", "疲憊", "警覺", "慌張", "得意"],
  pose: ["站立", "抱臂", "行走", "側身", "蹲下", "施法", "鞠躬", "招手"],
};

export const DRESS_DAILY_CAP = 8;

export function emptyPick(): DressPick {
  return {
    top: DRESS_OPTIONS.top[0]!,
    bottom: DRESS_OPTIONS.bottom[0]!,
    shoes: DRESS_OPTIONS.shoes[0]!,
    accessory: DRESS_OPTIONS.accessory[0]!,
    hair: DRESS_OPTIONS.hair[0]!,
    expression: DRESS_OPTIONS.expression[0]!,
    pose: DRESS_OPTIONS.pose[0]!,
  };
}

export function dressPrompt(pick: DressPick) {
  return [
    "Use the supplied character reference as the identity anchor. Generate the exact same character: same face, age, body proportions, skin tone, eye colour and signature features. Change only the selected parts below.",
    `Outfit top: ${pick.top}; Bottom: ${pick.bottom}; Shoes: ${pick.shoes}; Accessory: ${pick.accessory}; Hairstyle: ${pick.hair}; Expression: ${pick.expression}; Pose: ${pick.pose}.`,
    "Semi-realistic Japanese Noir, premium RPG key-art refinement, painterly shading, clean silhouette.",
    "Full body, complete figure, feet fully visible, transparent background, no text, no watermark, no extra limbs, no white fringe, natural joints and garment joins.",
  ].join(" ");
}

export function dressName(pick: DressPick) {
  return `${pick.top} · ${pick.bottom}`;
}
