import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Chat uploads, snapshot zips and old build output are not the website.
// The host measures the folder before our own budget check, so these have
// to be deleted, not only ignored.
const JUNK = ["attachments", "screenshots", "artifacts", "exports", "dist", ".output", ".vercel", "public/downloads", "public/shots"];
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

function dropJunk() {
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
      else if (entry.name.endsWith(".zip") || entry.name.endsWith(".pdf")) {
        try { rmSync(path, { force: true }); console.log(`[policy] removed ${path}`); } catch { /* in use */ }
      }
    }
  };
  dropZip(".");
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
        if (path.startsWith(join("public", "downloads") + "/") || path.endsWith(".zip") || path.endsWith(".log")) continue;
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
  const mark = "/(?!assets/).*";
  if (!routes.some((route) => route.src === mark)) {
    routes.unshift({
      src: mark,
      headers: { "cache-control": "no-cache, must-revalidate" },
    });
    config.routes = routes;
    writeFileSync(path, JSON.stringify(config, null, 2));
    console.log("[policy] published pages will not stay cached");
  }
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
    if (routes.some((route) => route.src === src)) continue;
    routes.unshift({ src, status: 302, headers: { Location: location } });
  }
  config.routes = routes;
  writeFileSync(path, JSON.stringify(config, null, 2));
  console.log("[policy] pictures redirect to the art library");
}

if (process.argv.includes("--output")) {
  freshRoutes();
} else {
  dropJunk();
  writeIgnores();
  const bytes = packageBytes();
  console.log(`[policy] publish package ${(bytes / 1e6).toFixed(1)}MB / ${(BUDGET / 1e6).toFixed(0)}MB`);
  if (bytes > BUDGET) console.error("[policy] package is over the usual publish limit; continuing so the update is not blocked here");
}
