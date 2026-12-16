import { stablePortraitUrl } from "./sheet/portrait-url.ts";

export type JobProgress = (value: number, detail?: string) => void;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("讀不到頭像"));
    img.src = src;
  });
}

export async function cropBustFromBody(src: string): Promise<string> {
  const img = await loadImage(src);
  const fitted = fitCanvas(img, 2048, true);
  const image = readCanvas(fitted.canvas);
  const width = image.width;
  const height = image.height;
  const data = image.data;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3]! < 24) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxY <= minY || maxX <= minX) return src;
  const bodyW = maxX - minX;
  const bodyH = maxY - minY;
  const padX = Math.round(bodyW * 0.08);
  const x = Math.max(0, minX - padX);
  const y = Math.max(0, minY - Math.round(bodyH * 0.02));
  const span = Math.min(width - x, bodyW + padX * 2);
  const h = Math.min(height - y, Math.round(bodyH * 0.24));
  const w = Math.min(span, Math.round(h * 0.92));
  const faceX = x + Math.round((span - w) / 2);
  const out = document.createElement("canvas");
  out.width = Math.max(1, w);
  out.height = Math.max(1, h);
  const ctx = out.getContext("2d");
  if (!ctx) return src;
  ctx.drawImage(fitted.canvas, faceX, y, w, h, 0, 0, w, h);
  return out.toDataURL("image/png");
}

function dist2(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

function fitCanvas(img: CanvasImageSource & { width: number; height: number }, max: number, smooth = false) {
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("無法處理頭像");
  ctx.imageSmoothingEnabled = smooth;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas };
}

function readCanvas(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("無法處理頭像");
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function paintImage(image: ImageData) {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("無法處理頭像");
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function canvasBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("無法處理頭像"))), "image/png");
  });
}

function countOpaque(image: ImageData) {
  let n = 0;
  const data = image.data;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 16) n += 1;
  return n;
}

function cornersStillSolid(image: ImageData) {
  const spots = [
    [2, 2],
    [image.width - 3, 2],
    [2, image.height - 3],
    [image.width - 3, image.height - 3],
  ];
  let solid = 0;
  for (const [x, y] of spots) {
    const a = image.data[(y * image.width + x) * 4 + 3]!;
    if (a > 40) solid += 1;
  }
  return solid >= 3;
}

function alreadyCutout(image: ImageData) {
  return !cornersStillSolid(image);
}

function looksHuman(image: ImageData) {
  const w = image.width;
  const h = image.height;
  const data = image.data;
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let n = 0;
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (data[(y * w + x) * 4 + 3]! < 20) continue;
      n += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (n < 40) return false;
  const bw = maxX - minX;
  const bh = maxY - minY;
  return bh > bw * 0.85 && bh > h * 0.35;
}

function peelWhiteRim(image: ImageData, passes = 8) {
  const data = image.data;
  const w = image.width;
  const h = image.height;
  const n = w * h;
  const kill = new Uint8Array(n);
  for (let pass = 0; pass < passes; pass++) {
    let found = 0;
    kill.fill(0);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const idx = row + x;
        const i = idx * 4;
        if (data[i + 3]! < 24) continue;
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        if (r < 214 || g < 214 || b < 200) continue;
        const edge =
          x === 0 ||
          y === 0 ||
          x === w - 1 ||
          y === h - 1 ||
          data[((idx - 1) * 4) + 3]! < 16 ||
          data[((idx + 1) * 4) + 3]! < 16 ||
          data[((idx - w) * 4) + 3]! < 16 ||
          data[((idx + w) * 4) + 3]! < 16;
        if (!edge) continue;
        kill[idx] = 1;
        found++;
      }
    }
    if (!found) break;
    for (let idx = 0; idx < n; idx++) if (kill[idx]) data[idx * 4 + 3] = 0;
  }
}

function defringe(image: ImageData) {
  const data = image.data;
  const w = image.width;
  const h = image.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3]!;
      if (a < 8) continue;
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      if (r < 200 || g < 200 || b < 200) continue;
      let open = a < 240;
      if (!open) {
        const near = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ];
        for (const [nx, ny] of near) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
            open = true;
            break;
          }
          if (data[(ny * w + nx) * 4 + 3]! < 20) {
            open = true;
            break;
          }
        }
      }
      if (!open) continue;
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
    }
  }
}

function punchBackground(image: ImageData) {
  const w = image.width;
  const h = image.height;
  const data = image.data;
  const n = w * h;
  const bg = new Uint8Array(n);
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  let qe = 0;
  const seedT2 = 64 * 64;
  const spreadT2 = 18 * 18;
  const corner = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]! };
  };
  const tl = corner(2, 2);
  const tr = corner(w - 3, 2);
  const trySeed = (x: number, y: number, ref: { r: number; g: number; b: number }) => {
    const idx = y * w + x;
    const i = idx * 4;
    if (data[i + 3]! < 12 || dist2(data[i]!, data[i + 1]!, data[i + 2]!, ref.r, ref.g, ref.b) <= seedT2) {
      seen[idx] = 1;
      bg[idx] = 1;
      queue[qe++] = idx;
    }
  };
  for (let x = 0; x < w; x++) {
    trySeed(x, 0, x < w / 2 ? tl : tr);
    trySeed(x, h - 1, x < w / 2 ? tl : tr);
  }
  for (let y = 1; y < h - 1; y++) {
    trySeed(0, y, tl);
    trySeed(w - 1, y, tr);
  }
  let qs = 0;
  while (qs < qe) {
    const idx = queue[qs++]!;
    const x = idx % w;
    const y = (idx / w) | 0;
    const pi = idx * 4;
    const neigh = [idx - 1, idx + 1, idx - w, idx + w];
    for (const next of neigh) {
      if (next < 0 || next >= n || seen[next]) continue;
      const nx = next % w;
      const ny = (next / w) | 0;
      if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
      seen[next] = 1;
      const ni = next * 4;
      if (
        data[ni + 3]! < 12 ||
        dist2(data[ni]!, data[ni + 1]!, data[ni + 2]!, data[pi]!, data[pi + 1]!, data[pi + 2]!) <= spreadT2
      ) {
        bg[next] = 1;
        queue[qe++] = next;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    if (bg[i]) data[i * 4 + 3] = 0;
  }
}

function neuralTracker(onProgress?: JobProgress) {
  let timer = 0;
  const stop = () => window.clearInterval(timer);
  const emit = (value: number, detail: string) => onProgress?.(value, detail);
  const creep = (from: number, cap: number, detail: string) => {
    let value = from;
    stop();
    timer = window.setInterval(() => {
      value = Math.min(cap, value + (cap - value) * 0.08);
      emit(value, detail);
    }, 400);
  };
  return {
    stop,
    progress: (key: string, current: number, total: number) => {
      if (key === "compute:decode") {
        stop();
        emit(0.34, "讀取圖片");
        return;
      }
      if (key === "compute:inference") {
        emit(0.38, "去背運算");
        creep(0.38, 0.8, "去背運算");
        return;
      }
      if (key === "compute:mask") {
        stop();
        emit(0.86, "套上遮罩");
        return;
      }
      if (key === "compute:encode") {
        stop();
        const frac = total > 0 ? current / total : 1;
        emit(0.9 + frac * 0.06, frac >= 1 ? "輸出圖片" : "寫出圖片");
      }
    },
  };
}

async function cutoutLib() {
  return import(
    /* @vite-ignore */
    "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/dist/index.mjs"
  ) as Promise<{
    preload: (config?: { model?: string }) => Promise<void>;
    removeBackground: (src: Blob | string, config?: Record<string, unknown>) => Promise<Blob>;
  }>;
}

export function preloadCutout() {
  if (typeof window === "undefined") return;
  void cutoutLib()
    .then(({ preload }) => preload({ model: "isnet" }))
    .catch(() => undefined);
}

async function neuralCutout(src: Blob | string, onProgress?: JobProgress): Promise<HTMLImageElement> {
  const { removeBackground } = await cutoutLib();
  const track = neuralTracker(onProgress);
  try {
    const blob = await removeBackground(src, {
      model: "isnet",
      output: { format: "image/png", quality: 1 },
      progress: track.progress,
    });
    onProgress?.(0.97, "整理邊緣");
    const url = URL.createObjectURL(blob);
    try {
      return await loadImage(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  } finally {
    track.stop();
  }
}

async function safeCutoutCanvas(source: HTMLCanvasElement, onProgress?: JobProgress) {
  try {
    const blob = await canvasBlob(source);
    const img = await neuralCutout(blob, onProgress);
    const fitted = fitCanvas(img, Math.max(source.width, source.height));
    const image = readCanvas(fitted.canvas);
    const kept = countOpaque(image) / Math.max(1, source.width * source.height);
    const clear = !cornersStillSolid(image);
    if (kept >= 0.08 && (looksHuman(image) || clear)) {
      if (!clear && !alreadyCutout(image)) punchBackground(image);
      defringe(image);
      hardenEdges(image);
      onProgress?.(0.98, "收邊");
      return paintImage(image);
    }
  } catch {
    /* use the edge flood below */
  }
  onProgress?.(0.7, "改用邊緣去背");
  const punched = readCanvas(source);
  if (!alreadyCutout(punched)) punchBackground(punched);
  defringe(punched);
  hardenEdges(punched);
  return paintImage(punched);
}

function hardenEdges(image: ImageData) {
  const data = image.data;
  const w = image.width;
  const h = image.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3]!;
      const light = data[i]! > 214 && data[i + 1]! > 214 && data[i + 2]! > 214;
      if (a < 170 || (light && a < 250)) data[i + 3] = 0;
      else data[i + 3] = 255;
    }
  }
}

function encodeCutout(img: HTMLImageElement, max: number) {
  const fitted = fitCanvas(img, max);
  const image = readCanvas(fitted.canvas);
  hardenEdges(image);
  paintImage(image);
  const ctx = fitted.canvas.getContext("2d");
  ctx?.putImageData(image, 0, 0);
  return fitted.canvas.toDataURL("image/png");
}

let cutoutTail: Promise<void> = Promise.resolve();

function oneCutoutAtATime<T>(work: () => Promise<T>): Promise<T> {
  const run = cutoutTail.then(work, work);
  cutoutTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function cutoutFromSrc(src: string, max = 720, onProgress?: JobProgress): Promise<string> {
  return oneCutoutAtATime(async () => {
    onProgress?.(0.02, "讀取圖片");
    const img = await loadImage(src);
    onProgress?.(0.06, "準備去背");
    const fitted = fitCanvas(img, Math.max(max, 960));
    const cut = await safeCutoutCanvas(fitted.canvas, onProgress);
    onProgress?.(0.99, "儲存");
    const out = await loadImage(cut.toDataURL("image/png"));
    return encodeCutout(out, max);
  });
}

export async function cutoutFlatScreen(src: string, max = 2048): Promise<string> {
  const img = await loadImage(src);
  const fitted = fitCanvas(img, max, true);
  const image = readCanvas(fitted.canvas);
  const w = image.width;
  const h = image.height;
  const data = image.data;
  const n = w * h;
  const screenAt = (i: number) => {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    if (dist2(r, g, b, 0, 177, 64) <= 80 * 80) return true;
    return g > 110 && g > r + 40 && g > b + 28 && r < 160;
  };
  const bg = new Uint8Array(n);
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  let qe = 0;
  const push = (x: number, y: number) => {
    const idx = y * w + x;
    if (seen[idx]) return;
    seen[idx] = 1;
    if (data[idx * 4 + 3]! < 12 || screenAt(idx * 4)) {
      bg[idx] = 1;
      queue[qe++] = idx;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    push(0, y);
    push(w - 1, y);
  }
  let qs = 0;
  while (qs < qe) {
    const idx = queue[qs++]!;
    const x = idx % w;
    const y = (idx / w) | 0;
    const nexts = [idx - 1, idx + 1, idx - w, idx + w];
    for (const next of nexts) {
      if (next < 0 || next >= n || seen[next]) continue;
      const nx = next % w;
      const ny = (next / w) | 0;
      if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
      seen[next] = 1;
      if (screenAt(next * 4)) {
        bg[next] = 1;
        queue[qe++] = next;
      }
    }
  }
  let removed = 0;
  for (let i = 0; i < n; i++) {
    if (!bg[i]) continue;
    data[i * 4 + 3] = 0;
    removed++;
  }
  if (removed < n * 0.05) {
    for (let i = 0; i < data.length; i += 4) {
      if (screenAt(i)) data[i + 3] = 0;
    }
  }
  for (let pass = 0; pass < 4; pass++) {
    const kill: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (data[i + 3]! < 20 || !screenAt(i)) continue;
        const near = [i - 4, i + 4, i - w * 4, i + w * 4];
        if (near.some((j) => j >= 0 && j < data.length && data[j + 3]! < 20)) kill.push(i);
      }
    }
    for (const i of kill) data[i + 3] = 0;
  }
  peelWhiteRim(image);
  return paintImage(image).toDataURL("image/png");
}

export async function shrinkDataUrl(src: string, maxChars = 9_000_000, floor = 1600): Promise<string> {
  if (src.length <= maxChars) return src;
  const img = await loadImage(src);
  let max = Math.max(img.width, img.height);
  let current = src;
  while (current.length > maxChars && max > floor) {
    max = Math.max(floor, Math.round(max * 0.82));
    current = fitCanvas(img, max, true).canvas.toDataURL("image/png");
    if (max === floor) break;
  }
  return current;
}

export async function cutoutPortrait(id: string, src: string | null, onProgress?: JobProgress) {
  const url = stablePortraitUrl(id, src);
  if (!url) throw new Error("沒有頭像");
  return cutoutFromSrc(url, 960, onProgress);
}

export function paintCleanCutout(img: HTMLImageElement) {
  const fitted = fitCanvas(img, 1400);
  const image = readCanvas(fitted.canvas);
  if (!alreadyCutout(image)) punchBackground(image);
  defringe(image);
  peelWhiteRim(image);
  return paintImage(image);
}

function opaqueRatio(image: ImageData) {
  return countOpaque(image) / Math.max(1, image.width * image.height);
}

export async function prepareCutoutCanvas(img: HTMLImageElement) {
  const fitted = fitCanvas(img, 960);
  const quick = readCanvas(fitted.canvas);
  if (!alreadyCutout(quick)) punchBackground(quick);
  defringe(quick);
  const dirty = cornersStillSolid(quick) || opaqueRatio(quick) > 0.86;
  if (!dirty) return paintImage(quick);
  try {
    const blob = await canvasBlob(fitted.canvas);
    const cut = await neuralCutout(blob);
    const again = fitCanvas(cut, 960);
    const data = readCanvas(again.canvas);
    defringe(data);
    return paintImage(data);
  } catch {
    return paintImage(quick);
  }
}

export async function fitBodyHeight(src: string, cm: number): Promise<string> {
  const img = await loadImage(src);
  const scan = document.createElement("canvas");
  scan.width = img.width;
  scan.height = img.height;
  const ctx = scan.getContext("2d", { willReadFrequently: true });
  if (!ctx) return src;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, scan.width, scan.height).data;
  let minX = scan.width;
  let minY = scan.height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < scan.height; y++) {
    for (let x = 0; x < scan.width; x++) {
      if (data[(y * scan.width + x) * 4 + 3]! < 16) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX <= minX || maxY <= minY) return src;
  const sw = maxX - minX + 1;
  const sh = maxY - minY + 1;
  const W = 1200;
  const H = 2048;
  const fill = Math.min(0.98, Math.max(0.5, (cm / 190) * 0.98));
  let dh = Math.min(sh, Math.round(H * fill));
  let dw = Math.round(sw * (dh / sh));
  if (dw > W * 0.92) {
    dw = Math.round(W * 0.92);
    dh = Math.min(sh, Math.round(sh * (dw / sw)));
  }
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const paint = out.getContext("2d");
  if (!paint) return src;
  paint.imageSmoothingEnabled = true;
  paint.imageSmoothingQuality = "high";
  paint.clearRect(0, 0, W, H);
  paint.drawImage(img, minX, minY, sw, sh, Math.round((W - dw) / 2), H - dh - Math.round(H * 0.01), dw, dh);
  const fitted = readCanvas(out);
  hardenEdges(fitted);
  paint.putImageData(fitted, 0, 0);
  return out.toDataURL("image/png");
}
