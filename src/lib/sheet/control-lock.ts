export const CONTROL_STALE_MS = 120_000;

export type ControlLock = {
  tabId: string;
  holder: string;
  beat: number;
};

export type ControlView = {
  held: boolean;
  mine: boolean;
  tabId: string;
};

export function controlKey(tabId: string): string {
  return tabId.trim().toLowerCase();
}

export function readControl(
  lock: ControlLock | undefined,
  holder: string,
  now: number,
): ControlView {
  if (!lock || now - lock.beat > CONTROL_STALE_MS) {
    return { held: false, mine: false, tabId: lock?.tabId ?? "" };
  }
  return {
    held: true,
    mine: lock.holder === holder,
    tabId: lock.tabId,
  };
}

export function claimControl(
  lock: ControlLock | undefined,
  tabId: string,
  holder: string,
  now: number,
): { ok: boolean; lock: ControlLock; view: ControlView } {
  const view = readControl(lock, holder, now);
  if (view.held && !view.mine) {
    return { ok: false, lock: lock as ControlLock, view };
  }
  const next: ControlLock = { tabId: tabId.trim(), holder, beat: now };
  return {
    ok: true,
    lock: next,
    view: { held: true, mine: true, tabId: next.tabId },
  };
}

export function beatControl(
  lock: ControlLock | undefined,
  holder: string,
  now: number,
): ControlLock | undefined {
  const view = readControl(lock, holder, now);
  if (!view.mine || !lock) return lock;
  return { ...lock, beat: now };
}

export function releaseControl(
  lock: ControlLock | undefined,
  holder: string,
  now: number,
): ControlLock | undefined {
  const view = readControl(lock, holder, now);
  if (!view.mine) return lock && view.held ? lock : undefined;
  return undefined;
}
