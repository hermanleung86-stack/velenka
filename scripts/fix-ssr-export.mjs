import { copyFileSync, existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = ".vercel/output/functions/__server.func/_ssr";
const ssrPath = join(dir, "ssr.mjs");
const ssr2Path = join(dir, "ssr2.mjs");

const localExportAll = `var __defProp = Object.defineProperty;
var __exportAll$1 = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, { get: all[name], enumerable: true });
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
`;

if (!existsSync(ssrPath) || !existsSync(ssr2Path)) {
  console.log("[fix-ssr] server bundle is not in the expected place; left it alone");
} else {
let facade = readFileSync(ssrPath, "utf8");
let next = facade.replace(/ssr_exports as ([A-Za-z0-9_$]+)/g, "server_default as $1");
if (!/server_default as [A-Za-z0-9_$]+/.test(next)) {
  next = next.replace("server_exports as t", "server_default as s, server_exports as t");
}
if (next !== facade) {
  writeFileSync(ssrPath, next);
  console.log("[fix-ssr] pointed ssr entry export at server_default");
}

let entry = readFileSync(ssr2Path, "utf8");
const cycle = 'import { c as __exportAll$1 } from "./ssr.mjs";\n';
if (entry.includes(cycle)) {
  writeFileSync(ssr2Path, entry.replace(cycle, localExportAll));
  console.log("[fix-ssr] broke circular ssr chunk");
}
}

const pgliteDir = "node_modules/@electric-sql/pglite/dist";
const pgliteOut = ".vercel/output/functions/__server.func/_libs";
for (const name of ["pglite.data", "pglite.wasm", "initdb.wasm"]) {
  const from = join(pgliteDir, name);
  const to = join(pgliteOut, name);
  if (existsSync(from) && !existsSync(to)) {
    copyFileSync(from, to);
    console.log(`[fix-ssr] copied ${name} next to the server bundle`);
  }
}

// The client build also emits the database runtime and the cutout wasm.
// Those two files push the published site over the host size limit.
// Database files stay on the server copy above. The cutout engine is loaded
// from a public CDN only when someone actually removes a background.

const staticAssets = ".vercel/output/static/assets";
const onnxCdn = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/";
if (existsSync(staticAssets)) {
  const files = readdirSync(staticAssets);
  const onnx = files.filter((name) => name.startsWith("ort-wasm") && name.endsWith(".wasm"));
  const scripts = files.filter((name) => name.endsWith(".js") || name.endsWith(".mjs"));
  for (const name of onnx) {
    const local = `/assets/${name}`;
    const remoteName = name.includes(".jsep")
      ? "ort-wasm-simd-threaded.jsep.wasm"
      : "ort-wasm-simd-threaded.wasm";
    const remote = onnxCdn + remoteName;
    for (const script of scripts) {
      const scriptPath = join(staticAssets, script);
      const source = readFileSync(scriptPath, "utf8");
      if (!source.includes(local)) continue;
      writeFileSync(scriptPath, source.split(local).join(remote));
    }
    unlinkSync(join(staticAssets, name));
    console.log(`[fix-ssr] moved ${name} off the published bundle`);
  }
  for (const name of files) {
    if (/^(pglite|initdb)-.+\.(wasm|data)$/.test(name)) {
      unlinkSync(join(staticAssets, name));
      console.log(`[fix-ssr] left ${name} on the server only`);
    }
  }
}
