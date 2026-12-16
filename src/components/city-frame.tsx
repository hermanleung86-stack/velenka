import { useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useTheme, type ThemeId } from "@/lib/theme";
import { cn } from "@/lib/utils";

function Crest({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 64 72" fill="none">
      <path
        d="M32 4L58 16v22c0 16-11 26-26 30C17 64 6 54 6 38V16L32 4Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M20 30h24M32 18v28" stroke="currentColor" strokeWidth="1.2" />
      <text
        x="32"
        y="48"
        textAnchor="middle"
        fill="currentColor"
        fontSize="11"
        fontFamily="serif"
      >
        瓦
      </text>
    </svg>
  );
}

const FAR = [
  { l: "1%", w: "8%", h: "30%" },
  { l: "8%", w: "6%", h: "40%" },
  { l: "14%", w: "9%", h: "26%" },
  { l: "22%", w: "5%", h: "36%" },
  { l: "28%", w: "11%", h: "22%" },
  { l: "40%", w: "7%", h: "32%" },
  { l: "48%", w: "10%", h: "28%" },
  { l: "58%", w: "6%", h: "38%" },
  { l: "65%", w: "9%", h: "24%" },
  { l: "74%", w: "7%", h: "34%" },
  { l: "82%", w: "8%", h: "29%" },
  { l: "90%", w: "9%", h: "41%" },
] as const;

const NEAR = [
  { l: "0%", w: "7%", h: "48%" },
  { l: "6%", w: "10%", h: "38%" },
  { l: "16%", w: "5%", h: "54%" },
  { l: "22%", w: "12%", h: "36%" },
  { l: "36%", w: "8%", h: "46%" },
  { l: "52%", w: "9%", h: "40%" },
  { l: "62%", w: "6%", h: "58%" },
  { l: "70%", w: "11%", h: "42%" },
  { l: "84%", w: "7%", h: "50%" },
  { l: "92%", w: "8%", h: "37%" },
] as const;

const CITY_PHOTO: Record<ThemeId, string> = {
  ink: "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/night.jpg",
  rose: "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/rose.jpg",
  paper: "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/day.jpg",
  sky: "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/harbour.jpg",
};

export function CityFrame() {
  const { theme } = useTheme();
  const archive = useRouterState({
    select: (s) => s.location.pathname === "/",
  });
  const characterPage = useRouterState({
    select: (s) => s.location.pathname.startsWith("/c/"),
  });
  const src = archive ? "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/archive.jpg" : CITY_PHOTO[theme];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPhoto = failedSrc !== src;

  return (
    <>
      <div className={cn("city-frame", archive && "is-archive")} aria-hidden>
        <div className="city-sky" />
        {showPhoto ? (
          <img
            className="city-photo"
            src={src}
            alt=""
            onError={() => setFailedSrc(src)}
          />
        ) : null}
        <div className="city-haze" />
        {FAR.map((b, i) => (
          <span
            key={`f${i}`}
            className="city-bldg city-bldg-far"
            style={{ left: b.l, width: b.w, height: b.h }}
          />
        ))}
        {NEAR.map((b, i) => (
          <span
            key={`n${i}`}
            className="city-bldg city-bldg-near"
            style={{ left: b.l, width: b.w, height: b.h }}
          />
        ))}
        <div className="city-wet" />
        <div className="city-lamps" />
        <Crest className="city-crest city-crest-left" />
        <Crest className="city-crest city-crest-right" />
      </div>
      <div
        className={cn("city-weather", (archive || characterPage) && "is-archive")}
        aria-hidden
      >
        {archive || characterPage ? null : <div className="city-glass" />}
      </div>
    </>
  );
}
