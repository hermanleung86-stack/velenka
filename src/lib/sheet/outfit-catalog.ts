export const POSES = [
  { id: "stand", label: "自然站立" },
  { id: "arms", label: "抱臂" },
  { id: "wave", label: "打招呼" },
  { id: "step", label: "跨步" },
  { id: "photo", label: "拿照片" },
] as const;

export type PoseId = (typeof POSES)[number]["id"];

export type OutfitDef = {
  id: string;
  label: string;
  scope: string;
  poses: PoseId[];
};

/** Shared catalog samples plus the 秋澄 plate pack. Images are imported, never generated here. */
export const OUTFITS: OutfitDef[] = [
  { id: "academy", label: "學院制服", scope: "shared", poses: ["stand", "arms", "wave", "step"] },
  { id: "street", label: "街區便服", scope: "shared", poses: ["stand", "arms", "wave", "step"] },
  { id: "border", label: "邊防外套", scope: "shared", poses: ["stand", "arms", "wave", "step"] },
  { id: "formal", label: "禮服", scope: "shared", poses: ["stand", "arms", "wave", "step"] },
  { id: "qiucheng-coat", label: "原長外套", scope: "qiucheng", poses: ["stand", "photo", "arms"] },
  { id: "qiucheng-casual", label: "便服", scope: "qiucheng", poses: ["stand", "photo", "arms"] },
];

export function styleKey(scope: string, outfitId: string, poseId: string) {
  return `${scope}:${outfitId}:${poseId}`;
}

export function filterOutfits(query: string, outfits: OutfitDef[] = OUTFITS) {
  const q = query.trim().toLowerCase();
  if (!q) return outfits;
  return outfits.filter((outfit) => outfit.label.toLowerCase().includes(q) || outfit.id.includes(q));
}

export function posesFor(outfitId: string) {
  return OUTFITS.find((outfit) => outfit.id === outfitId)?.poses ?? [];
}

export function plateScopes(character: { tabId: string; name: string }) {
  const scopes = [character.tabId.trim().toLowerCase()];
  if (character.name.includes("秋澄")) scopes.push("qiucheng");
  scopes.push("shared");
  return [...new Set(scopes)];
}

/** Counts possible combinations without allocating an image per pair. */
export function combinationPlan(characters: number, outfits: number, poses: number) {
  return {
    characters,
    outfits,
    poses,
    possible: characters * outfits * poses,
    prebuiltImages: 0,
  };
}
