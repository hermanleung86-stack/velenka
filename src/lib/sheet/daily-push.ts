const HK_OFFSET_MS = 8 * 60 * 60 * 1000;
const RETRY_MS = 15 * 60 * 1000;
const STAMP_FILE = "/workspace/.data/sheet-daily-push.json";
const MAX_TIMER_MS = 2_147_000_000;

export type HkWall = {
  y: number;
  m: number;
  d: number;
  hour: number;
  minute: number;
  second: number;
  ms: number;
};

type DailySlot = {
  busy?: Promise<void> | null;
  timer?: ReturnType<typeof setTimeout> | null;
  date?: string;
  lastAttempt?: number;
  afterTen?: string;
};

function slot(): DailySlot {
  const g = globalThis as typeof globalThis & { __velenkaDailyPush__?: DailySlot };
  g.__velenkaDailyPush__ ??= {};
  return g.__velenkaDailyPush__;
}

export function hkWall(now: number): HkWall {
  const shifted = new Date(now + HK_OFFSET_MS);
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth() + 1,
    d: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    ms: shifted.getUTCMilliseconds(),
  };
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function hkDateKey(now: number): string {
  const w = hkWall(now);
  return `${w.y}-${pad(w.m)}-${pad(w.d)}`;
}

/** Next 08:00 Asia/Hong_Kong, as a UTC timestamp. Exact 08:00:00.000 returns `now`. */
export function nextEightHkt(now: number): number {
  const w = hkWall(now);
  const today = Date.UTC(w.y, w.m - 1, w.d);
  const past =
    w.hour > 8 ||
    (w.hour === 8 && (w.minute > 0 || w.second > 0 || w.ms > 0));
  if (past) return Date.UTC(w.y, w.m - 1, w.d + 1);
  return today;
}

export function msUntilNextEight(now: number): number {
  const next = nextEightHkt(now);
  if (next > now) return next - now;
  const w = hkWall(now);
  return Date.UTC(w.y, w.m - 1, w.d + 1) - now;
}

export function isDailyPushDue(now: number, stampedDate: string): boolean {
  if (hkWall(now).hour < 8) return false;
  return stampedDate !== hkDateKey(now);
}

export function dailyPushSucceeded(result: {
  wrote: number;
  skipped: boolean;
  error?: string;
}): boolean {
  if (result.error) return false;
  return result.skipped || result.wrote > 0;
}

function arm(delay: number) {
  const s = slot();
  if (s.timer) clearTimeout(s.timer);
  const ms = Math.max(1000, Math.min(delay, MAX_TIMER_MS));
  const timer = setTimeout(() => {
    s.timer = null;
    void tick();
  }, ms);
  (timer as unknown as { unref?: () => void }).unref?.();
  s.timer = timer;
}

async function readStamp(): Promise<string> {
  const mem = slot().date ?? "";
  const file = await readFileStamp();
  const db = await readDbStamp();
  const date = [mem, file, db].sort().at(-1) ?? "";
  if (date) slot().date = date;
  return date;
}

async function readFileStamp(): Promise<string> {
  try {
    const { readFile } = await import("node:fs/promises");
    const raw = await readFile(STAMP_FILE, "utf8");
    const json = JSON.parse(raw) as { date?: string };
    return typeof json.date === "string" ? json.date : "";
  } catch {
    return "";
  }
}

async function readDbStamp(): Promise<string> {
  try {
    const { getSql } = await import("../db.ts");
    const sql = await getSql();
    const rows = await sql.query<{ day: string }>(
      `select day from sheet_daily_push where id = 'hub' limit 1`,
    );
    return rows[0]?.day ?? "";
  } catch {
    return "";
  }
}

async function writeStamp(date: string) {
  slot().date = date;
  try {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir("/workspace/.data", { recursive: true });
    await writeFile(STAMP_FILE, JSON.stringify({ date }), "utf8");
  } catch (err) {
    console.error("[daily-push] stamp file", err);
  }
  try {
    const { getSql } = await import("../db.ts");
    const sql = await getSql();
    await sql.query(
      `insert into sheet_daily_push (id, day, pushed_at)
       values ('hub', $1, $2)
       on conflict (id) do update set day = excluded.day, pushed_at = excluded.pushed_at`,
      [date, Date.now()],
    );
  } catch (err) {
    console.error("[daily-push] stamp db", err);
  }
}

function scheduleAfter(now: number, ok: boolean) {
  if (ok) {
    arm(msUntilNextEight(Date.now()));
    return;
  }
  if (hkWall(now).hour < 10) {
    arm(RETRY_MS);
    return;
  }
  arm(msUntilNextEight(Date.now()));
}

async function tick() {
  const s = slot();
  if (s.busy) return s.busy;
  const run = (async () => {
    const now = Date.now();
    try {
      if (hkWall(now).hour < 8) {
        if (!s.timer) arm(msUntilNextEight(now));
        return;
      }
      const stamped =
        s.date === hkDateKey(now) ? s.date : await readStamp();
      if (!isDailyPushDue(now, stamped)) {
        if (!s.timer) arm(msUntilNextEight(now));
        return;
      }
      const today = hkDateKey(now);
      if (hkWall(now).hour >= 10 && s.afterTen === today) {
        if (!s.timer) arm(msUntilNextEight(now));
        return;
      }
      const last = s.lastAttempt ?? 0;
      if (last > 0 && now - last < RETRY_MS) {
        if (!s.timer) arm(RETRY_MS - (now - last));
        return;
      }
      s.lastAttempt = now;
      if (hkWall(now).hour >= 10) s.afterTen = today;
      const { pushAllHubData } = await import("./server.ts");
      const result = await pushAllHubData("");
      const ok = dailyPushSucceeded(result);
      if (ok) await writeStamp(hkDateKey(Date.now()));
      console.info(
        `[daily-push] ${hkDateKey(now)} ok=${ok} wrote=${result.wrote} skipped=${result.skipped} error=${result.error ?? ""}`,
      );
      scheduleAfter(Date.now(), ok);
    } catch (err) {
      console.error("[daily-push] failed", err);
      scheduleAfter(Date.now(), false);
    }
  })();
  s.busy = run;
  try {
    await run;
  } finally {
    if (s.busy === run) s.busy = null;
  }
}

/** Arm the 08:00 HKT write-back. Safe to call on every request. No-op in the browser. */
export function ensureDailySheetPush(): void {
  if (typeof window !== "undefined") return;
  void tick();
}
