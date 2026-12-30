import { FIGURE_MAX } from "./sheet/figures.ts";

export const CAT_NAMES = ["小灰", "煤球", "奶茶", "橘座", "三花"] as const;
export const PLAYER_TITLE = "撩貓者";
export const CAT_MISSION = "對5只貓表達善意";

const KEY = "velenka-player-ledger";
const MEOWS = ["喵。", "喵喵？", "喵嗚。", "喵——", "唔喵。", "喵喵喵。", "嘶、喵。", "喵嗯。", "短短一聲喵。", "把尾巴豎起來。喵。"];

export type PlayerLedger = {
  meows: number;
  titles: string[];
  cats: string[];
  goodwill: number;
  catUnlocked: boolean;
  catDone: boolean;
  tokens: number;
  exchange: number;
  coupons: number;
  figures: number[];
  looks: string[];
  blockedLooks: string[];
  avatar: string;
};

export function emptyLedger(): PlayerLedger {
  return { meows: 0, titles: [], cats: [], goodwill: 0, catUnlocked: false, catDone: false, tokens: 0, exchange: 0, coupons: 0, figures: [], looks: [], blockedLooks: [], avatar: "" };
}

export function normalizeLedger(raw: unknown): PlayerLedger {
  const base = emptyLedger();
  if (!raw || typeof raw !== "object") return base;
  const row = raw as Partial<PlayerLedger>;
  const titles = Array.isArray(row.titles) ? row.titles.map((item) => String(item)).filter(Boolean).slice(0, 12) : [];
  const cats = Array.isArray(row.cats) ? row.cats.map((item) => String(item)).filter(Boolean).slice(0, 5) : [];
  const figures = Array.isArray(row.figures)
    ? [...new Set(row.figures.map((item) => Math.round(Number(item))).filter((item) => item >= 1 && item <= FIGURE_MAX))]
    : [];
  const looks = Array.isArray(row.looks) ? [...new Set(row.looks.map((item) => String(item).trim()).filter(Boolean))].slice(0, 400) : [];
  const blockedLooks = Array.isArray(row.blockedLooks) ? [...new Set(row.blockedLooks.map((item) => String(item).trim()).filter(Boolean))].slice(0, 400) : [];
  return {
    meows: Math.max(0, Math.round(Number(row.meows) || 0)),
    titles,
    cats,
    goodwill: Math.max(0, Math.min(99, Math.round(Number(row.goodwill) || 0))),
    catUnlocked: Boolean(row.catUnlocked),
    catDone: Boolean(row.catDone),
    tokens: Math.max(0, Math.round(Number(row.tokens) || 0)),
    exchange: 0,
    coupons: Math.max(0, Math.round(Number(row.coupons) || 0)) + Math.max(0, Math.round(Number(row.exchange) || 0)) * 100,
    figures,
    looks,
    blockedLooks,
    avatar: typeof row.avatar === "string" ? row.avatar.trim().toLowerCase().slice(0, 80) : "",
  };
}

export function readLedger(): PlayerLedger {
  if (typeof window === "undefined") return emptyLedger();
  try {
    return normalizeLedger(JSON.parse(window.localStorage.getItem(KEY) || ""));
  } catch {
    return emptyLedger();
  }
}

export function writeLedger(ledger: PlayerLedger) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(normalizeLedger(ledger)));
}

/** 逗主頁的貓只是打招呼。不計善意，不完成任務，也不會解開任務。 */
export function pokeCat(ledger: PlayerLedger) {
  const prev = normalizeLedger(ledger);
  const meows = prev.meows + 1;
  const titles = [...prev.titles];
  if (meows >= 10 && !titles.includes(PLAYER_TITLE)) titles.push(PLAYER_TITLE);
  const next = normalizeLedger({ ...prev, meows, titles });
  writeLedger(next);
  return { ledger: next, line: MEOWS[(meows - 1) % MEOWS.length] ?? "喵。" };
}

export function meowTone(seed: number) {
  if (typeof window === "undefined") return;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const base = 480 + (seed % 6) * 70;
  osc.type = "triangle";
  osc.frequency.setValueAtTime(base, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(180, base * 0.5), ctx.currentTime + 0.16);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.22);
  osc.onended = () => void ctx.close();
}
