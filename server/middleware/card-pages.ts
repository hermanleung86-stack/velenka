import { readFileSync } from "node:fs";
import { join } from "node:path";

const PAGES: Record<string, string> = {
  "/abilities": "abilities/index.html",
  "/items": "items/index.html",
  "/spells": "spells/index.html",
  "/spell-library": "spell-library/index.html",
  "/traits": "traits/index.html",
  "/relationships": "relationships/index.html",
  "/other": "other/index.html",
  "/world": "world/index.html",
  "/records": "records/index.html",
  "/gm-rest": "gm-rest/index.html",
};

interface CardEvent {
  url: URL;
  req: { method: string };
}

export default function cardPagesMiddleware(event: CardEvent, next: () => unknown) {
  const method = (event.req.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return next();
  const path = event.url.pathname;
  const key = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  const rel = PAGES[key];
  if (!rel) return next();
  try {
    const html = readFileSync(join(process.cwd(), "public", rel));
    return new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-cache",
      },
    });
  } catch {
    return next();
  }
}
