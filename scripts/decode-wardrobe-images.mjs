// Restore VELENKA wardrobe images from .b64 text files pushed via GitHub.
// Usage: node scripts/decode-wardrobe-images.mjs
// Decodes public/wardrobe/*.webp.b64 -> public/wardrobe/*.webp and verifies MD5
// against public/wardrobe/manifest.json. Safe to re-run.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "public", "wardrobe");
const manifestPath = join(dir, "manifest.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
let ok = 0, bad = [];
for (const f of readdirSync(dir).filter((f) => f.endsWith(".b64")).sort()) {
  const out = f.slice(0, -4);
  const bytes = Buffer.from(readFileSync(join(dir, f), "utf8"), "base64");
  writeFileSync(join(dir, out), bytes);
  const md5 = createHash("md5").update(bytes).digest("hex");
  if (manifest[out] && manifest[out].md5 !== md5) bad.push(out); else ok++;
}
console.log(`decoded ${ok} wardrobe images${bad.length ? `, MD5 MISMATCH: ${bad.join(", ")}` : ", all MD5 verified"}`);
if (bad.length) process.exit(1);
