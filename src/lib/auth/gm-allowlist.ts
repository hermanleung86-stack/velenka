/** Server-only GM identity. The list is never shipped as a client credential. */
export function configuredGmIds(raw = process.env.GM_USER_IDS): string[] {
  return (raw ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export function isConfiguredGm(userId: string | null | undefined, raw = process.env.GM_USER_IDS): boolean {
  if (!userId) return false;
  const ids = configuredGmIds(raw);
  return ids.length > 0 && ids.includes(userId);
}
