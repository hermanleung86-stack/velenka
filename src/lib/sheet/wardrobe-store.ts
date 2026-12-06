import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const publicManifest = () => join(process.cwd(), "public/wardrobe/manifest.json");

export function wardrobeFileUrl(kind: string, name: string, mime = "image/png") {
  const slug = Buffer.from(`${kind}/${name}`).toString("base64url");
  const ext = mime.includes("jpeg") || mime.includes("jpg") ? "jpg" : "png";
  return `/wardrobe/${slug}.${ext}`;
}

export function readWardrobeManifest(): Record<string, string> {
  const files = [publicManifest(), join(process.cwd(), "src/lib/sheet/wardrobe-manifest.json")];
  for (const file of files) {
    try {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
      const entries = Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string");
      if (entries.length) return Object.fromEntries(entries);
    } catch {
      /* try the next copy */
    }
  }
  return {};
}

/** Write the plate into public/ when the disk is writable. Returns null on the published server, which cannot create folders. */
export function saveWardrobeFile(kind: string, name: string, b64: string, mime = "image/png") {
  try {
    const url = wardrobeFileUrl(kind, name, mime);
    const slug = Buffer.from(`${kind}/${name}`).toString("base64url");
    const file = join(process.cwd(), "public", url);
    mkdirSync(dirname(file), { recursive: true });
    for (const ext of ["png", "jpg"]) {
      const other = join(process.cwd(), "public/wardrobe", `${slug}.${ext}`);
      if (other !== file) {
        try {
          unlinkSync(other);
        } catch {
          /* the other extension was not there */
        }
      }
    }
    writeFileSync(file, Buffer.from(b64, "base64"));
    const manifest = readWardrobeManifest();
    manifest[`${kind}/${name}`] = url;
    writeFileSync(publicManifest(), `${JSON.stringify(manifest, null, 2)}\n`);
    return url;
  } catch {
    return null;
  }
}
