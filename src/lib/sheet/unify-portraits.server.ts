import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { ensureHubLoaded, listHubCharacters } from "./hub.ts";
import { loadCutoutFromDb, saveCutoutToDb } from "./portrait-db.ts";
import { portraitFileKey, type CutoutKind } from "./portrait-url.ts";

const FULL = { w: 752, h: 1822 };
const CLOSE = { w: 768, h: 960 };
const FRAME_REV = "3";
const revPath = join(process.cwd(), ".data/hub/portrait-frame-rev.txt");

function opaqueBox(data: Buffer, w: number, h: number) {
  let left = w;
  let top = h;
  let right = 0;
  let bottom = 0;
  let count = 0;
  let clear = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! < 16) {
        clear += 1;
        continue;
      }
      count += 1;
      if (x < left) left = x;
      if (y < top) top = y;
      if (x > right) right = x;
      if (y > bottom) bottom = y;
    }
  }
  if (!count || right < left || bottom < top) return null;
  return { left, top, width: right - left + 1, height: bottom - top + 1, clear: clear / (w * h) };
}

async function viewOf(bytes: Uint8Array) {
  const { data, info } = await sharp(Buffer.from(bytes))
    .rotate()
    .ensureAlpha()
    .resize({ width: 180, height: 360, fit: "inside", withoutEnlargement: false })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

function bandDiff(data: Buffer, w: number, h: number) {
  const bands = 24;
  const step = h / bands;
  const c0 = Math.floor(w * 0.36);
  const c1 = Math.max(c0 + 1, Math.floor(w * 0.64));
  const side = Math.max(3, Math.floor(w * 0.12));
  const diff: number[] = [];
  for (let i = 0; i < bands; i++) {
    const y0 = Math.min(h - 1, Math.floor(i * step));
    const y1 = Math.min(h, Math.max(y0 + 1, Math.floor((i + 1) * step)));
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y++) {
      let cr = 0;
      let cg = 0;
      let cb = 0;
      let cn = 0;
      for (let x = c0; x < c1; x++) {
        const p = (y * w + x) * 4;
        cr += data[p]!;
        cg += data[p + 1]!;
        cb += data[p + 2]!;
        cn += 1;
      }
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sn = 0;
      for (let x = 0; x < side; x++) {
        const p = (y * w + x) * 4;
        const q = (y * w + (w - 1 - x)) * 4;
        sr += data[p]! + data[q]!;
        sg += data[p + 1]! + data[q + 1]!;
        sb += data[p + 2]! + data[q + 2]!;
        sn += 2;
      }
      const dr = cr / cn - sr / sn;
      const dg = cg / cn - sg / sn;
      const db = cb / cn - sb / sn;
      sum += Math.sqrt(dr * dr + dg * dg + db * db);
      n += 1;
    }
    diff.push(n ? sum / n : 0);
  }
  return diff;
}

function margins(data: Buffer, w: number, h: number) {
  const diff = bandDiff(data, w, h);
  const bands = diff.length;
  let top = 0;
  for (let i = 0; i < bands - 2; i++) {
    const avg = (diff[i]! + diff[i + 1]! + diff[i + 2]!) / 3;
    if (diff[i]! <= 14 || avg <= 14) continue;
    if (i >= 2 && diff.slice(0, i).every((value) => value < 12)) top = Math.max(0, i / bands - 0.02);
    break;
  }
  let end = bands;
  for (let i = bands - 1; i >= 0; i--) {
    if (diff[i]! >= 10) {
      end = i + 1;
      break;
    }
  }
  let bottom = 1;
  if (end <= bands - 2 && end / bands > 0.72) bottom = Math.min(1, end / bands + 0.02);
  if (bottom - top < 0.55) return { top: 0, bottom: 1 };
  return { top, bottom };
}

async function alreadyFull(bytes: Uint8Array) {
  const meta = await sharp(Buffer.from(bytes)).metadata();
  if (meta.width !== FULL.w || meta.height !== FULL.h) return false;
  const view = await viewOf(bytes);
  const box = opaqueBox(view.data, view.w, view.h);
  if (!box) return false;
  return box.top < view.h * 0.04 && box.height / view.h > 0.9;
}

async function alreadyClose(bytes: Uint8Array) {
  const meta = await sharp(Buffer.from(bytes)).metadata();
  return meta.width === CLOSE.w && meta.height === CLOSE.h;
}

async function closeFromFull(full: Buffer) {
  const faceH = Math.max(1, Math.round(FULL.h * 0.28));
  const faceW = Math.max(1, Math.min(FULL.w, Math.round(faceH * (CLOSE.w / CLOSE.h))));
  const faceLeft = Math.max(0, Math.round((FULL.w - faceW) / 2));
  return sharp(full)
    .extract({ left: faceLeft, top: 0, width: faceW, height: Math.min(faceH, FULL.h) })
    .resize(CLOSE.w, CLOSE.h, { fit: "cover", position: "top" })
    .png()
    .toBuffer();
}

async function fitTransparent(bytes: Uint8Array) {
  const rotated = sharp(Buffer.from(bytes)).rotate().ensureAlpha();
  const meta = await rotated.metadata();
  const width = meta.width || 0;
  const height = meta.height || 0;
  const view = await viewOf(bytes);
  const box = opaqueBox(view.data, view.w, view.h);
  if (!box || box.height < 12 || width < 8 || height < 8) return null;
  const sx = width / view.w;
  const sy = height / view.h;
  let left = Math.max(0, Math.floor(box.left * sx));
  let top = Math.max(0, Math.floor(box.top * sy));
  let cropW = Math.max(1, Math.round(box.width * sx));
  let cropH = Math.max(1, Math.round(box.height * sy));
  if (left + cropW > width) cropW = width - left;
  if (top + cropH > height) cropH = height - top;
  const slotH = Math.round(FULL.h * 0.986);
  const dw = Math.max(1, Math.round(cropW * (slotH / cropH)));
  const dh = slotH;
  let place = Math.round((FULL.w - dw) / 2);
  let trimX = 0;
  let trimW = dw;
  if (place < 0) {
    trimX = -place;
    trimW -= trimX;
    place = 0;
  }
  if (place + trimW > FULL.w) trimW = FULL.w - place;
  trimW = Math.max(1, trimW);
  const png = await sharp(Buffer.from(bytes)).rotate().ensureAlpha().png().toBuffer();
  let sprite = await sharp(png).extract({ left, top, width: cropW, height: cropH }).resize(dw, dh, { fit: "fill" }).png().toBuffer();
  if (trimX > 0 || trimW < dw) {
    sprite = await sharp(sprite).extract({ left: trimX, top: 0, width: trimW, height: dh }).png().toBuffer();
  }
  const full = await sharp({
    create: { width: FULL.w, height: FULL.h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: sprite, left: place, top: FULL.h - slotH }])
    .png()
    .toBuffer();
  const close = await closeFromFull(full);
  return { full, close };
}

async function fitScenic(bytes: Uint8Array) {
  const meta = await sharp(Buffer.from(bytes)).rotate().metadata();
  const width = meta.width || 0;
  const height = meta.height || 0;
  if (width < 8 || height < 8) return null;
  const view = await viewOf(bytes);
  const box = opaqueBox(view.data, view.w, view.h);
  if (box && box.clear > 0.08) return fitTransparent(bytes);
  const edge = margins(view.data, view.w, view.h);
  const cropTop = Math.min(height - 8, Math.round(height * edge.top));
  const cropBottom = Math.max(cropTop + 8, Math.round(height * edge.bottom));
  const full = await sharp(Buffer.from(bytes))
    .rotate()
    .extract({ left: 0, top: cropTop, width, height: cropBottom - cropTop })
    .resize(FULL.w, FULL.h, { fit: "cover", position: "centre" })
    .png()
    .toBuffer();
  const close = await closeFromFull(full);
  return { full, close };
}

async function savePng(id: string, kind: CutoutKind, png: Buffer) {
  await saveCutoutToDb(id, kind, new Uint8Array(png), "image/png");
}

function legacyKey(id: string) {
  return id.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "_").replace(/_+/g, "_") || "portrait";
}

async function readPortraitFile(id: string) {
  const keys = [...new Set([portraitFileKey(id), legacyKey(id), id.trim()])];
  const dirs = [join(process.cwd(), ".data/hub/portraits"), "/workspace/.data/hub/portraits", join(process.cwd(), "public/portraits")];
  const exts = ["png", "jpg", "jpeg", "webp"];
  let best: Buffer | null = null;
  for (const dir of dirs) {
    for (const key of keys) {
      for (const ext of exts) {
        try {
          const buf = await readFile(join(dir, `${key}.${ext}`));
          if (buf.byteLength < 32) continue;
          if (!best || buf.byteLength > best.byteLength) best = buf;
        } catch {
          /* next */
        }
      }
    }
  }
  return best;
}

async function ensurePair(id: string, bodyKind: "body" | "worn", zoomKind: "zoom" | "wornzoom", force: boolean) {
  const body = await loadCutoutFromDb(id, bodyKind);
  const zoom = await loadCutoutFromDb(id, zoomKind);
  const portrait = bodyKind === "body" ? await readPortraitFile(id) : null;
  if (!force && body && zoom && (await alreadyFull(body.bytes)) && (await alreadyClose(zoom.bytes))) return false;
  const stored = body?.bytes ?? null;
  const probe = stored ?? portrait;
  if (!probe) return false;
  const view = await viewOf(probe);
  const box = opaqueBox(view.data, view.w, view.h);
  const transparent = Boolean(box && box.clear > 0.08);
  const source = portrait ?? stored;
  if (!source) return false;
  if (!transparent && bodyKind === "body" && !stored && id.toLowerCase() === "amy-01") return false;
  const fitted = transparent ? await fitTransparent(source) : await fitScenic(source);
  if (!fitted) return false;
  await savePng(id, bodyKind, fitted.full);
  await savePng(id, zoomKind, fitted.close);
  return true;
}

let job: Promise<{ fitted: number }> | null = null;

export function unifyPortraitsOnce() {
  if (!job) {
    job = run().catch((error) => {
      job = null;
      throw error;
    });
  }
  return job;
}

async function run() {
  await ensureHubLoaded();
  let force = true;
  try {
    force = (await readFile(revPath, "utf8")).trim() !== FRAME_REV;
  } catch {
    force = true;
  }
  const ids = [...new Set(listHubCharacters().map((row) => row.tabId).filter(Boolean))];
  let fitted = 0;
  for (const id of ids) {
    if (await ensurePair(id, "body", "zoom", force)) fitted += 1;
  }
  await writeFile(revPath, FRAME_REV).catch(() => undefined);
  console.log(`[portrait] unified ${fitted} frames`);
  return { fitted };
}
