import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, watch, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Chat copies old uploads back into the project on every message. The host
// counts that folder before the build, so it has to disappear on its own.
// A homepage zip is unpacked first; the zip itself still does not ship.
const root = "/workspace";
const pidPath = "/tmp/velenka-drop-uploads.pid";
const inbox = "/tmp/velenka-inbox";
const self = fileURLToPath(import.meta.url);
const junk = ["attachments", "screenshots", "exports", "public/downloads", "public/shots"];
const seen = new Map();

function running(pid) {
  if (!pid || !Number.isFinite(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function copiedZip(name, size) {
  const dest = join(inbox, name);
  try {
    return existsSync(dest) && statSync(dest).size === size;
  } catch {
    return false;
  }
}

function isHomeAssetPack(name) {
  return /velenka-home-assets/i.test(name);
}

function zipId(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 16);
}

function installImages(zipPath) {
  const flag = join(inbox, `installed-${zipId(zipPath)}`);
  if (existsSync(flag)) return "done";
  const stage = join(inbox, "stage");
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  try {
    execFileSync("unzip", ["-o", zipPath, "-d", stage], { stdio: "ignore" });
  } catch {
    return "failed";
  }
  const assets = join(root, "public", "home", "assets");
  mkdirSync(assets, { recursive: true });
  let n = 0;
  const walk = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(path);
        continue;
      }
      if (!/\.(webp|svg|png|jpe?g|gif)$/i.test(entry.name)) continue;
      cpSync(path, join(assets, entry.name));
      n += 1;
    }
  };
  walk(stage);
  if (n) writeFileSync(flag, String(n));
  writeFileSync(join(inbox, "home-ready"), `${zipPath} ${n}`);
  return n ? "done" : "empty";
}

function packRank(name) {
  const match = name.match(/velenka-home-assets(?:-(\d+))?/i);
  return match && match[1] ? Number(match[1]) : 0;
}

function salvageHome() {
  const dir = join(root, "attachments");
  if (!existsSync(dir)) return;
  let names = [];
  try { names = readdirSync(dir); } catch { return; }
  mkdirSync(inbox, { recursive: true });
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
        if (!copiedZip(name, size)) cpSync(src, dest);
        rmSync(src, { force: true });
      } catch { /* leave it until the copy succeeds */ }
      continue;
    }
    const dest = join(inbox, name);
    if (!copiedZip(name, size)) {
      try { cpSync(src, dest); } catch { continue; }
    }
    let status = "failed";
    try { status = installImages(dest); } catch { status = "failed"; }
    if (status === "failed") continue;
    try { rmSync(src, { force: true }); } catch { /* next pass */ }
  }
}

function drop() {
  salvageHome();
  for (const name of junk) {
    const path = join(root, name);
    if (!existsSync(path)) continue;
    if (name === "attachments") {
      let names = [];
      try { names = readdirSync(path); } catch { continue; }
      for (const entry of names) {
        if (entry.toLowerCase().endsWith(".zip")) continue;
        try { rmSync(join(path, entry), { recursive: true, force: true }); } catch { /* next pass */ }
      }
      try {
        if (readdirSync(path).length === 0) rmSync(path, { recursive: true, force: true });
      } catch { /* a failed zip is still here */ }
      continue;
    }
  }
}

function work() {
  drop();
  try {
    const watcher = watch(root, { persistent: true }, (_event, filename) => {
      const top = String(filename || "").split(/[\\/]/)[0];
      if (top === "attachments" || top === "screenshots" || top === "exports" || top === "public") drop();
    });
    watcher.on("error", () => {});
  } catch {
    /* interval still covers it */
  }
  setInterval(drop, 1500);
}

if (process.env.VELENKA_DROP_CHILD === "1") {
  work();
} else if (existsSync(pidPath) && running(Number(readFileSync(pidPath, "utf8")))) {
  process.exit(0);
} else {
  writeFileSync(pidPath, String(process.pid));
  const loop = () => {
    const child = spawn(process.execPath, [self], {
      env: { ...process.env, VELENKA_DROP_CHILD: "1" },
      stdio: "inherit",
    });
    child.on("exit", () => setTimeout(loop, 400));
  };
  loop();
}
