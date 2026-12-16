const KEY = "velenka-admin-ok-2";
export const ADMIN_PIN = "NKknight86!";

export function isAdminUnlocked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function unlockAdmin(pin: string): boolean {
  if (pin.trim() !== ADMIN_PIN) return false;
  if (typeof window === "undefined") return true;
  try {
    window.localStorage.setItem(KEY, "1");
    window.dispatchEvent(new Event("velenka-admin"));
  } catch {
    /* ignore */
  }
  return true;
}
