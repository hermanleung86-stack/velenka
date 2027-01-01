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

const LIBRARY_CUTOUT_KIND_ALIASES: Record<string, CutoutKind> = {
  body: "body", zoom: "zoom", motion: "motion", worn: "worn", wornzoom: "wornzoom",
  wornZoom: "wornzoom", "worn-zoom": "wornzoom",
  close: "zoom", closeup: "zoom", head: "zoom", avatar: "zoom",
  full: "body", fullbody: "body", "full-body": "body",
};

/**
 * Compatibility shim: Grok's hub.ts / portrait-desk.tsx import this name, but
 * its call sites are not in the repo, so accept every plausible shape —
 * (id), (id, kind), (id, kind, version), (id, version), (id, opts), (opts),
 * (card) — instead of guessing one signature and re-breaking typecheck.
 * New code should call characterCutoutPath directly; tighten or remove this
 * once the Grok call sites are visible.
 */
export function libraryCutoutUrl(...args: unknown[]): string {
  let id = "";
  let kind: CutoutKind = "zoom";
  let kindExplicit = false;
  let version: string | undefined;
  let src: string | undefined;
  const byKind: Partial<Record<CutoutKind, string>> = {};

  const takeVersion = (value: unknown) => {
    if (version !== undefined) return;
    if (typeof value === "number" && Number.isFinite(value) && value > 0) version = String(value);
    else if (typeof value === "string" && value.trim() && value.trim() !== "0") version = value.trim();
  };
  const takeKind = (value: unknown): boolean => {
    if (typeof value !== "string") return false;
    const hit = LIBRARY_CUTOUT_KIND_ALIASES[value.trim()] ?? LIBRARY_CUTOUT_KIND_ALIASES[value.trim().toLowerCase()];
    if (!hit) return false;
    kind = hit;
    kindExplicit = true;
    return true;
  };
  const takeObject = (value: Record<string, unknown>) => {
    const nested = value.character ?? value.card;
    if (nested && typeof nested === "object") takeObject(nested as Record<string, unknown>);
    for (const key of ["id", "tabId", "characterId", "cardId"]) {
      if (!id && typeof value[key] === "string" && (value[key] as string).trim()) id = (value[key] as string).trim();
    }
    takeKind(value.kind ?? value.type ?? value.variant);
    takeVersion(value.version ?? value.v ?? value.at ?? value.updatedAt ?? value.stamp);
    for (const key of ["src", "portrait", "image", "url"]) {
      if (!src && typeof value[key] === "string" && (value[key] as string).trim()) src = (value[key] as string).trim();
    }
    const slots: Array<[CutoutKind, unknown]> = [
      ["zoom", value.zoomPortrait], ["body", value.bodyPortrait],
      ["motion", value.motionPortrait], ["worn", value.wornBody], ["wornzoom", value.wornZoom],
    ];
    for (const [slotKind, slotSrc] of slots) {
      if (!byKind[slotKind] && typeof slotSrc === "string" && slotSrc.trim()) byKind[slotKind] = slotSrc.trim();
    }
  };

  args.forEach((arg, index) => {
    if (arg == null || typeof arg === "boolean") return;
    if (typeof arg === "number") {
      if (index === 0 && !id) id = String(arg);
      else takeVersion(arg);
      return;
    }
    if (typeof arg === "string") {
      const text = arg.trim();
      if (!text) return;
      if (/^(data:image|https?:\/\/|\/)/.test(text)) { src ??= text; return; }
      if (id && takeKind(text)) return;
      if (!id) { id = text; return; }
      takeVersion(text);
      return;
    }
    if (typeof arg === "object") takeObject(arg as Record<string, unknown>);
  });

  // A version stamp means the caller knows a DB cutout exists (the pattern
  // every existing call site uses); trust the API path in that case.
  if (id && version !== undefined) return characterCutoutPath(id, kind, version);
  const slot = byKind[kind];
  if (slot) return slot;
  const fillerBase = src?.match(/^\/assets\/filler28\/([A-Za-z0-9_-]+)\.webp$/)?.[1]?.replace(/-(close|full)$/, "");
  if (fillerBase) {
    return `/assets/filler28/${fillerBase}-${kind === "zoom" || kind === "wornzoom" ? "close" : "full"}.webp`;
  }
  if (!kindExplicit) {
    const fallback = byKind.wornzoom ?? byKind.zoom ?? byKind.body;
    if (fallback) return fallback;
  }
  if (src && /^(data:image|https?:\/\/|\/)/.test(src)) return src;
  return id ? characterCutoutPath(id, kind, version) : "";
}

export function characterOriginalPath(id: string, version?: string) {
  const path = `/api/character-original/${encodeURIComponent(id.trim())}`;
  return version ? `${path}?v=${encodeURIComponent(version)}` : path;
}

export function characterLookPath(id: string, lookId: string, version?: string) {
  const path = `/api/character-look/${encodeURIComponent(id.trim())}?look=${encodeURIComponent(lookId)}`;
  return version ? `${path}&v=${encodeURIComponent(version)}` : path;
}
