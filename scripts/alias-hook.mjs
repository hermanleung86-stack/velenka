import { isAbsolute } from "node:path";

const root = new URL("../src/", import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    let rel = specifier.slice(2);
    if (!rel.endsWith(".ts") && !rel.endsWith(".tsx") && !rel.endsWith(".js") && !rel.endsWith(".mjs")) {
      rel += ".ts";
    }
    const url = new URL(rel, root);
    return nextResolve(url.href, context);
  }
  if (specifier.startsWith("@/") === false && !specifier.startsWith(".") && !specifier.startsWith("node:") && !isAbsolute(specifier) && !specifier.includes(":")) {
    return nextResolve(specifier, context);
  }
  return nextResolve(specifier, context);
}
