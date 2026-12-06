import { normalizeRank, type RankId } from "./rank-theme.ts";
import { stressUntilCollapse } from "./sheet/parse.ts";
import { stablePortraitUrl } from "./sheet/portrait-url.ts";
import type { Character } from "./sheet/types.ts";

const W = 1080;
const H = 1350;
const INNER = { l: 64, t: 64, r: 1016, b: 1286 };

type Palette = {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  hp: string;
  energy: string;
  stress: string;
};

const RANK_PALETTE: Record<RankId, Palette> = {
  貴族: {
    bg: "#1c1210",
    surface: "#2a1a16",
    ink: "#f3e6c4",
    muted: "#d4b46a",
    accent: "#c9a227",
    hp: "#e07060",
    energy: "#d4b46a",
    stress: "#c9a227",
  },
  菁英: {
    bg: "#d5dee8",
    surface: "#f4f7fb",
    ink: "#1a2430",
    muted: "#3a5068",
    accent: "#2a4a6a",
    hp: "#b4443c",
    energy: "#2a6a78",
    stress: "#8a7040",
  },
  香戶: {
    bg: "#1a100c",
    surface: "#2c1c14",
    ink: "#f2dcc4",
    muted: "#d08058",
    accent: "#c44c28",
    hp: "#e06048",
    energy: "#d08050",
    stress: "#c9a060",
  },
  平民: {
    bg: "#e4d4b4",
    surface: "#f7f0de",
    ink: "#2c2418",
    muted: "#5c4a32",
    accent: "#3d6a5c",
    hp: "#c4473c",
    energy: "#3d6a5c",
    stress: "#b07a22",
  },
  山民: {
    bg: "#141c16",
    surface: "#1c2820",
    ink: "#dce8d4",
    muted: "#8aac88",
    accent: "#6a9a68",
    hp: "#d07060",
    energy: "#6a9a68",
    stress: "#c4a060",
  },
  貧民: {
    bg: "#161310",
    surface: "#221c18",
    ink: "#e4d8cc",
    muted: "#b88868",
    accent: "#c06038",
    hp: "#c05040",
    energy: "#8a8870",
    stress: "#c08040",
  },
};

function paletteFor(origin: string): Palette {
  return RANK_PALETTE[normalizeRank(origin) || "平民"];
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

function dash(value: string | undefined) {
  const t = (value ?? "").trim();
  return t || "—";
}

function field(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  value: string,
  ink: string,
  muted: string,
) {
  ctx.textAlign = "left";
  ctx.letterSpacing = "0";
  ctx.font = "500 22px 'Noto Sans TC', sans-serif";
  ctx.fillStyle = muted;
  ctx.fillText(`${label}：`, x, y);
  ctx.fillStyle = ink;
  ctx.font = "600 26px 'Noto Serif TC', serif";
  ctx.fillText(value, x + 108, y, 300);
}

function bar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  label: string,
  current: number,
  max: number,
  color: string,
  ink: string,
) {
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.7;
  ctx.font = "500 20px 'Noto Sans TC', sans-serif";
  ctx.fillText(`${label}  ${current} / ${max}`, x, y);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.18;
  ctx.fillRect(x, y + 10, w, 10);
  ctx.globalAlpha = 1;
  const fill = max > 0 ? Math.max(0, Math.min(1, current / max)) : 0;
  ctx.fillRect(x, y + 10, w * fill, 10);
}

function drawSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  const color = "#b42318";
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.12);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.letterSpacing = "0.14em";
  ctx.font = "700 26px 'Noto Serif TC', serif";
  ctx.fillText("瓦倫卡", 0, -12);
  ctx.font = "700 22px 'Noto Serif TC', serif";
  ctx.fillText("市政廳", 0, 18);
  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const ch of text) {
    const trial = line + ch;
    if (line && ctx.measureText(trial).width > maxW) {
      lines.push(line);
      line = ch;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ["—"];
}

/** Shrink the type until the whole paragraph sits above `bottom`. */
function fillFitted(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  bottom: number,
) {
  let size = 24;
  let lineH = 34;
  let lines = [text];
  while (size > 8) {
    ctx.font = `500 ${size}px 'Noto Serif TC', serif`;
    lineH = Math.round(size * 1.42);
    lines = wrapLines(ctx, text, maxW);
    if (y + (lines.length - 1) * lineH <= bottom) break;
    size -= 1;
  }
  ctx.font = `500 ${size}px 'Noto Serif TC', serif`;
  const room = bottom - y;
  const need = (lines.length - 1) * lineH;
  if (lines.length > 1 && need > room) lineH = room / (lines.length - 1);
  for (let i = 0; i < lines.length; i += 1) {
    ctx.fillText(lines[i] ?? "", x, y + i * lineH);
  }
}

function flourish(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + s * 0.4, y - s * 0.8, x + s * 1.1, y - s * 0.2, x + s, y + s * 0.15);
  ctx.bezierCurveTo(x + s * 0.55, y + s * 0.55, x + s * 0.15, y + s * 0.2, x, y);
  ctx.stroke();
}

function drawRankOrnament(
  ctx: CanvasRenderingContext2D,
  rank: RankId,
  pal: Palette,
) {
  const x = 748;
  const y = 78;
  const w = 248;
  const h = 118;
  ctx.save();
  ctx.strokeStyle = pal.accent;
  ctx.fillStyle = pal.accent;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.78;

  if (rank === "貴族") {
    ctx.strokeRect(x + 6, y + 8, w - 12, h - 16);
    ctx.strokeRect(x + 16, y + 18, w - 32, h - 36);
    flourish(ctx, x + 28, y + 58, 64);
    flourish(ctx, x + 220, y + 58, -64);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + 28);
    ctx.lineTo(x + w / 2 + 14, y + 54);
    ctx.lineTo(x + w / 2, y + 80);
    ctx.lineTo(x + w / 2 - 14, y + 54);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 54, 6, 0, Math.PI * 2);
    ctx.stroke();
  } else if (rank === "菁英") {
    for (let i = 0; i < 4; i += 1) {
      ctx.strokeRect(x + 16 + i * 8, y + 14 + i * 7, w - 32 - i * 16, h - 28 - i * 14);
    }
    ctx.beginPath();
    ctx.moveTo(x + 28, y + h / 2);
    ctx.lineTo(x + w - 28, y + h / 2);
    ctx.moveTo(x + w / 2, y + 22);
    ctx.lineTo(x + w / 2, y + h - 22);
    ctx.stroke();
  } else if (rank === "香戶") {
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 58, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 58, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 44, y + 58);
    ctx.quadraticCurveTo(x + 88, y + 10, x + w / 2, y + 34);
    ctx.quadraticCurveTo(x + 172, y + 10, x + w - 44, y + 58);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 10, y + 70);
    ctx.quadraticCurveTo(x + w / 2, y + 92, x + w / 2 + 10, y + 70);
    ctx.stroke();
  } else if (rank === "平民") {
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + 18, y + 20 + i * 14);
      ctx.lineTo(x + w - 18, y + 20 + i * 14);
      ctx.stroke();
    }
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + 22 + i * 28, y + 18);
      ctx.lineTo(x + 8 + i * 28, y + h - 18);
      ctx.stroke();
    }
  } else if (rank === "山民") {
    ctx.beginPath();
    ctx.moveTo(x + 18, y + 100);
    ctx.lineTo(x + 70, y + 36);
    ctx.lineTo(x + 108, y + 72);
    ctx.lineTo(x + 156, y + 22);
    ctx.lineTo(x + 198, y + 80);
    ctx.lineTo(x + 230, y + 50);
    ctx.lineTo(x + 230, y + 100);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 70, y + 36);
    ctx.lineTo(x + 82, y + 56);
    ctx.lineTo(x + 58, y + 56);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.globalAlpha = 0.42;
    for (const [cx, cy, r] of [
      [x + 64, y + 46, 26],
      [x + 138, y + 34, 16],
      [x + 196, y + 68, 30],
      [x + 92, y + 84, 20],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.7, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(x + 18, y + 20);
    ctx.lineTo(x + w - 32, y + 26);
    ctx.lineTo(x + w - 18, y + h - 20);
    ctx.lineTo(x + 32, y + h - 16);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawRightFiligree(ctx: CanvasRenderingContext2D, pal: Palette) {
  ctx.save();
  ctx.strokeStyle = pal.accent;
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.4;

  const x = 348;
  const y = 118;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + 80, y - 28, x + 160, y + 36, x + 250, y - 4);
  ctx.bezierCurveTo(x + 300, y - 22, x + 330, y + 18, x + 360, y + 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 22);
  ctx.bezierCurveTo(x + 90, y + 48, x + 170, y - 8, x + 260, y + 28);
  ctx.bezierCurveTo(x + 310, y + 44, x + 340, y + 8, x + 358, y + 20);
  ctx.stroke();

  for (const [cx, cy, r] of [
    [x + 70, y + 6, 5],
    [x + 150, y + 18, 4],
    [x + 230, y + 2, 6],
    [x + 310, y + 16, 4],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - r - 6);
    ctx.quadraticCurveTo(cx + 8, cy - 2, cx, cy + r + 6);
    ctx.quadraticCurveTo(cx - 8, cy - 2, cx, cy - r - 6);
    ctx.stroke();
  }

  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.moveTo(INNER.r - 28, 220);
  ctx.lineTo(INNER.r - 28, 760);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(INNER.r - 38, 230);
  ctx.lineTo(INNER.r - 38, 750);
  ctx.stroke();
  for (const dy of [280, 380, 480, 580, 680]) {
    ctx.beginPath();
    ctx.moveTo(INNER.r - 33, dy);
    ctx.lineTo(INNER.r - 22, dy + 10);
    ctx.lineTo(INNER.r - 33, dy + 20);
    ctx.lineTo(INNER.r - 44, dy + 10);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

export async function renderCitizenCard(
  character: Character,
  missions: string[] = [],
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("無法繪製公民卡");
  await document.fonts.ready.catch(() => undefined);

  const pal = paletteFor(character.origin);
  const rank = normalizeRank(character.origin) || "平民";

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = pal.surface;
  ctx.fillRect(48, 48, W - 96, H - 96);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(INNER.l, INNER.t, INNER.r - INNER.l, INNER.b - INNER.t);
  ctx.strokeStyle = pal.ink;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1;
  ctx.strokeRect(78, 78, W - 156, H - 156);
  ctx.globalAlpha = 1;

  ctx.fillStyle = pal.muted;
  ctx.font = "500 22px 'Noto Sans TC', sans-serif";
  ctx.letterSpacing = "0.28em";
  ctx.textAlign = "left";
  ctx.fillText("瓦倫卡城", 108, 132);
  ctx.fillStyle = pal.ink;
  ctx.font = "700 52px 'Noto Serif TC', serif";
  ctx.letterSpacing = "0.18em";
  ctx.fillText("公民卡", 108, 192);

  drawRightFiligree(ctx, pal);
  drawRankOrnament(ctx, rank, pal);

  const portraitSrc = stablePortraitUrl(character.tabId, character.portrait);
  const photoX = 108;
  const photoY = 226;
  const photoW = 400;
  const photoH = 520;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(photoX, photoY, photoW, photoH);
  if (portraitSrc) {
    const img = await loadImage(portraitSrc);
    if (img) {
      const ratio = photoW / photoH;
      const srcRatio = img.width / img.height;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (srcRatio > ratio) {
        sw = img.height * ratio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / ratio;
      }
      ctx.drawImage(img, sx, sy, sw, sh, photoX, photoY, photoW, photoH);
    }
  }
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(photoX + 0.5, photoY + 0.5, photoW - 1, photoH - 1);

  const textX = 572;
  ctx.fillStyle = pal.muted;
  ctx.font = "500 18px 'Noto Sans TC', sans-serif";
  ctx.letterSpacing = "0.18em";
  ctx.fillText(`檔案 ${character.tabId}`, textX, 258);
  ctx.fillStyle = pal.ink;
  ctx.font = "700 52px 'Noto Serif TC', serif";
  ctx.letterSpacing = "0";
  ctx.fillText((character.name || character.tabId).slice(0, 12), textX, 328, 420);

  const art = [character.elementIcon, character.elementName].filter(Boolean).join(" ");
  const rows: [string, string][] = [
    ["年齡", dash(character.age)],
    ["性別", dash(character.gender)],
    ["階層", dash(character.origin)],
    ["職業", dash(character.occupation)],
    ["隸屬", dash(character.affiliation)],
    ["術系", dash(art)],
    ["立場", dash(character.legality)],
    ["傾向", dash(character.alignment)],
    ["資產", dash(character.wealth)],
  ];
  rows.forEach(([label, value], i) => {
    field(ctx, textX, 368 + i * 42, label, value, pal.ink, pal.muted);
  });

  const traits = (character.traits?.length ? character.traits : character.personality ?? [])
    .filter(Boolean)
    .slice(0, 4);
  ctx.fillStyle = pal.muted;
  ctx.font = "500 22px 'Noto Sans TC', sans-serif";
  ctx.fillText("性格：", 108, 800);
  ctx.fillStyle = pal.ink;
  ctx.font = "600 28px 'Noto Serif TC', serif";
  ctx.fillText(traits.length ? traits.join("  ·  ") : "—", 200, 800, 760);

  bar(ctx, 108, 850, 200, "生命", character.hp?.current ?? 0, character.hp?.max ?? 0, pal.hp, pal.ink);
  bar(ctx, 328, 850, 200, "能量", character.energy?.current ?? 0, character.energy?.max ?? 0, pal.energy, pal.ink);
  bar(ctx, 548, 850, 200, "壓力", character.stress?.current ?? 0, character.stress?.max ?? 0, pal.stress, pal.ink);

  const untilBreak = stressUntilCollapse(
    character.stress?.current ?? 0,
    character.stress?.max ?? 0,
    character.stressTemp ?? 0,
  );
  ctx.fillStyle = pal.muted;
  ctx.font = "500 18px 'Noto Sans TC', sans-serif";
  ctx.fillText("距離崩潰：", 798, 850);
  ctx.fillStyle = pal.ink;
  ctx.font = "700 26px 'Noto Serif TC', serif";
  ctx.fillText(`${untilBreak} 點`, 798, 882);

  const bio = (character.bio || "").replace(/\s+/g, " ").trim();
  ctx.fillStyle = pal.muted;
  ctx.font = "500 22px 'Noto Sans TC', sans-serif";
  ctx.letterSpacing = "0";
  ctx.textAlign = "left";
  ctx.fillText("背景：", 108, 930);
  ctx.fillStyle = pal.ink;
  fillFitted(ctx, bio || "—", 108, 968, 630, 1120);

  ctx.fillStyle = pal.muted;
  ctx.font = "500 22px 'Noto Sans TC', sans-serif";
  ctx.fillText("已完成任務：", 760, 930);
  ctx.fillStyle = pal.ink;
  ctx.font = "600 22px 'Noto Serif TC', serif";
  const names = missions.filter(Boolean).slice(0, 5);
  if (names.length === 0) {
    ctx.fillText("—", 760, 968);
  } else {
    names.forEach((name, i) => {
      ctx.fillText(name, 760, 968 + i * 32, 220);
    });
  }

  ctx.beginPath();
  ctx.moveTo(108, 1144);
  ctx.lineTo(760, 1144);
  ctx.strokeStyle = pal.accent;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.muted;
  ctx.font = "500 20px 'Noto Sans TC', sans-serif";
  ctx.letterSpacing = "0.12em";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("瓦倫卡市政廳 · 公民檔案室", 108, 1194);
  drawSeal(ctx, INNER.r - 102, INNER.b - 102);

  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("無法匯出圖片"))),
      "image/png",
    );
  });
}

export function cardFileName(character: Character) {
  const id = character.tabId.replace(/[^\w.-]+/g, "_") || "citizen";
  return `velenka-${id}.png`;
}
