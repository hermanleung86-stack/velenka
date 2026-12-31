// Restore ALL VELENKA binary assets pushed to GitHub as .b64 text.
// Runs automatically at the start of `npm run build` and `npm run dev`
// (see package.json), so Grok only has to pull + build — no manual step.
// Covers: scene/music/sfx/npc (public/assets-manifest.json),
// wardrobe (public/wardrobe/*.b64), filler28 (public/assets/filler28/*.b64),
// and any other *.b64 under public/.
// After a file decodes and verifies, its .b64 is deleted so the build
// output does not carry both copies (size budget). Re-pulling from
// GitHub restores the .b64 files. Safe to re-run: no .b64 = no-op.
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");
let ok = 0;
const bad = [];

// Expected MD5/bytes from manifests, keyed by repo-relative output path.
const expected = new Map();
const assetsManifest = join(pub, "assets-manifest.json");
if (existsSync(assetsManifest)) {
  try {
    for (const e of JSON.parse(readFileSync(assetsManifest, "utf8")).files ?? []) {
      expected.set(e.path, e);
    }
  } catch { /* manifest unreadable: decode without verification */ }
}
const wardrobeManifest = join(pub, "wardrobe", "manifest.json");
if (existsSync(wardrobeManifest)) {
  try {
    const m = JSON.parse(readFileSync(wardrobeManifest, "utf8"));
    for (const [name, info] of Object.entries(m)) {
      if (info && typeof info === "object" && info.md5) {
        expected.set(join("public", "wardrobe", name), info);
      }
    }
  } catch { /* ignore */ }
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.isFile() && entry.name.endsWith(".b64")) out.push(p);
  }
  return out;
}

for (const b64Path of walk(pub).sort()) {
  const outPath = b64Path.slice(0, -4);
  const rel = outPath.slice(root.length + 1);
  try {
    const bytes = Buffer.from(readFileSync(b64Path, "utf8").replace(/\s+/g, ""), "base64");
    if (!bytes.length) throw new Error("decoded to 0 bytes");
    const exp = expected.get(rel);
    if (exp) {
      const md5 = createHash("md5").update(bytes).digest("hex");
      if (exp.md5 && md5 !== exp.md5) throw new Error(`MD5 mismatch ${md5} != ${exp.md5}`);
      if (exp.bytes && bytes.length !== exp.bytes) throw new Error(`size ${bytes.length} != ${exp.bytes}`);
    }
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, bytes);
    if (statSync(outPath).size !== bytes.length) throw new Error("write size mismatch");
    rmSync(b64Path);
    ok++;
  } catch (err) {
    bad.push(`${rel}: ${err.message}`);
  }
}

console.log(`[decode-all] decoded ${ok} assets from .b64${bad.length ? `, FAILED ${bad.length}:\n${bad.join("\n")}` : ""}`);
if (bad.length) process.exit(1);
