/** Which saved picture each screen should show after a look is applied. */

export function cardBodySrc(character: {
  wornBody?: string | null;
  bodyPortrait?: string | null;
  portrait?: string | null;
}) {
  return character.wornBody || character.bodyPortrait || character.portrait || "";
}

export function cardHeadSrc(character: {
  wornZoom?: string | null;
  zoomPortrait?: string | null;
  portrait?: string | null;
}) {
  return character.wornZoom || character.zoomPortrait || character.portrait || "";
}

export function partyBodySrc(character: {
  wornBody?: string | null;
  bodyPortrait?: string | null;
}) {
  return character.wornBody?.trim() || character.bodyPortrait?.trim() || "";
}

export function stageCutoutKind(
  kind: "body" | "zoom",
  meta?: { worn?: number; wornzoom?: number; body?: number; zoom?: number } | null,
) {
  if (!meta) return null;
  if (kind === "body" && meta.worn) return "worn" as const;
  if (kind === "zoom" && meta.wornzoom) return "wornzoom" as const;
  const preferred = kind === "body" ? meta.body : meta.zoom;
  const other = kind === "body" ? meta.zoom : meta.body;
  if (preferred) return kind;
  if (other) return kind === "body" ? ("zoom" as const) : ("body" as const);
  return null;
}
