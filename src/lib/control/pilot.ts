const KEY = "velenka-pilot-id";
const CLAIM_PREFIX = "velenka-claim:";

function mint(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `p_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export function readPilotId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.sessionStorage.getItem(KEY)?.trim();
    if (existing) return existing;
    const id = mint();
    window.sessionStorage.setItem(KEY, id);
    return id;
  } catch {
    return mint();
  }
}

function claimKey(tabId: string) {
  return CLAIM_PREFIX + tabId.trim().toLowerCase();
}

export function rememberClaim(tabId: string, holder: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(claimKey(tabId), holder);
  } catch {
    /* ignore */
  }
}

export function hadClaim(tabId: string, holder: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(claimKey(tabId)) === holder;
  } catch {
    return false;
  }
}

export function forgetClaim(tabId: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(claimKey(tabId));
  } catch {
    /* ignore */
  }
}
