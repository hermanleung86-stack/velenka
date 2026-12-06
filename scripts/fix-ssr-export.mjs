import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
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
