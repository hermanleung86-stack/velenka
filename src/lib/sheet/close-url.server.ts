import { existsSync } from "node:fs";
import { join } from "node:path";
import { portraitFileKey } from "./portrait-url";

/** The same close-up the character card shows. Local spec file when we have one, otherwise the art cutout. */
export function cardZoomUrl(id: string) {
  const key = portraitFileKey(id);
  const file = join(process.cwd(), "public", "assets", "close", `${key}.webp`);
  if (existsSync(file)) return `/assets/close/${key}.webp`;
  return `https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/cutouts/${encodeURIComponent(id.trim())}/zoom.png`;
}
