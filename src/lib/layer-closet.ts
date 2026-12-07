/** Dev-only paper doll. Same body and closet, two faces. Not the live character card. */

export const LAYER_W = 300;
export const LAYER_H = 520;
export const LAYER_STORE = "velenka-layer-closet-test-v1";

export type Box = { x: number; y: number; w: number; h: number };

export const LAYER_BOXES = {
  body: { x: 104, y: 34, w: 92, h: 370 },
  face: { x: 118, y: 62, w: 64, h: 52 },
  expression: { x: 128, y: 104, w: 44, h: 22 },
  hair: { x: 100, y: 12, w: 100, h: 140 },
  hat: { x: 96, y: 18, w: 108, h: 28 },
  top: { x: 110, y: 156, w: 80, h: 98 },
  armStand: { x: 192, y: 162, w: 26, h: 108 },
  sleeveStand: { x: 182, y: 158, w: 42, h: 96 },
  armRaise: { x: 192, y: 46, w: 26, h: 124 },
  sleeveRaise: { x: 182, y: 58, w: 42, h: 114 },
  bottom: { x: 110, y: 252, w: 80, h: 146 },
  shoes: { x: 104, y: 392, w: 96, h: 26 },
} as const satisfies Record<string, Box>;

export type FigureId = "a" | "b";
export type PoseId = "stand" | "raise";
export type TopId = "red" | "blue";
export type BottomId = "navy" | "olive";
export type ShoeId = "black" | "white";
export type HairId = "short" | "long";
export type ExpressionId = "smile" | "flat";
export type HatId = "cap" | "";

export type Look = {
  top: TopId;
  bottom: BottomId;
  shoes: ShoeId;
  hair: HairId;
  expression: ExpressionId;
  hat: HatId;
  pose: PoseId;
};

export type LayerSlot = "body" | "bottom" | "shoes" | "top" | "arm" | "sleeve" | "hair" | "face" | "expression" | "hat";

export type StackLayer = {
  slot: LayerSlot;
  src: string;
  box: Box;
};

export const FIGURES: Array<{ id: FigureId; name: string }> = [
  { id: "a", name: "甲" },
  { id: "b", name: "乙" },
];

export const DEFAULT_LOOKS: Record<FigureId, Look> = {
  a: { top: "red", bottom: "navy", shoes: "black", hair: "short", expression: "smile", hat: "", pose: "stand" },
  b: { top: "blue", bottom: "olive", shoes: "white", hair: "long", expression: "flat", hat: "cap", pose: "stand" },
};

const ASSET = "/dev/layer-closet";

export function withPart<K extends keyof Look>(look: Look, key: K, value: Look[K]): Look {
  return { ...look, [key]: value };
}

export function layersFor(figure: FigureId, look: Look): StackLayer[] {
  const raised = look.pose === "raise";
  const layers: StackLayer[] = [
    { slot: "body", src: `${ASSET}/body.svg`, box: LAYER_BOXES.body },
    { slot: "bottom", src: `${ASSET}/bottom-${look.bottom}.svg`, box: LAYER_BOXES.bottom },
    { slot: "shoes", src: `${ASSET}/shoes-${look.shoes}.svg`, box: LAYER_BOXES.shoes },
    { slot: "top", src: `${ASSET}/top-${look.top}.svg`, box: LAYER_BOXES.top },
    {
      slot: "arm",
      src: `${ASSET}/arm-${look.pose}.svg`,
      box: raised ? LAYER_BOXES.armRaise : LAYER_BOXES.armStand,
    },
    {
      slot: "sleeve",
      src: `${ASSET}/sleeve-${look.top}-${look.pose}.svg`,
      box: raised ? LAYER_BOXES.sleeveRaise : LAYER_BOXES.sleeveStand,
    },
    { slot: "hair", src: `${ASSET}/hair-${look.hair}.svg`, box: LAYER_BOXES.hair },
    { slot: "face", src: `${ASSET}/face-${figure}.svg`, box: LAYER_BOXES.face },
    { slot: "expression", src: `${ASSET}/expression-${look.expression}.svg`, box: LAYER_BOXES.expression },
  ];
  if (look.hat) layers.push({ slot: "hat", src: `${ASSET}/hat-${look.hat}.svg`, box: LAYER_BOXES.hat });
  return layers;
}

export function layerSrc(layers: StackLayer[], slot: LayerSlot) {
  return layers.find((row) => row.slot === slot)?.src ?? "";
}

export function parseLooks(raw: string | null): Record<FigureId, Look> {
  const next = { a: { ...DEFAULT_LOOKS.a }, b: { ...DEFAULT_LOOKS.b } };
  if (!raw) return next;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<FigureId, Partial<Look>>>;
    for (const id of ["a", "b"] as const) {
      const row = parsed[id];
      if (!row || typeof row !== "object") continue;
      next[id] = { ...next[id], ...pickLook(row) };
    }
  } catch {
    /* keep defaults */
  }
  return next;
}

export function dumpLooks(book: Record<FigureId, Look>) {
  return JSON.stringify({ a: book.a, b: book.b });
}

function pickLook(row: Partial<Look>): Partial<Look> {
  const out: Partial<Look> = {};
  if (row.top === "red" || row.top === "blue") out.top = row.top;
  if (row.bottom === "navy" || row.bottom === "olive") out.bottom = row.bottom;
  if (row.shoes === "black" || row.shoes === "white") out.shoes = row.shoes;
  if (row.hair === "short" || row.hair === "long") out.hair = row.hair;
  if (row.expression === "smile" || row.expression === "flat") out.expression = row.expression;
  if (row.hat === "cap" || row.hat === "") out.hat = row.hat;
  if (row.pose === "stand" || row.pose === "raise") out.pose = row.pose;
  return out;
}

export function checkOnePartKeepsFace(figure: FigureId, look: Look) {
  const next = withPart(look, "top", look.top === "red" ? "blue" : "red");
  const before = layersFor(figure, look);
  const after = layersFor(figure, next);
  const kept = (["bottom", "shoes", "hair", "expression", "arm", "face"] as const).every(
    (slot) => layerSrc(before, slot) === layerSrc(after, slot),
  );
  const sleeveBoxSame = JSON.stringify(before.find((row) => row.slot === "sleeve")?.box) ===
    JSON.stringify(after.find((row) => row.slot === "sleeve")?.box);
  return kept && sleeveBoxSame && layerSrc(before, "top") !== layerSrc(after, "top");
}

export function checkSharedTopKeepsFace(look: Look) {
  const left = layersFor("a", look);
  const right = layersFor("b", look);
  return layerSrc(left, "top") === layerSrc(right, "top") && layerSrc(left, "face") !== layerSrc(right, "face");
}

export function checkRaiseKeepsClothes(figure: FigureId, look: Look) {
  const standing = { ...look, pose: "stand" as const };
  const raised = { ...look, pose: "raise" as const };
  const before = layersFor(figure, standing);
  const after = layersFor(figure, raised);
  const topSame = layerSrc(before, "top") === layerSrc(after, "top");
  const lowerSame = layerSrc(before, "bottom") === layerSrc(after, "bottom") && layerSrc(before, "shoes") === layerSrc(after, "shoes");
  const lowerBoxSame =
    JSON.stringify(before.find((row) => row.slot === "bottom")?.box) === JSON.stringify(LAYER_BOXES.bottom) &&
    JSON.stringify(after.find((row) => row.slot === "shoes")?.box) === JSON.stringify(LAYER_BOXES.shoes);
  const sleeveMoved =
    layerSrc(before, "sleeve") !== layerSrc(after, "sleeve") &&
    JSON.stringify(after.find((row) => row.slot === "sleeve")?.box) === JSON.stringify(LAYER_BOXES.sleeveRaise);
  const armMoved = JSON.stringify(after.find((row) => row.slot === "arm")?.box) === JSON.stringify(LAYER_BOXES.armRaise);
  return topSame && lowerSame && lowerBoxSame && sleeveMoved && armMoved;
}

export function checkRestore(book: Record<FigureId, Look>) {
  return JSON.stringify(parseLooks(dumpLooks(book))) === JSON.stringify(book);
}
