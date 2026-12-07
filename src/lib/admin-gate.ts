const KEY = "velenka-admin-ok-2";

/** Local display only. It does not authorize any server write. */
export function isAdminUnlocked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setAdminChrome(on: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (on) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
    window.dispatchEvent(new Event("velenka-admin"));
  } catch {
    /* ignore */
  }
}

/** The shared PIN is no longer a credential. */
export function unlockAdmin(_pin: string): boolean {
  return false;
}
