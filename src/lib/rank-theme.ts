import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export const RANK_MODE_KEY = "velenka-rank-mode";

export const RANK_IDS = ["貴族", "菁英", "香戶", "平民", "山民", "貧民"] as const;
export type RankId = (typeof RANK_IDS)[number];
export type RankMode = "off" | "rank";

export function normalizeRank(origin: string): RankId | "" {
  const t = origin.replace(/\s+/g, "").trim();
  if (!t) return "";
  if ((RANK_IDS as readonly string[]).includes(t)) return t as RankId;
  if (/貴族|noble|royal/i.test(t)) return "貴族";
  if (/菁英|精英|elite/i.test(t)) return "菁英";
  if (/香戶|香户/i.test(t)) return "香戶";
  if (/山民|mountain/i.test(t)) return "山民";
  if (/貧民|贫民|slum|poor/i.test(t)) return "貧民";
  if (/平民|common/i.test(t)) return "平民";
  return "";
}

export function readRankMode(): RankMode {
  if (typeof window === "undefined") return "off";
  try {
    return window.localStorage.getItem(RANK_MODE_KEY) === "rank" ? "rank" : "off";
  } catch {
    return "off";
  }
}

export function applyRankTheme(mode: RankMode, origin: string) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (mode !== "rank") {
    root.removeAttribute("data-rank-mode");
    root.removeAttribute("data-rank");
    return;
  }
  root.setAttribute("data-rank-mode", "rank");
  const rank = normalizeRank(origin);
  if (rank) root.setAttribute("data-rank", rank);
  else root.removeAttribute("data-rank");
}

type RankCtx = {
  mode: RankMode;
  origin: string;
  rank: RankId | "";
  setMode: (mode: RankMode) => void;
  setOrigin: (origin: string) => void;
};

const Ctx = createContext<RankCtx>({
  mode: "off",
  origin: "",
  rank: "",
  setMode: () => {},
  setOrigin: () => {},
});

export function RankThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<RankMode>("off");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    const next = readRankMode();
    setModeState(next);
    applyRankTheme(next, origin);
  }, []);

  useEffect(() => {
    applyRankTheme(mode, origin);
  }, [mode, origin]);

  const value = useMemo<RankCtx>(
    () => ({
      mode,
      origin,
      rank: normalizeRank(origin),
      setMode: (next) => {
        setModeState(next);
        try {
          window.localStorage.setItem(RANK_MODE_KEY, next);
        } catch {
          /* ignore */
        }
      },
      setOrigin,
    }),
    [mode, origin],
  );

  return createElement(Ctx.Provider, { value }, children);
}

export function useRankTheme() {
  return useContext(Ctx);
}
