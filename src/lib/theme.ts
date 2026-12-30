import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export const THEME_KEY = "velenka-theme-v3";

export const THEME_IDS = ["sky", "rose", "paper", "ink"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const THEMES: {
  id: ThemeId;
  label: string;
  desc: string;
  swatch: [string, string, string];
}[] = [
  {
    id: "ink",
    label: "基礎款",
    desc: "夜墨檔案室，窗燈與細雨（預設免費）",
    swatch: ["#12100e", "#c8c2b6", "#efece4"],
  },
  {
    id: "sky",
    label: "晴雨",
    desc: "港霧窗雨，海軍墨字",
    swatch: ["#c5d3e2", "#2a5474", "#152433"],
  },
  {
    id: "rose",
    label: "夜薔薇",
    desc: "夜區燈火，酒紅巷口",
    swatch: ["#e2c2c8", "#8a3048", "#2c141c"],
  },
  {
    id: "paper",
    label: "卷宗",
    desc: "日間櫃檯，檔案紙頁",
    swatch: ["#e6decc", "#3a3530", "#1a1712"],
  },
];

const LIGHT: ThemeId[] = ["sky", "rose", "paper"];

const LEGACY_THEME: Record<string, ThemeId> = {
  bloom: "paper",
  dusk: "paper",
  lake: "sky",
};

export function isLightTheme(theme: ThemeId): boolean {
  return LIGHT.includes(theme);
}

export function isThemeId(value: string | null): value is ThemeId {
  return THEME_IDS.includes(value as ThemeId);
}

export function readTheme(): ThemeId {
  if (typeof window === "undefined") return "ink";
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    if (raw && raw in LEGACY_THEME) {
      const next = LEGACY_THEME[raw];
      window.localStorage.setItem(THEME_KEY, next);
      return next;
    }
    return isThemeId(raw) ? raw : "ink";
  } catch {
    return "ink";
  }
}

export const THEME_COLOR: Record<ThemeId, string> = {
  sky: "#c5d3e2",
  rose: "#e2c2c8",
  paper: "#e6decc",
  ink: "#12100e",
};

export const TOAST_SURFACE: Record<ThemeId, { bg: string; fg: string }> = {
  sky: { bg: "#f3f6f9", fg: "#152433" },
  rose: { bg: "#faf2f3", fg: "#2c141c" },
  paper: { bg: "#faf7f0", fg: "#1a1712" },
  ink: { bg: "#1c1a17", fg: "#efece4" },
};

export function applyTheme(theme: ThemeId) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLOR[theme]);
}

type ThemeCtx = {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
};

const Ctx = createContext<ThemeCtx>({
  theme: "ink",
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>("ink");

  useEffect(() => {
    const next = readTheme();
    setThemeState(next);
    applyTheme(next);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      setTheme: (next: ThemeId) => {
        setThemeState(next);
        applyTheme(next);
        try {
          window.localStorage.setItem(THEME_KEY, next);
        } catch {
          /* ignore */
        }
      },
    }),
    [theme],
  );

  return createElement(Ctx.Provider, { value }, children);
}

export function useTheme() {
  return useContext(Ctx);
}
