export function portraitFileKey(id: string) {
  let out = "";
  for (const ch of id.trim().toLowerCase()) {
    if (/[a-z0-9._-]/.test(ch)) {
      out += ch;
      continue;
    }
    if (ch.charCodeAt(0) < 128) {
      out += "_";
      continue;
    }
    const hex = [...new TextEncoder().encode(ch)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    out += `u${hex}`;
  }
  return out.replace(/_+/g, "_") || "portrait";
}

export function portraitStamp(bytes: Uint8Array) {
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i += Math.max(1, Math.floor(bytes.length / 64))) {
    hash ^= bytes[i] ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  hash ^= bytes.length;
  return (hash >>> 0).toString(36);
}

export function characterPortraitPath(id: string, version?: string) {
  const path = `/api/character-portrait/${encodeURIComponent(id.trim())}`;
  return version ? `${path}?v=${encodeURIComponent(version)}` : path;
}

export function stablePortraitUrl(id: string, src: string | null | undefined): string | null {
  const key = id.trim();
  if (!key) return src?.trim() || null;
  const trimmed = src?.trim() || "";
  if (trimmed.startsWith("data:image")) return trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("/api/character-portrait/")) return trimmed;
  if (trimmed.startsWith("/api/character-cutout/")) return trimmed;
  if (trimmed.startsWith("/api/character-original/")) return trimmed;
  if (trimmed.startsWith("/assets/filler28/")) return trimmed;
  return characterPortraitPath(key);
}

export type CutoutKind = "body" | "zoom" | "motion" | "worn" | "wornzoom";

export function characterCutoutPath(id: string, kind: CutoutKind, version?: string) {
  const path = `/api/character-cutout/${encodeURIComponent(id.trim())}?kind=${kind}`;
  return version ? `${path}&v=${encodeURIComponent(version)}` : path;
}

export function characterOriginalPath(id: string, version?: string) {
  const path = `/api/character-original/${encodeURIComponent(id.trim())}`;
  return version ? `${path}?v=${encodeURIComponent(version)}` : path;
}

export function characterLookPath(id: string, lookId: string, version?: string) {
  const path = `/api/character-look/${encodeURIComponent(id.trim())}?look=${encodeURIComponent(lookId)}`;
  return version ? `${path}&v=${encodeURIComponent(version)}` : path;
}
