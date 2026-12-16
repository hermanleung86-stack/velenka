import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { startRain, stopRain, playStamp } from "@/lib/atmosphere";

const PINS_KEY = "velenka-pins";
const DUTY_KEY = "velenka-duty-dismissed";
const SOUND_KEY = "velenka-sound";
const WEATHER_KEY = "velenka-weather";

function readList(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

function readFlag(key: string): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(key) === "1";
}

type ClerkCtx = {
  pins: string[];
  dutyOpen: boolean;
  sound: boolean;
  weather: boolean;
  togglePin: (id: string) => void;
  dismissDuty: () => void;
  setSound: (on: boolean) => void;
  setWeather: (on: boolean) => void;
  stamp: () => void;
};

const Ctx = createContext<ClerkCtx | null>(null);

export function ClerkProvider({ children }: { children: ReactNode }) {
  const [pins, setPins] = useState<string[]>([]);
  const [dutyOpen, setDutyOpen] = useState(false);
  const [sound, setSoundState] = useState(false);
  const [weather, setWeatherState] = useState(false);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setPins(readList(PINS_KEY).slice(0, 3));
    setDutyOpen(!readFlag(DUTY_KEY));
    setSoundState(readFlag(SOUND_KEY));
    setWeatherState(readFlag(WEATHER_KEY));
  }, []);

  useEffect(() => {
    function arm() {
      setArmed(true);
    }
    window.addEventListener("pointerdown", arm, { once: true });
    return () => window.removeEventListener("pointerdown", arm);
  }, []);

  useEffect(() => {
    if (sound && armed) startRain();
    else stopRain();
    return () => stopRain();
  }, [sound, armed]);

  const value = useMemo<ClerkCtx>(
    () => ({
      pins,
      dutyOpen,
      sound,
      weather,
      togglePin: (id: string) => {
        setPins((prev) => {
          const has = prev.includes(id);
          const next = has
            ? prev.filter((x) => x !== id)
            : [...prev, id].slice(-3);
          try {
            window.localStorage.setItem(PINS_KEY, JSON.stringify(next));
          } catch {
            /* ignore */
          }
          return next;
        });
      },
      dismissDuty: () => {
        setDutyOpen(false);
        try {
          window.localStorage.setItem(DUTY_KEY, "1");
        } catch {
          /* ignore */
        }
      },
      setSound: (on: boolean) => {
        setSoundState(on);
        setArmed(true);
        try {
          window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
        } catch {
          /* ignore */
        }
        if (on) startRain();
        else stopRain();
      },
      setWeather: (on: boolean) => {
        setWeatherState(on);
        try {
          window.localStorage.setItem(WEATHER_KEY, on ? "1" : "0");
        } catch {
          /* ignore */
        }
      },
      stamp: () => {
        if (sound) playStamp();
      },
    }),
    [pins, dutyOpen, sound, weather],
  );

  return createElement(Ctx.Provider, { value }, children);
}

export function useClerk(): ClerkCtx {
  const ctx = useContext(Ctx);
  if (!ctx) {
    return {
      pins: [],
      dutyOpen: false,
      sound: false,
      weather: false,
      togglePin: () => {},
      dismissDuty: () => {},
      setSound: () => {},
      setWeather: () => {},
      stamp: () => {},
    };
  }
  return ctx;
}

export function useOpenFile() {
  const { stamp } = useClerk();
  return useCallback(
    (open: () => void) => {
      stamp();
      const reduce =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        open();
        return;
      }
      document.documentElement.classList.add("file-pull");
      window.setTimeout(() => {
        open();
        window.setTimeout(() => {
          document.documentElement.classList.remove("file-pull");
        }, 40);
      }, 220);
    },
    [stamp],
  );
}
