// Restore VELENKA scene/music/sfx/npc assets from .b64 text files pushed via GitHub.
// Usage (project root): node scripts/decode-assets.mjs
// Decodes the 129 files listed in public/assets-manifest.json
// (public/scenes/**, public/music/*, public/sfx/*, public/npc/*),
// verifies byte size + MD5 for each, and reports success/failure counts.
// Wardrobe images have their own script: node scripts/decode-wardrobe-images.mjs
// Safe to re-run; .b64 files may be kept or deleted after decoding.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = join(root, "public", "assets-manifest.json");
if (!existsSync(manifestPath)) {
  console.error(`missing manifest: ${manifestPath}`);
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const files = manifest.files ?? [];
let ok = 0;
const bad = [];
for (const entry of files) {
  const b64Path = join(root, entry.b64);
  const outPath = join(root, entry.path);
  if (!existsSync(b64Path)) { bad.push(`${entry.path} (missing ${entry.b64})`); continue; }
  const bytes = Buffer.from(readFileSync(b64Path, "utf8"), "base64");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, bytes);
  const md5 = createHash("md5").update(bytes).digest("hex");
  if (bytes.length !== entry.bytes || md5 !== entry.md5) {
    bad.push(`${entry.path} (bytes ${bytes.length}/${entry.bytes}, md5 ${md5}/${entry.md5})`);
  } else ok++;
}
console.log(`decoded ${ok}/${files.length} assets${bad.length ? `, FAILED ${bad.length}:\n${bad.join("\n")}` : ", all MD5 verified"}`);
if (bad.length || ok !== files.length) process.exit(1);
