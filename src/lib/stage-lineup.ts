import { paintCleanCutout } from "@/lib/portrait-cutout";

const OUT_W = 720;
const OUT_H = 860;
const cache = new Map<string, Promise<string>>();

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("讀不到特寫"));
    img.src = src;
  });
}

function boundsOf(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3]! < 28) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxY <= minY || maxX <= minX) return null;
  return { minX, minY, maxX, maxY };
}

function frameCutout(canvas: HTMLCanvasElement, full: boolean, bottom: boolean) {
  const bounds = boundsOf(canvas);
  const out = document.createElement("canvas");
  out.width = OUT_W;
  out.height = OUT_H;
  const ctx = out.getContext("2d");
  if (!ctx || !bounds) return canvas.toDataURL("image/png");
  const pad = 12;
  const x = Math.max(0, bounds.minX - pad);
  const y = Math.max(0, bounds.minY - pad);
  const w = Math.min(canvas.width - x, bounds.maxX - bounds.minX + pad * 2);
  let h = Math.min(canvas.height - y, bounds.maxY - bounds.minY + pad * 2);
  if (!full) {
    const bust = w * 1.25;
    if (h > bust) h = bust;
  }
  const scale = Math.min(OUT_W / w, OUT_H / h);
  const dw = w * scale;
  const dh = h * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, x, y, w, h, (OUT_W - dw) / 2, bottom ? OUT_H - dh : 8, dw, dh);
  return out.toDataURL("image/png");
}

export function lineupPortrait(src: string, bottom = false) {
  const key = `${bottom ? "b" : "t"}:${src}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const job = (async () => {
    const img = await loadImage(src);
    return frameCutout(paintCleanCutout(img), src.includes("kind=body"), bottom);
  })().catch(() => src);
  cache.set(key, job);
  return job;
}