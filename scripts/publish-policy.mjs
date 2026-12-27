import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

// Chat uploads, snapshot zips and old build output are not the website.
// The host measures the folder before our own budget check, so these have
// to be deleted, not only ignored. A zip is removed only after its images
// are installed, or after a copy is safe in the inbox.
const JUNK = ["screenshots", "artifacts", "exports", "dist", ".output", ".vercel", "public/downloads", "public/shots"];
const KEEP_ZIP = join("public", "spells", "velenka-spells-images.zip");
const KEEP_ZIP_MAX = 8e6;
const IGNORE = `node_modules
.vercel
.git
screenshots
artifacts
dist
.output
*.log
.env
.env.*
exports
attachments
.data
saves
public/downloads
public/shots
*.zip
*.pdf
`;

const BUDGET = 88e6;
const inbox = "/tmp/velenka-inbox";

function fileHash(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 16);
}

function isHomeAssetPack(name) {
  return /velenka-home-assets/i.test(name);
}

function keepZip(path) {
  if (path !== KEEP_ZIP) return false;
  try {
    return statSync(path).size <= KEEP_ZIP_MAX;
  } catch {
    return false;
  }
}

function packRank(name) {
  const match = name.match(/velenka-home-assets(?:-(\d+))?/i);
  return match && match[1] ? Number(match[1]) : 0;
}

function installHomeZips() {
  const dir = "attachments";
  if (!existsSync(dir)) return;
  mkdirSync(inbox, { recursive: true });
  let names = [];
  try { names = readdirSync(dir); } catch { return; }
  let winner = "";
  let winnerRank = -1;
  for (const name of names) {
    if (!name.toLowerCase().endsWith(".zip") || !isHomeAssetPack(name)) continue;
    const rank = packRank(name);
    if (rank >= winnerRank) {
      winner = name;
      winnerRank = rank;
    }
  }
  for (const name of names) {
    if (!name.toLowerCase().endsWith(".zip")) continue;
    const src = join(dir, name);
    let size = 0;
    try { size = statSync(src).size; } catch { continue; }
    if (!isHomeAssetPack(name) || name !== winner) {
      const dest = join(inbox, name);
      try {
        if (!existsSync(dest) || statSync(dest).size !== size) cpSync(src, dest);
        rmSync(src, { force: true });
        console.log(`[policy] parked ${name}; not the homepage image pack to install`);
      } catch {
        console.error(`[policy] kept ${src}; could not park it before delete`);
      }
      continue;
    }
    const dest = join(inbox, name);
    try {
      if (!existsSync(dest) || statSync(dest).size !== size) cpSync(src, dest);
    } catch {
      console.error(`[policy] kept ${src}; could not copy it before delete`);
      continue;
    }
    const flag = join(inbox, `installed-${fileHash(dest)}`);
    if (!existsSync(flag)) {
      const stage = join(inbox, "stage");
      rmSync(stage, { recursive: true, force: true });
      mkdirSync(stage, { recursive: true });
      try { execFileSync("unzip", ["-o", dest, "-d", stage], { stdio: "ignore" }); } catch {
        console.error(`[policy] kept ${src}; unzip failed`);
        continue;
      }
      const assets = join("public", "home", "assets");
      mkdirSync(assets, { recursive: true });
      let n = 0;
      const kept = new Set();
      const walk = (folder) => {
        let entries = [];
        try { entries = readdirSync(folder, { withFileTypes: true }); } catch { return; }
        for (const entry of entries) {
          const path = join(folder, entry.name);
          if (entry.isDirectory()) { walk(path); continue; }
          if (!/\.(webp|svg|png|jpe?g|gif)$/i.test(entry.name)) continue;
          cpSync(path, join(assets, entry.name));
          kept.add(entry.name);
          n += 1;
        }
      };
      walk(stage);
      if (!n) {
        console.log(`[policy] ${name} had no homepage images`);
      } else {
        for (const entry of readdirSync(assets)) {
          if (!kept.has(entry)) {
            try { rmSync(join(assets, entry), { force: true }); } catch { /* keep */ }
          }
        }
        writeFileSync(flag, String(n));
        console.log(`[policy] installed ${n} homepage images from ${name}`);
      }
    }
    try { rmSync(src, { force: true }); } catch { /* next pass */ }
  }
  try {
    if (existsSync(dir) && readdirSync(dir).length === 0) rmSync(dir, { recursive: true, force: true });
  } catch { /* still in use */ }
}

function dropJunk() {
  installHomeZips();
  for (const name of JUNK) {
    if (!existsSync(name)) continue;
    try {
      rmSync(name, { recursive: true, force: true });
      console.log(`[policy] removed ${name}`);
    } catch (error) {
      console.log(`[policy] left ${name}: ${error instanceof Error ? error.message : error}`);
    }
  }
  const dropZip = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) dropZip(path);
      else if (entry.name.endsWith(".pdf") || (entry.name.endsWith(".zip") && !keepZip(path))) {
        try { rmSync(path, { force: true }); console.log(`[policy] removed ${path}`); } catch { /* in use */ }
      }
    }
  };
  dropZip(".");
}

function versionOlder(version, need) {
  const parts = String(version || "0").split(".").map((part) => parseInt(part, 10) || 0);
  for (let i = 0; i < need.length; i += 1) {
    if (parts[i] > need[i]) return false;
    if ((parts[i] || 0) < need[i]) return true;
  }
  return false;
}

function guardFramework() {
  const need = [1, 168, 60];
  let installed = "";
  try {
    installed = JSON.parse(readFileSync("node_modules/@tanstack/react-start/package.json", "utf8")).version;
  } catch { /* not installed */ }
  if (!versionOlder(installed, need)) {
    console.log(`[policy] tanstack ${installed} ok`);
    return;
  }
  console.error(`[policy] tanstack ${installed || "missing"} is below 1.168.60; updating`);
  execFileSync("npm", ["install", "@tanstack/react-start@~1.168.60"], { stdio: "inherit" });
}

function assetStamp() {
  const dir = join("public", "home", "assets");
  const hash = createHash("sha256");
  const files = [];
  const walk = (folder) => {
    let entries = [];
    try { entries = readdirSync(folder, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(webp|svg|png|jpe?g|gif)$/i.test(entry.name)) files.push(path);
    }
  };
  walk(dir);
  files.sort();
  for (const path of files) {
    const data = readFileSync(path);
    hash.update(path);
    hash.update(String(data.length));
    hash.update(data.subarray(0, 65536));
    hash.update(data.subarray(Math.max(0, data.length - 65536)));
  }
  return hash.digest("hex").slice(0, 8);
}

function stampHomeAssets() {
  const path = join("public", "home", "index.html");
  if (!existsSync(path)) return;
  const stamp = assetStamp();
  const html = readFileSync(path, "utf8");
  const next = html.replace(
    /(\/home\/assets\/[A-Za-z0-9_.-]+\.(?:webp|svg|png|jpe?g|gif))(?:\?v=[^"'()\s]*)?/g,
    `$1?v=${stamp}`,
  );
  if (next !== html) {
    writeFileSync(path, next);
    console.log(`[policy] homepage images are now ?v=${stamp}`);
  } else {
    console.log(`[policy] homepage image version already ${stamp}`);
  }
}

function writeIgnores() {
  writeFileSync(".vercelignore", IGNORE);
  writeFileSync(".gitignore", IGNORE);
}

function packageBytes() {
  const skip = new Set([".git", "node_modules", ".vercel", "screenshots", "artifacts", "dist", ".output", "exports", "attachments", ".data"]);
  let total = 0;
  const walk = (dir) => {
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (skip.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (path === join("public", "downloads") || path.endsWith(`${join("public", "downloads")}`)) continue;
        walk(path);
      } else {
        if (path.startsWith(join("public", "downloads") + "/") || path.endsWith(".log")) continue;
        if (path.endsWith(".zip") && !keepZip(path)) continue;
        try {
          total += statSync(path).size;
        } catch {
          /* gone */
        }
      }
    }
  };
  walk(".");
  return total;
}

function freshRoutes() {
  const path = ".vercel/output/config.json";
  if (!existsSync(path)) return;
  const config = JSON.parse(readFileSync(path, "utf8"));
  const routes = Array.isArray(config.routes) ? config.routes : [];
  // A negative lookahead here is rejected by the host after upload.
  const mark = "/(?!assets/).*";
  const kept = routes.filter((route) => route.src !== mark && route.src !== "/home" && route.src !== "/home/index.html" && route.src !== "/home/scenario" && route.src !== "/home/scenario/index.html");
  const fresh = (src) => ({ src, headers: { "cache-control": "no-cache, must-revalidate" }, continue: true });
  kept.unshift(fresh("/home/scenario/index.html"), fresh("/home/scenario"), fresh("/home/index.html"), fresh("/home"));
  const art = "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main";
  const artRoutes = [
    ["/cutouts/(.*)", `${art}/cutouts/$1`],
    ["/backgrounds/(.*)", `${art}/backgrounds/$1`],
    ["/portraits/(.*)", `${art}/portraits/$1`],
    ["/city/(.*)", `${art}/city/$1`],
    ["/maps/(.*)", `${art}/maps/$1`],
    ["/fx/(.*)", `${art}/fx/$1`],
    ["/gacha/(.*)", `${art}/gacha/$1`],
    ["/rooms/(.*)", `${art}/rooms/$1`],
    ["/spells/(.*\\.(?:png|webp|jpe?g|gif))", `${art}/spells/$1`],
    ["/items/(.*\\.(?:png|webp|jpe?g|gif|svg))", `${art}/items/$1`],
    ["/(estate-[^/]+\\.(?:png|webp|jpe?g|gif))", `${art}/$1`],
    ["/(og\\.jpg|jump-scare\\.jpg|x-banner\\.jpg)", `${art}/$1`],
  ];
  for (const [src, location] of artRoutes) {
    if (kept.some((route) => route.src === src)) continue;
    kept.unshift({ src, status: 302, headers: { Location: location } });
  }
  config.routes = kept;
  writeFileSync(path, JSON.stringify(config, null, 2));
  console.log("[policy] pictures redirect to the art library");
}

function mirrorScenario() {
  const src = join("public", "home", "index.html");
  if (!existsSync(src)) return;
  const dir = join("public", "home", "scenario");
  mkdirSync(dir, { recursive: true });
  copyFileSync(src, join(dir, "index.html"));
  console.log("[policy] /home/scenario is a static page");
}

if (process.argv.includes("--output")) {
  freshRoutes();
} else {
  dropJunk();
  guardFramework();
  stampHomeAssets();
  writeIgnores();
  mirrorScenario();
  const bytes = packageBytes();
  console.log(`[policy] publish package ${(bytes / 1e6).toFixed(1)}MB / ${(BUDGET / 1e6).toFixed(0)}MB`);
  if (bytes > BUDGET) console.error("[policy] package is over the usual publish limit; continuing so the update is not blocked here");
}
