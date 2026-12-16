import { BASIC_SCENES } from "./scenes.ts";
import { stablePortraitUrl } from "./sheet/portrait-url.ts";
import type { Character } from "./sheet/types.ts";

export const PARTY_BACKDROPS = [
  { id: "hall", label: "市政廳", src: "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/party-hall.jpg", swatch: "#c4a46a" },
  { id: "archive", label: "檔案室", src: "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/party-archive.jpg", swatch: "#8a6038" },
  { id: "library", label: "圖書館", src: "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/party-library.jpg", swatch: "#3a4a68" },
  { id: "rose", label: "薔薇", src: "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/party-rose.jpg", swatch: "#8a3a58" },
  ...BASIC_SCENES.map((scene) => ({ ...scene, swatch: "#243044" })),
] as const;

export type PartyBackdropId = (typeof PARTY_BACKDROPS)[number]["id"];

export type PartyScene =
  | { kind: "preset"; id: PartyBackdropId }
  | { kind: "custom"; src: string };

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.width, h / img.height);
  const tw = img.width * scale;
  const th = img.height * scale;
  ctx.drawImage(img, (w - tw) / 2, (h - th) / 2, tw, th);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadImageUrl(url: string | null | undefined): Promise<HTMLImageElement | null> {
  const src = url?.trim() || "";
  if (!src) return null;
  if (src.startsWith("data:") || src.startsWith("blob:") || src.startsWith("/")) {
    if (src.startsWith("data:") || src.startsWith("blob:")) return loadImage(src);
    try {
      const res = await fetch(src, { cache: "no-store" });
      if (!res.ok) return loadImage(src);
      const blob = await res.blob();
      const obj = URL.createObjectURL(blob);
      const img = await loadImage(obj);
      URL.revokeObjectURL(obj);
      return img;
    } catch {
      return loadImage(src);
    }
  }
  return loadImage(src);
}

async function loadPortrait(character: Character): Promise<HTMLImageElement | null> {
  const url =
    character.bodyPortrait?.trim() ||
    stablePortraitUrl(character.tabId, character.portrait);
  return loadImageUrl(url);
}

async function loadZoomPortrait(character: Character): Promise<HTMLImageElement | null> {
  const zoom = character.zoomPortrait?.trim();
  if (zoom) return loadImageUrl(zoom);
  return loadImageUrl(stablePortraitUrl(character.tabId, character.portrait));
}

function trimOpaque(img: HTMLImageElement, full: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return full
      ? { sx: 0, sy: 0, sw: img.width, sh: img.height }
      : { sx: 0, sy: 0, sw: Math.max(1, img.width * 0.48), sh: img.height };
  }
  ctx.drawImage(img, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  const x1 = full ? width : Math.max(1, Math.round(width * 0.48));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < x1; x++) {
      if (data[(y * width + x) * 4 + 3]! > 18) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) {
    return { sx: 0, sy: 0, sw: Math.max(1, x1), sh: height };
  }
  return {
    sx: minX,
    sy: minY,
    sw: Math.max(1, maxX - minX + 1),
    sh: Math.max(1, maxY - minY + 1),
  };
}

export const PARTY_GAPS = [
  { id: "hold", label: "很近" },
  { id: "near", label: "稍遠" },
  { id: "pair", label: "兩人一組" },
  { id: "apart", label: "分開" },
] as const;

export type PartyGapId = (typeof PARTY_GAPS)[number]["id"];

export const PARTY_SIZES = [
  { id: "s", label: "3.15", ratio: 3.15 / 5 },
  { id: "m", label: "3.5", ratio: 3.5 / 5 },
  { id: "l", label: "3.85", ratio: 3.85 / 5 },
] as const;

export type PartySizeId = (typeof PARTY_SIZES)[number]["id"];

export const PARTY_TITLE_FONTS = [
  { id: "script", label: "手寫", css: "400 96px 'Great Vibes', 'Noto Serif TC', cursive" },
] as const;

export type PartyTitleFontId = (typeof PARTY_TITLE_FONTS)[number]["id"];

export const PARTY_NAME_FONTS = [
  { id: "sans", label: "黑體", css: "700 22px 'Noto Sans TC', sans-serif" },
] as const;

export type PartyNameFontId = (typeof PARTY_NAME_FONTS)[number]["id"];

export const PARTY_INKS = [
  { id: "light", label: "淺金" },
] as const;

export type PartyInkId = (typeof PARTY_INKS)[number]["id"];

export const PARTY_STAT_STYLES = [
  { id: "off", label: "不顯示" },
  { id: "glass", label: "透明" },
  { id: "black", label: "黑底" },
] as const;

export type PartyStatStyle = (typeof PARTY_STAT_STYLES)[number]["id"];

export const PARTY_STAT_SIZES = [
  { id: "s", label: "現在" },
  { id: "m", label: "大一點" },
  { id: "l", label: "再大一點" },
] as const;

export type PartyStatSize = (typeof PARTY_STAT_SIZES)[number]["id"];

export const PARTY_FX = [
  { id: "petals", label: "玫瑰花片" },
  { id: "stars", label: "星星" },
  { id: "fireworks", label: "煙花" },
  { id: "spotlight", label: "下雨" },
] as const;

export type PartyFxId = (typeof PARTY_FX)[number]["id"];

export const PARTY_RESULTS = [
  { id: "off", label: "不顯示" },
  { id: "completed", label: "Completed" },
  { id: "failed", label: "Failed" },
] as const;

export type PartyResultId = (typeof PARTY_RESULTS)[number]["id"];

export const PARTY_NAME_PLACES = [
  { id: "off", label: "不顯示" },
  { id: "top", label: "頭上" },
  { id: "left", label: "左邊垂直" },
] as const;

export type PartyNamePlace = (typeof PARTY_NAME_PLACES)[number]["id"];

export const PARTY_DESIGNS = [
  { id: "comic", label: "漫畫頁" },
  { id: "line", label: "站位" },
] as const;

export type PartyDesignId = (typeof PARTY_DESIGNS)[number]["id"];

export const COMIC_GROUNDS = [
  { id: "burst", label: "熱血", swatch: "#c4121a" },
  { id: "tone", label: "網點", swatch: "#d5ccbc" },
  { id: "night", label: "夜巷", swatch: "#1c2a4a" },
  { id: "ink", label: "墨花", swatch: "#f0e2c4" },
] as const;

export type ComicGroundId = (typeof COMIC_GROUNDS)[number]["id"];

export const COMIC_FRAMES = [
  { id: "ink", label: "墨框" },
  { id: "double", label: "雙線" },
  { id: "rough", label: "手繪" },
  { id: "spike", label: "爆炸" },
] as const;

export type ComicFrameId = (typeof COMIC_FRAMES)[number]["id"];

export const COMIC_COATS = [
  { id: "off", label: "無" },
  { id: "gloss", label: "光膜" },
  { id: "snow", label: "雪花" },
  { id: "fire", label: "星星" },
  { id: "wash", label: "墨暈" },
] as const;

export type ComicCoatId = (typeof COMIC_COATS)[number]["id"];

export const COMIC_LAYOUTS = [
  { id: "skew", label: "斜格" },
  { id: "even", label: "均分" },
  { id: "hero", label: "主格" },
  { id: "banner", label: "橫幅" },
] as const;

export type ComicLayoutId = (typeof COMIC_LAYOUTS)[number]["id"];

export const COMIC_LEADS = [
  { id: 0, label: "一號" },
  { id: 1, label: "二號" },
  { id: 2, label: "三號" },
  { id: 3, label: "四號" },
] as const;

export type ComicLead = (typeof COMIC_LEADS)[number]["id"];

export const COMIC_LABELS = [
  { id: "name", label: "名字" },
  { id: "both", label: "名字與 ID" },
] as const;

export type ComicLabelId = (typeof COMIC_LABELS)[number]["id"];

export const COMIC_NAME_STYLES = [
  { id: "brush", label: "書法" },
  { id: "bold", label: "粗體" },
  { id: "gold", label: "金印" },
  { id: "comic", label: "爆字" },
] as const;

export type ComicNameStyleId = (typeof COMIC_NAME_STYLES)[number]["id"];

export type ComicRect = { x: number; y: number; w: number; h: number };

const COMIC_GUTTER = 36;
const COMIC_INK = "#14120f";

export function gridShape(count: number) {
  const n = Math.max(1, Math.min(8, count));
  if (n <= 1) return { cols: 1, rows: 1 };
  if (n === 2) return { cols: 2, rows: 1 };
  if (n === 3) return { cols: 3, rows: 1 };
  if (n === 4) return { cols: 2, rows: 2 };
  if (n <= 6) return { cols: 3, rows: 2 };
  return { cols: 4, rows: 2 };
}

export function comicPage(hasMission: boolean, count = 4) {
  const n = Math.max(1, Math.min(8, count));
  const { cols, rows } = gridShape(n);
  const gutter = n === 1 ? 0 : COMIC_GUTTER;
  const header = hasMission ? 156 : 84;
  const margin = 34;
  let width: number;
  let boardH: number;
  if (n === 4) {
    width = 1120;
    boardH = Math.round(width * (448 / 350));
  } else {
    const cellW = 440;
    const cellH = 560;
    width = margin * 2 + cols * cellW + Math.max(0, cols - 1) * gutter;
    boardH = margin + rows * cellH + Math.max(0, rows - 1) * gutter + 24;
  }
  const height = header + boardH;
  return {
    width,
    height,
    gutter,
    content: {
      x: 28,
      y: header,
      w: width - 56,
      h: height - header - 28,
    } satisfies ComicRect,
  };
}

export type ComicPanel = ComicRect & { poly: Array<[number, number]> };

function polyBounds(poly: Array<[number, number]>): ComicRect {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function insetPoly(poly: Array<[number, number]>, scale: number): Array<[number, number]> {
  const cx = poly.reduce((sum, p) => sum + p[0], 0) / poly.length;
  const cy = poly.reduce((sum, p) => sum + p[1], 0) / poly.length;
  return poly.map(([x, y]) => [cx + (x - cx) * scale, cy + (y - cy) * scale]);
}

function lineHit(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number,
) {
  const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(den) < 1e-6) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
  const u = ((x1 - x3) * (y1 - y2) - (y1 - y3) * (x1 - x2)) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
}

/** Four skewed panels, matching a hand-ruled yellow cross. */
function fourQuads(board: ComicRect): ComicPanel[] {
  const { x, y, w, h } = board;
  const top = y;
  const bot = y + h;
  const left = x;
  const right = x + w;
  const vx0 = x + w * 0.4;
  const vx1 = x + w * 0.58;
  const hy0 = y + h * 0.58;
  const hy1 = y + h * 0.46;
  const hit = lineHit(vx0, top, vx1, bot, left, hy0, right, hy1);
  const ix = hit?.x ?? x + w * 0.49;
  const iy = hit?.y ?? y + h * 0.52;
  const raw: Array<Array<[number, number]>> = [
    [
      [left, top],
      [vx0, top],
      [ix, iy],
      [left, hy0],
    ],
    [
      [vx0, top],
      [right, top],
      [right, hy1],
      [ix, iy],
    ],
    [
      [left, hy0],
      [ix, iy],
      [vx1, bot],
      [left, bot],
    ],
    [
      [ix, iy],
      [right, hy1],
      [right, bot],
      [vx1, bot],
    ],
  ];
  return raw.map((poly) => {
    const shrunk = insetPoly(poly, 0.9);
    return { ...polyBounds(shrunk), poly: shrunk };
  });
}

function gridPanels(count: number, content: ComicRect, gutter: number): ComicPanel[] {
  const n = Math.max(1, Math.min(8, count));
  const { cols, rows } = gridShape(n);
  const cellW = (content.w - gutter * Math.max(0, cols - 1)) / cols;
  const cellH = (content.h - gutter * Math.max(0, rows - 1)) / rows;
  const panels: ComicPanel[] = [];
  let index = 0;
  for (let r = 0; r < rows; r++) {
    const rowCount = Math.min(cols, n - index);
    const rowW = rowCount * cellW + Math.max(0, rowCount - 1) * gutter;
    const x0 = content.x + (content.w - rowW) / 2;
    for (let c = 0; c < rowCount; c++) {
      const px = x0 + c * (cellW + gutter);
      const py = content.y + r * (cellH + gutter);
      const poly: Array<[number, number]> = [
        [px, py],
        [px + cellW, py],
        [px + cellW, py + cellH],
        [px, py + cellH],
      ];
      panels.push({ x: px, y: py, w: cellW, h: cellH, poly });
      index += 1;
    }
  }
  return panels;
}

function rectPanel(x: number, y: number, w: number, h: number): ComicPanel {
  return {
    x,
    y,
    w,
    h,
    poly: [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
  };
}

function heroPanels(count: number, content: ComicRect, gutter: number): ComicPanel[] {
  if (count <= 1) return [rectPanel(content.x, content.y, content.w, content.h)];
  const rest = count - 1;
  const leftW = Math.max(80, content.w * (rest <= 2 ? 0.62 : 0.55) - gutter / 2);
  const rightX = content.x + leftW + gutter;
  const rightW = Math.max(60, content.x + content.w - rightX);
  const cellH = (content.h - gutter * (rest - 1)) / rest;
  const panels = [rectPanel(content.x, content.y, leftW, content.h)];
  for (let i = 0; i < rest; i++) {
    panels.push(rectPanel(rightX, content.y + i * (cellH + gutter), rightW, cellH));
  }
  return panels;
}

function bannerPanels(count: number, content: ComicRect, gutter: number): ComicPanel[] {
  if (count <= 1) return [rectPanel(content.x, content.y, content.w, content.h)];
  const rest = count - 1;
  const topH = Math.max(80, content.h * (rest <= 2 ? 0.58 : 0.46) - gutter / 2);
  const y = content.y + topH + gutter;
  const h = Math.max(60, content.y + content.h - y);
  const cellW = (content.w - gutter * (rest - 1)) / rest;
  const panels = [rectPanel(content.x, content.y, content.w, topH)];
  for (let i = 0; i < rest; i++) {
    panels.push(rectPanel(content.x + i * (cellW + gutter), y, cellW, h));
  }
  return panels;
}

export function comicPanels(
  count: number,
  content: ComicRect,
  gutter = COMIC_GUTTER,
  layout: ComicLayoutId = "skew",
): ComicPanel[] {
  const n = Math.max(1, Math.min(8, count));
  const gap = n === 1 ? 0 : gutter;
  if (n === 1) return gridPanels(1, content, 0);
  if (layout === "hero") return heroPanels(n, content, gap);
  if (layout === "banner") return bannerPanels(n, content, gap);
  if (layout === "even" || n !== 4) return gridPanels(n, content, gap);
  return fourQuads(content);
}

/** Right close-up wins unless the left half is clearly the bigger zoom. */
export function pickZoomHalf(
  left: { aspect: number; area: number },
  right: { aspect: number; area: number },
): "left" | "right" {
  if (left.area > right.area * 1.35 && left.aspect >= right.aspect * 0.85) return "left";
  if (right.area > left.area * 1.35 && right.aspect >= left.aspect * 0.85) return "right";
  if (left.aspect > right.aspect * 1.18) return "left";
  return "right";
}

/** Bust zoom has an empty lower third; a full-body half does not. */
export function pickCloseUp(
  left: { aspect: number; area: number; lower: number; upper: number },
  right: { aspect: number; area: number; lower: number; upper: number },
): "left" | "right" {
  if (right.lower + 0.18 < left.lower && right.upper > 0.2) return "right";
  if (left.lower + 0.18 < right.lower && left.upper > 0.2) return "left";
  return pickZoomHalf(left, right);
}

const CANVAS_H = 900;
const CANVAS_W = 1600;

function ornateFrame(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createRadialGradient(w / 2, h * 0.42, 40, w / 2, h * 0.5, Math.max(w, h) * 0.72);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(8,4,2,.42)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(212,175,90,.72)";
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = "rgba(255,236,180,.35)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  const gold = "rgba(212,175,90,.85)";
  ctx.fillStyle = gold;
  const corner = (x: number, y: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(42, 0);
    ctx.lineTo(42, 8);
    ctx.lineTo(8, 8);
    ctx.lineTo(8, 42);
    ctx.lineTo(0, 42);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(22, 22, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  corner(18, 18, 1, 1);
  corner(w - 18, 18, -1, 1);
  corner(18, h - 18, 1, -1);
  corner(w - 18, h - 18, -1, -1);
}

type Figure = {
  img: HTMLImageElement | null;
  box?: { sx: number; sy: number; sw: number; sh: number };
  tw: (height: number) => number;
};

function drawFigure(
  ctx: CanvasRenderingContext2D,
  fig: Figure,
  x: number,
  y: number,
  w: number,
  h: number,
  outline: boolean,
) {
  if (fig.img && fig.box) {
    if (outline) {
      const edge = 2;
      const stamp = document.createElement("canvas");
      stamp.width = Math.max(1, Math.round(w) + edge * 2);
      stamp.height = Math.max(1, Math.round(h) + edge * 2);
      const s = stamp.getContext("2d");
      if (s) {
        s.drawImage(
          fig.img,
          fig.box.sx,
          fig.box.sy,
          fig.box.sw,
          fig.box.sh,
          edge,
          edge,
          w,
          h,
        );
        s.globalCompositeOperation = "source-in";
        s.fillStyle = "#0a0908";
        s.fillRect(0, 0, stamp.width, stamp.height);
        const step = Math.max(1, Math.round(edge / 3));
        for (let dx = -edge; dx <= edge; dx += step) {
          for (let dy = -edge; dy <= edge; dy += step) {
            if (dx * dx + dy * dy > edge * edge) continue;
            ctx.drawImage(stamp, x + dx - edge, y + dy - edge);
          }
        }
      }
    }
    ctx.drawImage(fig.img, fig.box.sx, fig.box.sy, fig.box.sw, fig.box.sh, x, y, w, h);
    return;
  }
  ctx.fillStyle = "rgba(255,244,220,.8)";
  ctx.font = "600 40px 'Noto Sans TC', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("?", x + w / 2, y + h * 0.55);
}

type Slot = { x: number; y: number; w: number; h: number };

function gapAfter(i: number, n: number, height: number, gap: PartyGapId) {
  if (i >= n - 1) return 0;
  if (gap === "hold") return -Math.round(height * 0.055);
  if (gap === "near") return Math.round(height * 0.045);
  if (gap === "apart") return Math.round(height * 0.26);
  const pairMate = i % 2 === 0 && i + 1 < n;
  return pairMate ? Math.round(height * 0.03) : Math.round(height * 0.3);
}

function layoutLine(
  widths: number[],
  height: number,
  gap: PartyGapId,
  namePlace: PartyNamePlace,
): { slots: Slot[]; W: number; H: number } {
  const n = widths.length;
  const padX = 56;
  const padTop = namePlace === "top" ? 72 : 36;
  const padBot = 28;
  const side = namePlace === "left" ? 26 : 0;
  const slots: Slot[] = widths.map((w) => ({ x: 0, y: padTop, w, h: height }));
  if (n === 0) return { slots, W: 640, H: 400 };
  let x = padX;
  for (let i = 0; i < n; i++) {
    if (namePlace === "left") x += side;
    slots[i] = { x, y: padTop, w: widths[i]!, h: height };
    x += widths[i]! + gapAfter(i, n, height, gap);
  }
  return { slots, W: x + padX, H: padTop + height + padBot };
}

export type PartyPhotoOpts = {
  scene?: PartyScene;
  gap?: PartyGapId;
  size?: PartySizeId;
  namePlace?: PartyNamePlace;
  nameFont?: PartyNameFontId;
  titleFont?: PartyTitleFontId;
  ink?: PartyInkId;
  stats?: PartyStatStyle;
  statSize?: PartyStatSize;
  fx?: PartyFxId;
  outline?: boolean;
  missionTitle?: string;
  result?: PartyResultId;
  design?: PartyDesignId;
  ground?: ComicGroundId;
  frame?: ComicFrameId;
  coat?: ComicCoatId;
  layout?: ComicLayoutId;
  lead?: ComicLead;
  vip?: boolean;
  label?: ComicLabelId;
  nameStyle?: ComicNameStyleId;
  slogan?: string;
};

function inkPair(_id: PartyInkId) {
  return { fill: "#fff4dc", stroke: "rgba(18,10,6,.88)" };
}

function labelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  ink: PartyInkId,
  maxW?: number,
) {
  const { fill, stroke } = inkPair(ink);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = 7;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y, maxW);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, maxW);
  ctx.restore();
}

function markText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW?: number,
) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#000";
  ctx.strokeText(text, x, y, maxW);
  ctx.fillStyle = "#fff4dc";
  ctx.fillText(text, x, y, maxW);
  ctx.restore();
}

async function waitFonts() {
  if (typeof document === "undefined") return;
  await document.fonts.ready.catch(() => undefined);
  await Promise.all(
    [
      "400 96px 'Great Vibes'",
      "400 62px 'Ma Shan Zheng'",
      "700 22px 'Noto Serif TC'",
      "700 22px 'Noto Sans TC'",
      "700 28px 'Noto Serif TC'",
      "700 16px 'Noto Sans TC'",
    ].map((spec) => document.fonts.load(spec).catch(() => undefined)),
  );
}

function drawCityMark(
  ctx: CanvasRenderingContext2D,
  w: number,
  fontId: PartyTitleFontId,
  ink: PartyInkId,
) {
  const spec = PARTY_TITLE_FONTS.find((item) => item.id === fontId) ?? PARTY_TITLE_FONTS[0]!;
  ctx.save();
  ctx.font = spec.css;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  markText(ctx, "City of Velenka", w - 78, 56);
  ctx.font = "700 18px 'Noto Sans TC', sans-serif";
  ctx.letterSpacing = "0.42em";
  markText(ctx, "瓦倫卡城", w - 82, 158);
  ctx.restore();
}

function drawMissionMark(
  ctx: CanvasRenderingContext2D,
  title: string,
  _ink: PartyInkId,
) {
  const line = title.trim();
  if (!line) return;
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = "400 18px 'Ma Shan Zheng', 'Noto Serif TC', cursive";
  ctx.letterSpacing = "0.18em";
  markText(ctx, "今日副本", 72, 48);
  ctx.letterSpacing = "0";
  ctx.font = "400 62px 'Ma Shan Zheng', 'Great Vibes', 'Noto Serif TC', cursive";
  markText(ctx, line, 72, 72, 760);
  ctx.restore();
}

function drawResultMark(ctx: CanvasRenderingContext2D, result: PartyResultId, y: number) {
  if (result === "off") return;
  const line = result === "failed" ? "Mission Failed" : "Mission Completed ~";
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = "400 46px 'Great Vibes', 'Ma Shan Zheng', cursive";
  markText(ctx, line, 76, y, 720);
  ctx.restore();
}

function drawName(
  ctx: CanvasRenderingContext2D,
  text: string,
  slot: Slot,
  place: PartyNamePlace,
  fontId: PartyNameFontId,
  ink: PartyInkId,
) {
  const label = text.trim();
  if (!label || place === "off") return;
  const spec = PARTY_NAME_FONTS.find((item) => item.id === fontId) ?? PARTY_NAME_FONTS[0]!;
  ctx.save();
  ctx.font = spec.css;
  if (place === "top") {
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    labelText(ctx, label, slot.x + slot.w / 2, slot.y - 10, ink, slot.w + 48);
  } else {
    const chars = [...label].slice(0, 8);
    const lh = 24;
    const total = chars.length * lh;
    let y = slot.y + Math.max(0, (slot.h - total) / 2);
    const x = slot.x - 16;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const ch of chars) {
      labelText(ctx, ch, x, y, ink);
      y += lh;
    }
  }
  ctx.restore();
}

function vitals(character: Character) {
  const res = (row: { current: number; max: number } | undefined) => ({
    current: Number(row?.current) || 0,
    max: Math.max(1, Number(row?.max) || 0),
  });
  return {
    name: character.name?.trim() || character.tabId,
    hp: res(character.hp),
    energy: res(character.energy),
    stress: res(character.stress),
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawMeter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  current: number,
  max: number,
  fill: string,
  h = 10,
) {
  const ratio = Math.max(0, Math.min(1, current / Math.max(1, max)));
  ctx.save();
  ctx.fillStyle = "rgba(255,244,220,.12)";
  roundRect(ctx, x, y, w, h, 3);
  ctx.fill();
  if (ratio > 0) {
    ctx.fillStyle = fill;
    roundRect(ctx, x, y, Math.max(4, w * ratio), h, 3);
    ctx.fill();
  }
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 3);
  ctx.stroke();
  ctx.restore();
}

function tintLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#000";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawStatsPanel(
  ctx: CanvasRenderingContext2D,
  members: Character[],
  x: number,
  y: number,
  w: number,
  h: number,
  style: Exclude<PartyStatStyle, "off">,
  s: number,
) {
  const rows = members.slice(0, 8).map(vitals);
  const glass = style === "glass";
  const kicker = Math.round(11 * s);
  const namePx = Math.round(16 * s);
  const labelPx = Math.round(12 * s);
  const rowH = 96 * s;
  const head = 48 * s;
  const meterH = Math.max(8, Math.round(10 * s));
  const pad = Math.round(22 * s);
  ctx.save();
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  if (!glass) {
    ctx.fillStyle = "#141018";
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = "#d4af5a";
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();
  }
  ctx.font = `700 ${kicker}px 'Noto Sans TC', sans-serif`;
  ctx.letterSpacing = "0.36em";
  if (glass) markText(ctx, "PARTY  STATUS", x + pad, y + Math.round(14 * s));
  else {
    ctx.fillStyle = "#f3e6c4";
    ctx.fillText("PARTY  STATUS", x + pad, y + Math.round(14 * s));
  }
  ctx.letterSpacing = "0";
  if (!glass) {
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = "rgba(212,175,90,.45)";
    ctx.beginPath();
    ctx.moveTo(x + Math.round(18 * s), y + Math.round(34 * s));
    ctx.lineTo(x + w - Math.round(16 * s), y + Math.round(34 * s));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const meterX = x + Math.round(76 * s);
  const meterW = w - Math.round(128 * s);
  rows.forEach((row, i) => {
    const ry = y + head + i * rowH;
    ctx.font = `700 ${namePx}px 'Noto Sans TC', sans-serif`;
    if (glass) markText(ctx, row.name, x + pad, ry, w - pad * 2);
    else {
      ctx.fillStyle = "#fff4dc";
      ctx.fillText(row.name, x + pad, ry, w - pad * 2);
    }
    ctx.font = `700 ${labelPx}px 'Noto Sans TC', sans-serif`;
    tintLabel(ctx, "生命", x + pad, ry + Math.round(24 * s), "#e07060");
    drawMeter(ctx, meterX, ry + Math.round(26 * s), meterW, row.hp.current, row.hp.max, "#e07060", meterH);
    tintLabel(ctx, "能量", x + pad, ry + Math.round(46 * s), "#7ec8d4");
    drawMeter(ctx, meterX, ry + Math.round(48 * s), meterW, row.energy.current, row.energy.max, "#7ec8d4", meterH);
    ctx.fillStyle = "#e8c878";
    const stress = `壓力 ${row.stress.current}/${row.stress.max}`;
    if (glass) markText(ctx, stress, x + pad, ry + Math.round(68 * s));
    else ctx.fillText(stress, x + pad, ry + Math.round(68 * s));
  });
  ctx.restore();
}

function mulberry(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function spark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.7, -r * 0.7);
  ctx.lineTo(r * 0.7, r * 0.7);
  ctx.moveTo(r * 0.7, -r * 0.7);
  ctx.lineTo(-r * 0.7, r * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.6, r * 0.18), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStarsFx(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = mulberry(90210);
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.86;
    const r = 1.2 + rand() * 4.5;
    const gold = rand() > 0.35;
    spark(ctx, x, y, r, gold ? "rgba(255,228,160,.92)" : "rgba(255,255,255,.88)");
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,244,220,${0.18 + rand() * 0.45})`;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 0.7 + rand() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function burst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  rays: number,
  radius: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (let i = 0; i < rays; i++) {
    const a = (Math.PI * 2 * i) / rays;
    const len = radius * (0.55 + ((i * 37) % 17) / 40);
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * len, Math.sin(a) * len, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

type AvoidBox = { x: number; y: number; w: number; h: number };

function hitsBox(x: number, y: number, r: number, boxes: AvoidBox[]) {
  return boxes.some(
    (box) =>
      x + r > box.x &&
      x - r < box.x + box.w &&
      y + r > box.y &&
      y - r < box.y + box.h,
  );
}

function drawFireworksFx(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  avoid: AvoidBox[],
) {
  const rand = mulberry(31415);
  const palette = ["#ffd36a", "#ff6b6b", "#7ec8ff", "#f4a4ff", "#9dffb0", "#fff4dc"];
  ctx.save();
  let placed = 0;
  for (let tries = 0; tries < 80 && placed < 6; tries++) {
    const radius = 48 + rand() * 36;
    const x = radius + 16 + rand() * (w - radius * 2 - 32);
    const y = radius + 12 + rand() * (h * 0.46);
    if (hitsBox(x, y, radius + 8, avoid)) continue;
    const color = palette[placed % palette.length]!;
    burst(ctx, x, y, color, 14 + Math.floor(rand() * 6), radius);
    placed += 1;
  }
  for (let i = 0; i < 36; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.5;
    if (hitsBox(x, y, 8, avoid)) continue;
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)]!;
    ctx.globalAlpha = 0.45 + rand() * 0.35;
    ctx.beginPath();
    ctx.arc(x, y, 1 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  scale: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale * 0.72);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.bezierCurveTo(12, -8, 11, 8, 0, 16);
  ctx.bezierCurveTo(-11, 8, -12, -8, 0, -16);
  ctx.fill();
  ctx.restore();
}

function drawPetalsFx(ctx: CanvasRenderingContext2D, w: number, h: number, avoid: AvoidBox[]) {
  const rand = mulberry(22091);
  const palette = ["#c23b4a", "#e06a78", "#f3b4c0", "#9d2438", "#f7d5dc", "#ffd0d8"];
  const cols = 16;
  const rows = 9;
  ctx.save();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const count = rand() > 0.35 ? 2 : 1;
      for (let n = 0; n < count; n++) {
        const scale = 0.4 + rand() * 1.2;
        const x = ((col + rand()) / cols) * w;
        const y = ((row + rand()) / rows) * h;
        if (hitsBox(x, y, 8, avoid)) continue;
        ctx.globalAlpha = 0.5 + rand() * 0.5;
        drawPetal(
          ctx,
          x,
          y,
          rand() * Math.PI * 2,
          scale,
          palette[Math.floor(rand() * palette.length)]!,
        );
      }
    }
  }
  ctx.restore();
}

function drawRainFx(ctx: CanvasRenderingContext2D, w: number, h: number, avoid: AvoidBox[]) {
  const rand = mulberry(4417);
  ctx.save();
  ctx.lineCap = "round";
  const mist = ctx.createLinearGradient(0, h * 0.62, 0, h);
  mist.addColorStop(0, "rgba(186, 206, 220, 0)");
  mist.addColorStop(1, "rgba(176, 196, 214, 0.22)");
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const len = 16 + rand() * 42;
    const x = rand() * (w + 120) - 60;
    const y = rand() * h;
    const dx = -7 - rand() * 8;
    const dy = len;
    if (hitsBox(x, y, 4, avoid) || hitsBox(x + dx, y + dy, 4, avoid)) continue;
    ctx.strokeStyle = `rgba(214, 230, 242, ${0.25 + rand() * 0.5})`;
    ctx.lineWidth = rand() > 0.82 ? 1.7 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFx(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fx: PartyFxId,
  avoid: AvoidBox[],
  _people: AvoidBox[],
) {
  if (fx === "stars") drawStarsFx(ctx, w, h);
  else if (fx === "fireworks") drawFireworksFx(ctx, w, h, avoid);
  else if (fx === "petals") drawPetalsFx(ctx, w, h, avoid);
  else if (fx === "spotlight") drawRainFx(ctx, w, h, avoid);
}

function colorDist2(data: Uint8ClampedArray, a: number, b: number) {
  const dr = data[a]! - data[b]!;
  const dg = data[a + 1]! - data[b + 1]!;
  const db = data[a + 2]! - data[b + 2]!;
  return dr * dr + dg * dg + db * db;
}

/** Vertical panel break: a full-height ink line, or a white gutter between two figures. */
function findSplitX(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  isBg: (x: number, y: number) => boolean,
) {
  const step = Math.max(1, Math.floor(h / 110));
  const edgeAt = (x: number) => {
    let strong = 0;
    let n = 0;
    const xL = Math.max(0, x - 2);
    const xR = Math.min(w - 1, x + 2);
    for (let y = 0; y < h; y += step) {
      const i = (y * w + x) * 4;
      const d = Math.max(
        colorDist2(data, i, (y * w + xL) * 4),
        colorDist2(data, i, (y * w + xR) * 4),
      );
      if (d > 55 * 55) strong += 1;
      n += 1;
    }
    return strong / Math.max(1, n);
  };
  const x0 = Math.round(w * 0.2);
  const x1 = Math.round(w * 0.8);
  let bestX = x0;
  let best = -1;
  const scores: number[] = [];
  for (let x = x0; x <= x1; x++) {
    const score = edgeAt(x);
    scores.push(score);
    if (score > best) {
      best = score;
      bestX = x;
    }
  }
  scores.sort((a, b) => a - b);
  const median = scores[Math.floor(scores.length / 2)] ?? 0;
  if (best >= 0.72 && best >= median * 2) return { x: bestX, kind: "edge" as const };

  const bgAt = (x: number) => {
    let hit = 0;
    let n = 0;
    for (let y = 0; y < h; y += step) {
      if (isBg(x, y)) hit += 1;
      n += 1;
    }
    return hit / Math.max(1, n);
  };
  const g0 = Math.round(w * 0.22);
  const g1 = Math.round(w * 0.78);
  let peakX = g0;
  let peak = -1;
  for (let x = g0; x <= g1; x++) {
    const frac = bgAt(x);
    if (frac > peak) {
      peak = frac;
      peakX = x;
    }
  }
  if (peak < 0.55) return null;
  const span = Math.max(4, Math.round(w * 0.12));
  if (peakX <= g0 + 1 && bgAt(Math.max(1, peakX - span)) >= peak - 0.05) return null;
  if (peakX >= g1 - 1 && bgAt(Math.min(w - 2, peakX + span)) >= peak - 0.05) return null;
  const leftF = bgAt(Math.max(1, peakX - span));
  const rightF = bgAt(Math.min(w - 2, peakX + span));
  if (peak < leftF + 0.18 || peak < rightF + 0.18) return null;
  return { x: peakX, kind: "gutter" as const };
}

function findInkValley(
  w: number,
  h: number,
  isBg: (x: number, y: number) => boolean,
) {
  const step = Math.max(1, Math.floor(h / 80));
  const inkAt = (x: number) => {
    let hit = 0;
    let n = 0;
    for (let y = 0; y < h; y += step) {
      if (!isBg(x, y)) hit += 1;
      n += 1;
    }
    return hit / Math.max(1, n);
  };
  const x0 = Math.round(w * 0.18);
  const x1 = Math.round(w * 0.82);
  const shoulder = Math.max(6, Math.round(w * 0.1));
  let bestX = -1;
  let bestScore = 0;
  for (let x = x0; x <= x1; x++) {
    const ink = inkAt(x);
    const left = inkAt(Math.max(1, x - shoulder));
    const right = inkAt(Math.min(w - 2, x + shoulder));
    const score = Math.min(left, right) - ink;
    if (ink < 0.28 && score > 0.22 && score > bestScore) {
      bestScore = score;
      bestX = x;
    }
  }
  if (bestX < 0) return null;
  return { x: bestX, kind: "gutter" as const };
}

function chooseZoomSide(
  left: { aspect: number; area: number; lower: number; upper: number },
  right: { aspect: number; area: number; lower: number; upper: number },
) {
  const big = Math.max(left.area, right.area);
  const small = Math.min(left.area, right.area);
  if (big < 40) return "right" as const;
  if (small < big * 0.4 && Math.abs(left.lower - right.lower) < 0.12) {
    return left.area >= right.area ? ("left" as const) : ("right" as const);
  }
  return pickCloseUp(left, right);
}

function zoomSource(img: HTMLImageElement): { sx: number; sy: number; sw: number; sh: number; fx?: number } {
  const full = withFocusSafe(img);
  const maxW = 220;
  const scale = Math.min(1, maxW / Math.max(1, img.width));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) return full;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const refs = [
    cornerMean(data, w, 2, 2),
    cornerMean(data, w, w - 3, 2),
    cornerMean(data, w, 2, h - 3),
    cornerMean(data, w, w - 3, h - 3),
  ];
  const isBg = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return isSheetBg(data, i, refs);
  };
  const seam = findSplitX(data, w, h, isBg) ?? findInkValley(w, h, isBg);
  if (seam == null) return withFocus(data, w, h, refs, 0, w, scale, img.width, img.height);
  const pad = Math.max(2, Math.round(w * 0.012));
  let left = Math.max(1, seam.x - pad);
  let right = Math.min(w - 2, seam.x + pad);
  if (seam.kind === "gutter") {
    const bgFraction = (x: number) => {
      let hit = 0;
      let n = 0;
      const step = Math.max(1, Math.floor(h / 90));
      for (let y = 0; y < h; y += step) {
        if (isBg(x, y)) hit += 1;
        n += 1;
      }
      return hit / Math.max(1, n);
    };
    let gutterL = seam.x;
    let gutterR = seam.x;
    while (gutterL > w * 0.2 && bgFraction(gutterL) > 0.72) gutterL -= 1;
    while (gutterR < w * 0.8 && bgFraction(gutterR) > 0.72) gutterR += 1;
    if ((gutterR - gutterL) / w <= 0.2) {
      left = gutterL;
      right = gutterR;
    }
  }
  const leftBox = subjectBox(data, w, refs, 1, Math.max(2, left));
  const rightBox = subjectBox(data, w, refs, Math.min(w - 2, right), w - 1);
  const big = Math.max(leftBox.area, rightBox.area);
  const small = Math.min(leftBox.area, rightBox.area);
  if (small < 60 || small < big * 0.18) {
    return withFocus(data, w, h, refs, 0, w, scale, img.width, img.height);
  }
  const side = chooseZoomSide(leftBox, rightBox);
  const a = side === "left" ? 1 : right;
  const b = side === "left" ? left : w - 1;
  return withFocus(data, w, h, refs, a, b, scale, img.width, img.height);
}

function withFocusSafe(img: HTMLImageElement) {
  return { sx: 0, sy: 0, sw: img.width, sh: img.height, fx: 0.5 };
}

function brightFocusX(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  x1: number,
) {
  let sum = 0;
  let weightSum = 0;
  const y1 = Math.round(h * 0.82);
  for (let y = 0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * w + x) * 4;
      if (data[i + 3]! < 24) continue;
      const lit = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
      const weight = lit * lit;
      sum += x * weight;
      weightSum += weight;
    }
  }
  if (weightSum <= 0) return (x0 + x1) / 2;
  return sum / weightSum;
}

function withFocus(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  refs: { r: number; g: number; b: number }[],
  x0: number,
  x1: number,
  scale: number,
  imgW: number,
  imgH: number,
) {
  const box = trimContent(data, w, h, refs, x0, x1, scale, imgW, imgH);
  const focus = brightFocusX(data, w, h, Math.max(0, x0), Math.min(w, x1));
  const fx = (focus / scale - box.sx) / Math.max(1, box.sw);
  return { ...box, fx: Math.max(0.08, Math.min(0.92, fx)) };
}

function subjectBox(
  data: Uint8ClampedArray,
  w: number,
  refs: { r: number; g: number; b: number }[],
  x0: number,
  x1: number,
) {
  let minX = x1;
  let minY = 0;
  let maxX = x0;
  let maxY = 0;
  let area = 0;
  const h = data.length / 4 / w;
  for (let y = 0; y < h; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * w + x) * 4;
      if (isSheetBg(data, i, refs)) continue;
      area += 1;
      if (area === 1) {
        minX = x;
        minY = y;
        maxX = x;
        maxY = y;
      }
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (area === 0 || maxX <= minX || maxY <= minY) {
    return { aspect: 0, area: 0, lower: 0, upper: 0 };
  }
  let lowerHit = 0;
  let lowerN = 0;
  let upperHit = 0;
  let upperN = 0;
  const yLower = h * 0.62;
  const yUpper = h * 0.4;
  for (let y = 0; y < h; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * w + x) * 4;
      const bg = isSheetBg(data, i, refs);
      if (y >= yLower) {
        lowerN += 1;
        if (!bg) lowerHit += 1;
      }
      if (y <= yUpper) {
        upperN += 1;
        if (!bg) upperHit += 1;
      }
    }
  }
  return {
    aspect: (maxX - minX) / Math.max(1, maxY - minY),
    area,
    lower: lowerHit / Math.max(1, lowerN),
    upper: upperHit / Math.max(1, upperN),
  };
}

function isSheetBg(
  data: Uint8ClampedArray,
  i: number,
  refs: { r: number; g: number; b: number }[],
) {
  if (data[i + 3]! < 24) return true;
  const r = data[i]!;
  const g = data[i + 1]!;
  const b = data[i + 2]!;
  if (r >= 238 && g >= 238 && b >= 230 && Math.max(r, g, b) - Math.min(r, g, b) < 26) {
    return true;
  }
  return refs.some((ref) => {
    const dr = r - ref.r;
    const dg = g - ref.g;
    const db = b - ref.b;
    return dr * dr + dg * dg + db * db < 50 * 50;
  });
}

function cornerMean(data: Uint8ClampedArray, w: number, x: number, y: number) {
  const cx = Math.max(0, Math.min(w - 1, x));
  const i = (y * w + cx) * 4;
  return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]! };
}

function trimContent(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  refs: { r: number; g: number; b: number }[],
  x0: number,
  x1: number,
  scale: number,
  imgW: number,
  imgH: number,
) {
  const a = Math.max(0, Math.min(w - 2, Math.round(x0)));
  const b = Math.max(a + 1, Math.min(w, Math.round(x1)));
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < h; y += 2) {
    for (let x = a; x < b; x += 2) {
      const i = (y * w + x) * 4;
      if (isSheetBg(data, i, refs)) continue;
      xs.push(x);
      ys.push(y);
    }
  }
  if (xs.length < 12) {
    return {
      sx: Math.round(a / scale),
      sy: 0,
      sw: Math.max(1, Math.round((b - a) / scale)),
      sh: imgH,
    };
  }
  const scanned = Math.max(1, ((b - a) / 2) * (h / 2));
  if (xs.length / scanned < 0.2) {
    return {
      sx: Math.round(a / scale),
      sy: 0,
      sw: Math.max(1, Math.round((b - a) / scale)),
      sh: imgH,
    };
  }
  xs.sort((p, q) => p - q);
  ys.sort((p, q) => p - q);
  const at = (list: number[], p: number) =>
    list[Math.min(list.length - 1, Math.max(0, Math.round(p * (list.length - 1))))]!;
  const minX = at(xs, 0.06);
  const maxX = at(xs, 0.94);
  const minY = at(ys, 0.03);
  const maxY = at(ys, 0.98);
  if (maxX <= minX || maxY <= minY) {
    return {
      sx: Math.round(a / scale),
      sy: 0,
      sw: Math.max(1, Math.round((b - a) / scale)),
      sh: imgH,
    };
  }
  const padX = Math.round((maxX - minX) * 0.04);
  const padY = Math.round((maxY - minY) * 0.04);
  const sx = Math.max(0, Math.round((minX - padX) / scale));
  const sy = Math.max(0, Math.round((minY - padY) / scale));
  const ex = Math.min(imgW, Math.round((maxX + padX) / scale));
  const ey = Math.min(imgH, Math.round((maxY + padY) / scale));
  return { sx, sy, sw: Math.max(1, ex - sx), sh: Math.max(1, ey - sy) };
}

function clipLabel(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  const chars = [...text];
  while (chars.length > 1 && ctx.measureText(`${chars.join("")}…`).width > maxW) chars.pop();
  return `${chars.join("")}…`;
}

function tracePoly(ctx: CanvasRenderingContext2D, poly: Array<[number, number]>) {
  ctx.beginPath();
  ctx.moveTo(poly[0]![0], poly[0]![1]);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i]![0], poly[i]![1]);
  ctx.closePath();
}

function rayHitPoly(
  cx: number,
  cy: number,
  angle: number,
  poly: Array<[number, number]>,
) {
  const far = 4000;
  const x2 = cx + Math.cos(angle) * far;
  const y2 = cy + Math.sin(angle) * far;
  let best = far;
  let hit: { x: number; y: number } | null = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const point = lineHit(cx, cy, x2, y2, a[0], a[1], b[0], b[1]);
    if (!point) continue;
    const dist = Math.hypot(point.x - cx, point.y - cy);
    if (dist < best) {
      best = dist;
      hit = point;
    }
  }
  return hit;
}

function paintHeat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  const rand = mulberry(seed);
  const cx = x + w * 0.5;
  const cy = y + h * 0.55;
  const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(w, h) * 0.72);
  glow.addColorStop(0, "#ffe98a");
  glow.addColorStop(0.22, "#ff5a1a");
  glow.addColorStop(0.55, "#c4121a");
  glow.addColorStop(1, "#2a0406");
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const reach = Math.max(w, h) * 1.2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(255,236,180,.5)" : "rgba(70,0,0,.4)";
    ctx.lineWidth = i % 2 === 0 ? 3 : 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
    ctx.lineTo(cx + Math.cos(a) * reach, cy + Math.sin(a) * reach);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255, 220, 80, .9)";
  for (let i = 0; i < 5; i++) {
    const sx = x + rand() * w;
    const sy = y + rand() * h;
    spark(ctx, sx, sy, 6 + rand() * 8, "rgba(255,236,160,.9)");
  }
  ctx.restore();
}

function paintGround(
  ctx: CanvasRenderingContext2D,
  area: ComicRect,
  ground: ComicGroundId,
  seed: number,
) {
  const rand = mulberry(seed);
  const cx = area.x + area.w / 2;
  const cy = area.y + area.h / 2;
  if (ground === "night") {
    const sky = ctx.createLinearGradient(0, area.y, 0, area.y + area.h);
    sky.addColorStop(0, "#2a3d66");
    sky.addColorStop(0.5, "#141b2e");
    sky.addColorStop(1, "#07090e");
    ctx.fillStyle = sky;
    ctx.fillRect(area.x, area.y, area.w, area.h);
    const stars = Math.round((area.w * area.h) / 2400);
    for (let i = 0; i < stars; i++) {
      const x = area.x + rand() * area.w;
      const y = area.y + rand() * area.h * 0.78;
      ctx.fillStyle = rand() > 0.82 ? "#f2d48a" : "rgba(255,255,255,.9)";
      const s = rand() > 0.92 ? 2.2 : 1.15;
      ctx.fillRect(x, y, s, s);
    }
    const mr = Math.min(area.w, area.h) * 0.075;
    const mx = area.x + area.w * 0.8;
    const my = area.y + area.h * 0.14;
    ctx.fillStyle = "#f6e7c2";
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a3d66";
    ctx.beginPath();
    ctx.arc(mx + mr * 0.38, my - mr * 0.12, mr * 0.78, 0, Math.PI * 2);
    ctx.fill();
    let x = area.x - 4;
    while (x < area.x + area.w) {
      const bw = 16 + rand() * 34;
      const bh = area.h * (0.1 + rand() * 0.2);
      ctx.fillStyle = "#05070c";
      ctx.fillRect(x, area.y + area.h - bh, bw + 1, bh + 2);
      const lit = rand() > 0.55 ? "#f0c86a" : "#9fd4ff";
      ctx.fillStyle = lit;
      for (let wy = area.y + area.h - bh + 6; wy < area.y + area.h - 5; wy += 8) {
        for (let wx = x + 3; wx < x + bw - 4; wx += 7) {
          if (rand() > 0.5) ctx.fillRect(wx, wy, 2.5, 3.5);
        }
      }
      x += bw;
    }
    return;
  }
  if (ground === "tone") {
    ctx.fillStyle = "#efe6d6";
    ctx.fillRect(area.x, area.y, area.w, area.h);
    const gap = 10;
    for (let y = area.y; y < area.y + area.h; y += gap) {
      const row = Math.floor((y - area.y) / gap);
      for (let x = area.x + (row % 2 ? gap / 2 : 0); x < area.x + area.w; x += gap) {
        const dx = (x - cx) / area.w;
        const dy = (y - cy) / area.h;
        const dist = Math.min(1, Math.hypot(dx, dy) * 1.6);
        ctx.fillStyle = `rgba(20,18,16,${0.18 + dist * 0.55})`;
        ctx.beginPath();
        ctx.arc(x, y, 0.8 + dist * 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }
  if (ground === "ink") {
    const paper = ctx.createLinearGradient(area.x, area.y, area.x + area.w, area.y + area.h);
    paper.addColorStop(0, "#f7f0e2");
    paper.addColorStop(1, "#eadcC4");
    ctx.fillStyle = "#f4ead8";
    ctx.fillRect(area.x, area.y, area.w, area.h);
    ctx.fillStyle = paper;
    ctx.fillRect(area.x, area.y, area.w, area.h);
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "#1a1612";
    for (let i = 0; i < 7; i++) {
      const x = area.x + rand() * area.w;
      const y = area.y + rand() * area.h;
      ctx.beginPath();
      ctx.ellipse(x, y, 10 + rand() * 36, 4 + rand() * 14, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(20,16,12,.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(area.x + rand() * area.w, area.y + rand() * area.h);
      ctx.quadraticCurveTo(
        area.x + rand() * area.w,
        area.y + rand() * area.h,
        area.x + rand() * area.w,
        area.y + rand() * area.h,
      );
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(176, 42, 48, .8)";
    for (let i = 0; i < 14; i++) {
      const x = area.x + rand() * area.w;
      const y = area.y + rand() * area.h;
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + rand() * 7, 2 + rand() * 3, rand() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  ctx.fillStyle = "#f6f1e6";
  ctx.fillRect(area.x, area.y, area.w, area.h);
  paintHeat(ctx, area.x, area.y, area.w, area.h, seed);
}

function paintPageGround(ctx: CanvasRenderingContext2D, w: number, h: number, ground: ComicGroundId) {
  if (ground === "night") {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#243656");
    sky.addColorStop(1, "#07090e");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const rand = mulberry(42);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = rand() > 0.8 ? "#f0d48a" : "rgba(255,255,255,.85)";
      ctx.fillRect(rand() * w, rand() * h, 1.4, 1.4);
    }
  } else if (ground === "tone") {
    ctx.fillStyle = "#e7dfd0";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(20,18,16,.45)";
    for (let y = 6; y < h; y += 12) {
      for (let x = (Math.floor(y / 12) % 2) * 6; x < w; x += 12) {
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (ground === "ink") {
    ctx.fillStyle = "#f3e7d0";
    ctx.fillRect(0, 0, w, h);
    const rand = mulberry(7);
    ctx.fillStyle = "rgba(18,14,10,.8)";
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 12 + rand() * 40, 5 + rand() * 12, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    paintHeat(ctx, 0, 0, w, h, 11);
  }
  ctx.strokeStyle = ground === "night" ? "#f0d48a" : COMIC_INK;
  ctx.lineWidth = ground === "night" ? 10 : 14;
  ctx.strokeRect(8, 8, w - 16, h - 16);
}

function cutStudioWhite(
  img: HTMLImageElement,
  box: { sx: number; sy: number; sw: number; sh: number },
  dw: number,
  dh: number,
) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(dw));
  canvas.height = Math.max(1, Math.round(dh));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, box.sx, box.sy, box.sw, box.sh, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const w = canvas.width;
  const h = canvas.height;
  const seen = new Uint8Array(w * h);
  const qx = new Int32Array(w * h);
  const qy = new Int32Array(w * h);
  let qs = 0;
  let qe = 0;
  const isPaper = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    const alpha = data[i + 3] ?? 0;
    if (alpha < 24) return true;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    return r > 234 && g > 234 && b > 228 && Math.max(r, g, b) - Math.min(r, g, b) < 24;
  };
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const k = y * w + x;
    if (seen[k] || !isPaper(x, y)) return;
    seen[k] = 1;
    qx[qe] = x;
    qy[qe] = y;
    qe += 1;
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  let cleared = 0;
  while (qs < qe) {
    const x = qx[qs]!;
    const y = qy[qs]!;
    qs += 1;
    data[(y * w + x) * 4 + 3] = 0;
    cleared += 1;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  if (cleared > w * h * 0.86) return null;
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function subjectInside(
  img: HTMLImageElement,
  box: { sx: number; sy: number; sw: number; sh: number },
) {
  const maxW = 160;
  const scale = Math.min(1, maxW / Math.max(1, box.sw));
  const w = Math.max(1, Math.round(box.sw * scale));
  const h = Math.max(1, Math.round(box.sh * scale));
  const scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) return box;
  ctx.drawImage(img, box.sx, box.sy, box.sw, box.sh, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let n = 0;
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      const alpha = data[i + 3] ?? 0;
      if (alpha < 28) continue;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      if (r > 242 && g > 242 && b > 236 && Math.max(r, g, b) - Math.min(r, g, b) < 22) continue;
      n += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (n < 12 || maxX <= minX || maxY <= minY) return box;
  const padX = Math.round((maxX - minX) * 0.03);
  const padY = Math.round((maxY - minY) * 0.02);
  const sx = Math.max(0, minX - padX) / scale;
  const sy = Math.max(0, minY - padY) / scale;
  const ex = Math.min(w, maxX + padX) / scale;
  const ey = Math.min(h, maxY + padY) / scale;
  return {
    sx: box.sx + sx,
    sy: box.sy + sy,
    sw: Math.max(1, ex - sx),
    sh: Math.max(1, ey - sy),
  };
}

function insidePoly(poly: Array<[number, number]>, x: number, y: number) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]![0];
    const yi = poly[i]![1];
    const xj = poly[j]![0];
    const yj = poly[j]![1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0001) + xi) hit = !hit;
  }
  return hit;
}

function framePoints(poly: Array<[number, number]>, steps: number, jitter: number, rand: () => number, spike: boolean) {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const push = spike ? (s % 2 === 0 ? jitter : -jitter * 0.2) : (rand() - 0.5) * jitter;
      out.push([a[0] + dx * t + nx * push, a[1] + dy * t + ny * push]);
    }
  }
  return out;
}

function tracePoints(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>) {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.closePath();
}

function drawComicFrame(
  ctx: CanvasRenderingContext2D,
  poly: Array<[number, number]>,
  frame: ComicFrameId,
  seed: number,
  light: boolean,
) {
  const ink = light ? "#f0d48a" : COMIC_INK;
  const rand = mulberry(seed);
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (frame === "double") {
    ctx.lineWidth = 8;
    tracePoly(ctx, poly);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    tracePoly(ctx, insetPoly(poly, 0.93));
    ctx.stroke();
  } else if (frame === "rough") {
    const pts = framePoints(poly, 10, 7, rand, false);
    ctx.lineWidth = 6;
    tracePoints(ctx, pts);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (frame === "spike") {
    const pts = framePoints(poly, 14, 16, rand, true);
    ctx.lineWidth = 3;
    tracePoints(ctx, pts);
    ctx.stroke();
  } else {
    ctx.lineWidth = 9;
    tracePoly(ctx, poly);
    ctx.stroke();
  }
  ctx.restore();
}

function drawComicName(
  ctx: CanvasRenderingContext2D,
  poly: Array<[number, number]>,
  name: string,
  playerId: string,
  _others: Array<Array<[number, number]>>,
  _light: boolean,
  mode: ComicLabelId,
  side: "left" | "right",
  nameStyle: ComicNameStyleId,
) {
  const label = name.trim();
  const id = playerId.trim();
  const title = mode === "both" && !label ? id : label || id;
  if (!title) return;
  const bounds = polyBounds(poly);
  const glyphs = Array.from(title);
  const extra = mode === "both" && id && label ? Array.from(id) : [];
  const size = Math.max(20, Math.min(32, (bounds.h - 28) / Math.max(1, glyphs.length)));
  const x = side === "left" ? bounds.x + size * 0.55 + 12 : bounds.x + bounds.w - size * 0.55 - 12;
  const block = glyphs.length * size + (extra.length ? extra.length * size * 0.58 + 6 : 0);
  const y0 = bounds.y + Math.max(10, (bounds.h - block) / 2) + size * 0.5;
  ctx.save();
  tracePoly(ctx, poly);
  ctx.clip();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const padX = size * 0.42;
  const plateX = x - padX;
  ctx.fillStyle = "rgba(12, 8, 4, .38)";
  ctx.fillRect(plateX, y0 - size * 0.62, padX * 2, block + size * 0.2);
  const rail = side === "left" ? x - size * 0.62 : x + size * 0.62;
  ctx.strokeStyle = "rgba(226, 184, 92, .9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rail, y0 - size * 0.4);
  ctx.lineTo(rail, y0 + block - size * 0.55);
  ctx.stroke();
  const paint = (ch: string, at: number, small: boolean) => {
    const s = small ? Math.max(12, size * 0.55) : size;
    if (nameStyle === "bold") {
      ctx.font = `700 ${s}px 'Noto Sans TC', sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#120c08";
      ctx.strokeText(ch, x, at);
      ctx.fillStyle = "#ffffff";
    } else if (nameStyle === "gold") {
      ctx.font = `700 ${s}px 'Noto Serif TC', serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#3a2208";
      ctx.strokeText(ch, x, at);
      const foil = ctx.createLinearGradient(x, at - s / 2, x, at + s / 2);
      foil.addColorStop(0, "#fff6d0");
      foil.addColorStop(0.45, "#e2b14a");
      foil.addColorStop(1, "#8a5a12");
      ctx.fillStyle = foil;
    } else if (nameStyle === "comic") {
      ctx.font = `900 ${Math.round(s * 1.05)}px 'Noto Sans TC', sans-serif`;
      ctx.lineWidth = 7;
      ctx.strokeStyle = "#0c0a08";
      ctx.strokeText(ch, x, at);
      ctx.fillStyle = "#fffdf6";
    } else {
      ctx.font = `400 ${s}px 'Ma Shan Zheng', 'Noto Serif TC', serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(12,8,4,.88)";
      ctx.strokeText(ch, x, at);
      ctx.fillStyle = "#fff8ea";
    }
    ctx.fillText(ch, x, at);
  };
  glyphs.forEach((ch, index) => paint(ch, y0 + index * size, false));
  if (extra.length) {
    const idY = y0 + glyphs.length * size + 4;
    extra.forEach((ch, index) => paint(ch, idY + index * size * 0.58, true));
  }
  ctx.restore();
}

function paintCoat(ctx: CanvasRenderingContext2D, w: number, h: number, coat: ComicCoatId) {
  if (coat === "off") return;
  ctx.save();
  if (coat === "gloss") {
    ctx.globalCompositeOperation = "screen";
    const band = ctx.createLinearGradient(0, 0, w, h * 0.65);
    band.addColorStop(0, "rgba(255,255,255,0)");
    band.addColorStop(0.46, "rgba(255,255,255,.28)");
    band.addColorStop(0.54, "rgba(255,255,255,0)");
    band.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, w, h);
  } else if (coat === "snow") {
    const rand = mulberry(23);
    for (let i = 0; i < 160; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const arm = 4 + rand() * 9;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      ctx.strokeStyle = `rgba(255,255,255,${0.45 + rand() * 0.45})`;
      ctx.lineWidth = 1.2;
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * arm, Math.sin(ang) * arm);
        ctx.stroke();
      }
      ctx.restore();
    }
  } else if (coat === "fire") {
    /* stars are painted after the panels */
  } else {
    ctx.globalCompositeOperation = "multiply";
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(48,38,28,.7)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function drawComicPanel(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  box: { sx: number; sy: number; sw: number; sh: number; fx?: number } | null,
  rect: ComicPanel,
  index: number,
  ground: ComicGroundId,
  frame: ComicFrameId,
) {
  const bounds = polyBounds(rect.poly);
  ctx.save();
  tracePoly(ctx, rect.poly);
  ctx.clip();
  paintGround(ctx, bounds, ground, 900 + index * 17);
  ctx.restore();
  const cx = rect.poly.reduce((sum, p) => sum + p[0], 0) / rect.poly.length;
  const cy = rect.poly.reduce((sum, p) => sum + p[1], 0) / rect.poly.length;
  ctx.save();
  tracePoly(ctx, rect.poly);
  ctx.clip();
  if (img && box) {
    const subject = subjectInside(img, box);
    const bleed = 1.04;
    const scale = Math.max(rect.w / subject.sw, rect.h / subject.sh) * bleed;
    const pw = subject.sw * scale;
    const ph = subject.sh * scale;
    let dx = rect.x + (rect.w - pw) / 2;
    let dy = rect.y + rect.h * 0.34 - ph * 0.28;
    dx = Math.min(rect.x, Math.max(rect.x + rect.w - pw, dx));
    dy = Math.min(rect.y, Math.max(rect.y + rect.h - ph, dy));
    ctx.drawImage(img, subject.sx, subject.sy, subject.sw, subject.sh, dx, dy, pw, ph);
  } else {
    ctx.fillStyle = COMIC_INK;
    ctx.font = "700 42px 'Noto Serif TC', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", cx, cy);
  }
  ctx.restore();
  drawComicFrame(ctx, rect.poly, frame, 400 + index * 19, ground === "night");
}

function drawVipMark(
  ctx: CanvasRenderingContext2D,
  poly: Array<[number, number]>,
  corner: "tl" | "tr" | "bl" | "br",
) {
  const bounds = polyBounds(poly);
  const size = Math.max(64, Math.min(112, bounds.w * 0.34));
  const left = corner === "tl" || corner === "bl";
  const top = corner === "tl" || corner === "tr";
  const x = left ? bounds.x + size * 0.72 : bounds.x + bounds.w - size * 0.72;
  const y = top ? bounds.y + size * 0.5 : bounds.y + bounds.h - size * 0.5;
  ctx.save();
  tracePoly(ctx, poly);
  ctx.clip();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, size);
  glow.addColorStop(0, "rgba(255, 236, 170, .7)");
  glow.addColorStop(1, "rgba(255, 210, 90, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 1.05, size * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `italic 600 ${Math.round(size * 0.62)}px 'Playfair Display', 'Cinzel', serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#4a2d08";
  ctx.strokeText("MVP", 0, 1);
  const gold = ctx.createLinearGradient(0, -size * 0.3, 0, size * 0.35);
  gold.addColorStop(0, "#fff8dc");
  gold.addColorStop(0.42, "#f0c14a");
  gold.addColorStop(1, "#8d5a12");
  ctx.fillStyle = gold;
  ctx.fillText("MVP", 0, 1);
  ctx.restore();
}

function paintStarCoat(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = mulberry(77);
  ctx.save();
  for (let i = 0; i < 86; i++) {
    const gold = rand() > 0.42;
    spark(
      ctx,
      rand() * w,
      rand() * h,
      2.2 + rand() * 8,
      gold ? "rgba(255,220,140,.95)" : "rgba(255,255,255,.92)",
    );
  }
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = `rgba(255,246,214,${0.28 + rand() * 0.55})`;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 0.5 + rand() * 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function memberIsVip(member: Character) {
  return (member.tags ?? []).some((tag) => {
    const key = tag.trim().toLowerCase();
    return key === "vip" || key === "mvp";
  });
}

function rotateLead<T>(rows: T[], lead: number) {
  if (rows.length <= 1) return rows;
  const index = ((lead % rows.length) + rows.length) % rows.length;
  return [...rows.slice(index), ...rows.slice(0, index)];
}

function drawComicStamp(
  ctx: CanvasRenderingContext2D,
  result: PartyResultId,
  x: number,
  y: number,
) {
  if (result === "off") return;
  const failed = result === "failed";
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.18);
  ctx.strokeStyle = failed ? "rgba(120, 28, 32, .95)" : "rgba(176, 42, 48, .95)";
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.ellipse(0, 0, 336, 124, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 300, 96, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.font = "700 80px 'Cinzel', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(failed ? "FAILED" : "CLEAR", 0, 1);
  ctx.restore();
}

function paintComicPage(ctx: CanvasRenderingContext2D, w: number, h: number, ground: ComicGroundId) {
  paintPageGround(ctx, w, h, ground);
}

async function renderComicParty(members: Character[], opts: PartyPhotoOpts): Promise<Blob> {
  const n = Math.max(1, Math.min(8, members.length));
  const missionTitle = opts.missionTitle?.trim() ?? "";
  const result = opts.result ?? "completed";
  const ground = opts.ground ?? "burst";
  const frame = opts.frame ?? "ink";
  const coat = opts.coat ?? "off";
  const layout = opts.layout ?? "skew";
  const lead = opts.lead ?? 0;
  const markVip = opts.vip === true;
  const label = opts.label ?? "name";
  const nameStyle = opts.nameStyle ?? "brush";
  const slogan = opts.slogan?.trim() ?? "";
  const cast = rotateLead(members.slice(0, n), lead);
  const page = comicPage(Boolean(missionTitle || slogan || result !== "off"), n);
  const portraits = await Promise.all(cast.map((member) => loadZoomPortrait(member)));
  const canvas = document.createElement("canvas");
  canvas.width = page.width;
  canvas.height = page.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("無法繪製合照");
  await waitFonts();
  await document.fonts.load("700 22px Cinzel").catch(() => undefined);
  await document.fonts.load("italic 600 64px 'Playfair Display'").catch(() => undefined);
  await document.fonts.load("400 36px 'Ma Shan Zheng'").catch(() => undefined);

  ctx.fillStyle = ground === "night" ? "#10151f" : "#f6f3ec";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  paintComicPage(ctx, canvas.width, canvas.height, ground);

  const ink = ground === "night" ? "#f6e7c4" : COMIC_INK;
  const rail = 108;
  const board = { ...page.content, w: Math.max(120, page.content.w - rail) };
  ctx.save();
  ctx.translate(canvas.width - rail / 2 - 6, canvas.height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink;
  const city = "CITY OF VELENKA";
  ctx.font = "700 72px 'Cinzel', serif";
  const fit = Math.min(1, (canvas.height * 0.82) / Math.max(1, ctx.measureText(city).width));
  ctx.font = `700 ${Math.round(72 * fit)}px 'Cinzel', serif`;
  ctx.letterSpacing = "0.08em";
  if (ground === "burst") {
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#3a0408";
    ctx.strokeText(city, 0, 0);
    ctx.fillStyle = "#fff1c4";
  } else {
    ctx.fillStyle = ink;
  }
  ctx.fillText(city, 0, 0);
  ctx.letterSpacing = "0";
  ctx.restore();
  const rowY = 78;
  const rowH = 52;
  ctx.save();
  ctx.textBaseline = "middle";
  const status = result === "failed" ? "- Failed" : result === "completed" ? "- Completed" : "";
  ctx.font = "700 26px 'Cinzel', serif";
  const statusW = status ? ctx.measureText(status).width : 0;
  ctx.font = "700 30px 'Noto Serif TC', serif";
  const sloganMax = Math.max(120, board.w * 0.32);
  const sloganLine = slogan ? clipLabel(ctx, slogan, sloganMax) : "";
  const sloganW = sloganLine ? Math.min(sloganMax, ctx.measureText(sloganLine).width) : 0;
  const statusGap = statusW ? statusW + 20 : 0;
  if (missionTitle) {
    const maxW = Math.max(140, board.w - sloganW - statusGap - 48);
    ctx.font = "400 40px 'Ma Shan Zheng', 'Noto Serif TC', cursive";
    const line = clipLabel(ctx, missionTitle, maxW - 36);
    const tw = Math.min(maxW, ctx.measureText(line).width + 36);
    const bx = 36;
    ctx.fillStyle = "#fffaf0";
    ctx.fillRect(bx, rowY, tw, rowH);
    ctx.lineWidth = 3;
    ctx.strokeStyle = COMIC_INK;
    ctx.strokeRect(bx + 0.5, rowY + 0.5, tw, rowH);
    ctx.fillStyle = COMIC_INK;
    ctx.textAlign = "left";
    ctx.fillText(line, bx + 16, rowY + rowH / 2);
    if (status) {
      ctx.font = "700 26px 'Cinzel', serif";
      const statusX = bx + tw + 14;
      const statusY = rowY + rowH / 2;
      if (ground === "burst") {
        ctx.lineWidth = 6;
        ctx.strokeStyle = "#fff6e8";
        ctx.strokeText(status, statusX, statusY);
        ctx.fillStyle = result === "failed" ? "#ff4d4d" : "#7dffb0";
      } else {
        ctx.fillStyle = result === "failed" ? "#a11d2b" : "#1c7a46";
      }
      ctx.fillText(status, statusX, statusY);
    }
  } else if (status) {
    ctx.font = "700 26px 'Cinzel', serif";
    ctx.textAlign = "left";
    ctx.fillStyle = result === "failed" ? "#a11d2b" : "#1c7a46";
    ctx.fillText(status, 36, rowY + rowH / 2);
  }
  if (sloganLine) {
    ctx.font = "700 30px 'Noto Serif TC', serif";
    ctx.textAlign = "right";
    const sloganX = board.x + board.w - 8;
    const sloganY = rowY + rowH / 2;
    if (ground === "burst") {
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#3a0408";
      ctx.strokeText(sloganLine, sloganX, sloganY);
      ctx.fillStyle = "#fff1c4";
    } else {
      ctx.fillStyle = ink;
    }
    ctx.fillText(sloganLine, sloganX, sloganY);
  }
  ctx.restore();

  const frames = comicPanels(portraits.length, board, page.gutter, layout);
  cast.forEach((member, i) => {
    const img = portraits[i] ?? null;
    const box = img ? zoomSource(img) : null;
    drawComicPanel(ctx, img, box, frames[i]!, i, ground, frame);
  });
  if (coat === "fire") paintStarCoat(ctx, canvas.width, canvas.height);
  paintCoat(ctx, canvas.width, canvas.height, coat);
  const light = ground === "night";
  const midX = frames.reduce((sum, frame) => sum + frame.x + frame.w / 2, 0) / Math.max(1, frames.length);
  const midY = frames.reduce((sum, frame) => sum + frame.y + frame.h / 2, 0) / Math.max(1, frames.length);
  cast.forEach((member, i) => {
    const frame = frames[i]!;
    const side = frame.x + frame.w / 2 <= midX ? "left" : "right";
    const others = frames.filter((_, j) => j !== i).map((item) => item.poly);
    drawComicName(
      ctx,
      frame.poly,
      member.name?.trim() || "",
      member.tabId || "",
      others,
      light,
      label,
      side,
      nameStyle,
    );
  });
  cast.forEach((member, i) => {
    if ((markVip && i === 0) || memberIsVip(member)) {
      const frame = frames[i]!;
      const left = frame.x + frame.w / 2 <= midX;
      const top = frame.y + frame.h / 2 <= midY;
      const corner = top ? (left ? "tl" : "tr") : left ? "bl" : "br";
      drawVipMark(ctx, frame.poly, corner);
    }
  });

  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("無法輸出合照"));
    }, "image/png");
  });
}

export async function renderPartyPhoto(
  members: Character[],
  opts: PartyPhotoOpts = {},
): Promise<Blob> {
  if ((opts.design ?? "comic") === "comic") return renderComicParty(members, opts);
  const scene = opts.scene ?? { kind: "preset" as const, id: "hall" as const };
  const gap = opts.gap ?? "pair";
  const sizeId = opts.size ?? "m";
  const namePlace = opts.namePlace ?? "off";
  const nameFont = opts.nameFont ?? "sans";
  const titleFont = opts.titleFont ?? "script";
  const ink = opts.ink ?? "light";
  const stats = opts.stats ?? "black";
  const statSize = opts.statSize ?? "s";
  const fx = opts.fx ?? "petals";
  const outline = opts.outline !== false;
  const missionTitle = opts.missionTitle?.trim() ?? "";
  const result = opts.result ?? "completed";
  const n = Math.max(1, Math.min(8, members.length));
  const portraits = await Promise.all(members.slice(0, n).map((m) => loadPortrait(m)));
  const size = PARTY_SIZES.find((item) => item.id === sizeId) ?? PARTY_SIZES[1]!;
  const figH = Math.round(CANVAS_H * size.ratio);

  const figures: Figure[] = portraits.map((img, i) => {
    if (!img) {
      return { img: null, tw: (height) => Math.round(height * 0.4) };
    }
    const box = trimOpaque(img, Boolean(members[i]?.bodyPortrait));
    return {
      img,
      box,
      tw: (height) => Math.max(40, Math.round((box.sw / box.sh) * height)),
    };
  });
  const widths = figures.map((fig) => fig.tw(figH));
  const { slots, W, H } = layoutLine(widths, figH, gap, namePlace);

  const wantScale = statSize === "l" ? 1.56 : statSize === "m" ? 1.28 : 1;
  const statScale = Math.min(wantScale, (CANVAS_H - 40) / (56 + n * 96));
  const panelW = Math.round(236 * statScale);
  const panelH = Math.round(56 * statScale + n * 96 * statScale);
  let scale = 1;
  if (H > CANVAS_H - 36) scale = (CANVAS_H - 36) / H;
  let canvasW = Math.max(CANVAS_W, Math.ceil(W * scale + 48));
  let ox = (canvasW - W * scale) / 2;
  const oy = CANVAS_H - 18 - H * scale;
  if (stats !== "off" && gap !== "hold") {
    const panelRight = 56 + panelW + 24;
    const left = ox + (slots[0]?.x ?? 0) * scale;
    if (left < panelRight) ox += panelRight - left;
    canvasW = Math.max(canvasW, Math.ceil(ox + W * scale + 36));
  }

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("無法繪製合照");
  await waitFonts();

  ctx.fillStyle = "#1a1210";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const src =
    scene.kind === "custom"
      ? scene.src
      : PARTY_BACKDROPS.find((item) => item.id === scene.id)?.src;
  const photo = src ? await loadImage(src) : null;
  if (photo) drawCover(ctx, photo, canvas.width, canvas.height);
  else {
    const fallback = await loadImage("https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/party-hall.jpg");
    if (fallback) drawCover(ctx, fallback, canvas.width, canvas.height);
  }
  ornateFrame(ctx, canvas.width, canvas.height);

  const placed = figures.map((_, i) => {
    const slot = slots[i]!;
    return {
      x: ox + slot.x * scale,
      y: Math.max(18, oy) + slot.y * scale,
      w: slot.w * scale,
      h: slot.h * scale,
    };
  });
  const copyH = missionTitle || result !== "off" ? 230 : 40;
  const textAvoid: AvoidBox[] = [
    { x: 28, y: 12, w: 800, h: copyH },
    { x: Math.max(0, canvas.width - 620), y: 16, w: 600, h: 200 },
  ];
  const avoid: AvoidBox[] = [
    ...textAvoid,
    ...placed.map((box) => ({
      x: box.x - 8,
      y: box.y - 8,
      w: box.w + 16,
      h: box.h + 16,
    })),
  ];
  if (stats !== "off") {
    const panel = {
      x: 36,
      y: Math.max(16, canvas.height - 52 - panelH) - 12,
      w: panelW + 28,
      h: panelH + 28,
    };
    textAvoid.push(panel);
    avoid.push(panel);
  }
  if (fx === "fireworks" || fx === "stars") {
    drawFx(ctx, canvas.width, canvas.height, fx, avoid, placed);
  } else if (fx === "petals") {
    drawFx(ctx, canvas.width, canvas.height, fx, textAvoid, placed);
  }

  for (let i = 0; i < figures.length; i++) {
    const box = placed[i]!;
    drawFigure(ctx, figures[i]!, box.x, box.y, box.w, box.h, outline);
    drawName(
      ctx,
      members[i]?.name?.trim() || members[i]?.tabId || "",
      box,
      namePlace,
      nameFont,
      ink,
    );
  }
  if (fx === "spotlight") drawFx(ctx, canvas.width, canvas.height, fx, textAvoid, placed);
  drawCityMark(ctx, canvas.width, titleFont, ink);
  if (missionTitle) drawMissionMark(ctx, missionTitle, ink);
  drawResultMark(ctx, result, missionTitle ? 168 : 56);
  if (stats !== "off") {
    drawStatsPanel(
      ctx,
      members.slice(0, n),
      56,
      Math.max(16, canvas.height - 52 - panelH),
      panelW,
      panelH,
      stats,
      statScale,
    );
  }

  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("無法輸出合照"));
    }, "image/png");
  });
}

export function partyPhotoFileName(members: Character[], design: PartyDesignId = "comic") {
  const ids = members.map((m) => m.tabId).filter(Boolean).slice(0, 4).join("-");
  const kind = design === "comic" ? "-comic" : "";
  return `velenka-party${kind}${ids ? `-${ids}` : ""}.png`;
}
