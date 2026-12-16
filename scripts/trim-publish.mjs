import { readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";

const SOURCE_BUDGET = 85e6;
const OUTPUT_BUDGET = 90e6;
const OUTPUT_TARGET = 78e6;
const SKIP_DIRS = new Set([".git", "node_modules", ".vercel", "screenshots", "artifacts", "dist", ".output", "exports", "attachments", ".data"]);

function walk(dir, files = []) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, files);
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

function uploadableBytes() {
  let total = 0;
  for (const path of walk(".")) {
    const rel = path.replace(/^\.\//, "");
    if (rel.startsWith("public/downloads/") || rel.startsWith("public/shots") || rel.endsWith(".log")) continue;
    try {
      total += statSync(path).size;
    } catch {
      /* gone */
    }
  }
  return total;
}

async function compress(files, { maxBytes, maxWidth, palette, ratio = 0.9, quality }) {
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    console.log("[trim] image compressor is not installed; left files as they are");
    return 0;
  }
  const pngQuality = quality ?? (palette ? 62 : 74);
  let saved = 0;
  for (const path of files) {
    const ext = extname(path).toLowerCase();
    if (![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) continue;
    let before = 0;
    try {
      before = statSync(path).size;
    } catch {
      continue;
    }
    if (before < maxBytes) continue;
    try {
      const meta = await sharp(path, { failOn: "none" }).metadata();
      let pipeline = sharp(path, { failOn: "none" }).rotate();
      const isMap = path.includes("/maps/") || path.includes(`${join("maps", "")}`);
      const limit = isMap && quality == null ? Math.max(maxWidth, 1400) : maxWidth;
      if ((meta.width || 0) > limit) pipeline = pipeline.resize({ width: limit, withoutEnlargement: true });
      const out = ext === ".png"
        ? await pipeline.png({ compressionLevel: 9, quality: pngQuality, effort: 7, palette }).toBuffer()
        : ext === ".webp"
          ? await pipeline.webp({ quality: pngQuality }).toBuffer()
          : await pipeline.jpeg({ quality: Math.min(74, pngQuality + 4), mozjpeg: true }).toBuffer();
      if (out.length < before * ratio) {
        writeFileSync(path, out);
        saved += before - out.length;
        console.log(`[trim] ${path} ${(before / 1e6).toFixed(2)}MB -> ${(out.length / 1e6).toFixed(2)}MB`);
      }
    } catch (error) {
      console.log(`[trim] skipped ${path}: ${error.message}`);
    }
  }
  return saved;
}

const outputMode = process.argv.includes("--output");
if (!outputMode) {
  let total = uploadableBytes();
  if (total > 70e6) {
    await compress(walk("public"), { maxBytes: 900 * 1024, maxWidth: 1600, palette: false });
    await compress(walk(join("public", "cutouts")), { maxBytes: 80 * 1024, maxWidth: 1400, palette: false, ratio: 0.85, quality: 72 });
    await compress(walk(join("public", "spells", "storyboards")), { maxBytes: 70 * 1024, maxWidth: 800, palette: false, ratio: 0.8, quality: 36 });
    total = uploadableBytes();
  }
  if (total > SOURCE_BUDGET) {
    console.log(`[trim] still ${(total / 1e6).toFixed(1)}MB, compressing harder`);
    await compress(walk("public").filter((path) => !path.includes(`${join("cutouts")}`) && !/[/\\]estate-/i.test(path)), { maxBytes: 200 * 1024, maxWidth: 1200, palette: true, ratio: 0.8, quality: 46 });
    total = uploadableBytes();
  }
  console.log(`[trim] publish source ${(total / 1e6).toFixed(1)}MB / ${(SOURCE_BUDGET / 1e6).toFixed(0)}MB`);
  if (total > SOURCE_BUDGET) console.error("[trim] source is over the usual publish limit; continuing");
} else {
  const root = ".vercel/output";
  // Snapshot zips are for the live preview. They are listed in .vercelignore
  // but Vite still copies public/ into the build, which blows the size cap.
  rmSync(join(root, "static", "downloads"), { recursive: true, force: true });
  rmSync(join(root, "static", "old-backgrounds"), { recursive: true, force: true });
  for (const path of walk(root)) {
    if (path.endsWith(".zip")) rmSync(path, { force: true });
  }
  await compress(walk(join(root, "static")), { maxBytes: 900 * 1024, maxWidth: 1600, palette: false });
  const measure = () => {
    let total = 0;
    for (const path of walk(root)) {
      try {
        total += statSync(path).size;
      } catch {
        /* removed */
      }
    }
    return total;
  };
  const OUTPUT_TARGET_LOCAL = OUTPUT_TARGET;
  let total = measure();
  const shrinkable = () => walk(join(root, "static")).filter((path) => {
    if (path.includes(`${join("cutouts")}`) || path.includes("/cutouts/")) return false;
    if (path.includes(`${join("estate-")}`) || /[/\\]estate-/i.test(path)) return false;
    return true;
  });
  const passes = [
    { maxBytes: 80 * 1024, maxWidth: 1100, palette: false, ratio: 0.85, quality: 52 },
    { maxBytes: 60 * 1024, maxWidth: 900, palette: true, ratio: 0.75, quality: 42 },
  ];
  for (const pass of passes) {
    if (total <= OUTPUT_TARGET_LOCAL) break;
    console.log(`[trim] still ${(total / 1e6).toFixed(1)}MB, compressing built images`);
    await compress(shrinkable(), pass);
    total = measure();
  }
  console.log(`[trim] publish output ${(total / 1e6).toFixed(1)}MB / ${(OUTPUT_BUDGET / 1e6).toFixed(0)}MB`);
  if (total > OUTPUT_BUDGET) console.error("[trim] built site is over the usual publish limit; continuing");
}
