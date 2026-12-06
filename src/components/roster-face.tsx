import { useEffect, useRef, useState } from "react";
import { StickyPortrait } from "@/components/sticky-portrait";
import { cn } from "@/lib/utils";

/** Face window matched to Amy-01's close-up: focus x/y, width as a fraction of the sheet. */
const FRAME: Record<string, { cx: number; cy: number; fw: number }> = {
  "amy-01": { cx: 0.74, cy: 0.2, fw: 0.48 },
  "don-01": { cx: 0.74, cy: 0.22, fw: 0.46 },
  "eva-01": { cx: 0.32, cy: 0.4, fw: 0.3 },
  "ff-01": { cx: 0.36, cy: 0.4, fw: 0.36 },
  "gary-01": { cx: 0.84, cy: 0.24, fw: 0.26 },
  "linda-01": { cx: 0.74, cy: 0.38, fw: 0.42 },
  "mark-01": { cx: 0.76, cy: 0.2, fw: 0.46 },
  "mavis-02": { cx: 0.26, cy: 0.13, fw: 0.2 },
  "shirley-01": { cx: 0.74, cy: 0.22, fw: 0.44 },
  "sica-01": { cx: 0.75, cy: 0.16, fw: 0.38 },
  "waffle-01": { cx: 0.4, cy: 0.38, fw: 0.55 },
  "wai-02": { cx: 0.76, cy: 0.2, fw: 0.46 },
};

function place(img: HTMLImageElement, frame: { cx: number; cy: number; fw: number }) {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  if (!W || !H) return null;
  let pw = frame.fw;
  let ph = (pw * W * 4) / (3 * H);
  if (ph > 1) {
    ph = 1;
    pw = (ph * H * 3) / (4 * W);
  }
  const x = Math.min(Math.max(0, frame.cx - pw / 2), 1 - pw);
  const y = Math.min(Math.max(0, frame.cy - ph / 2), 1 - ph);
  return {
    width: `${100 / pw}%`,
    height: `${100 / ph}%`,
    left: `${(-x / pw) * 100}%`,
    top: `${(-y / ph) * 100}%`,
  };
}

export function RosterFace({
  id,
  src,
  alt = "",
  className,
}: {
  id: string;
  src: string | null;
  alt?: string;
  className?: string;
}) {
  const frame = FRAME[id.trim().toLowerCase()];
  const sheet = Boolean(src && /character-portrait|\/portraits\//.test(src));
  const [box, setBox] = useState<{ left: string; top: string; width: string; height: string } | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !frame) return;
    const apply = () => {
      const next = place(img, frame);
      if (next) setBox(next);
    };
    if (img.complete) apply();
    else img.addEventListener("load", apply);
    return () => img.removeEventListener("load", apply);
  }, [frame, src]);

  if (!src || !frame || !sheet) {
    return (
      <StickyPortrait
        id={id}
        src={src}
        alt={alt}
        fallback={alt || id}
        className={cn("size-full object-cover", className)}
        style={{ objectPosition: "50% 18%" }}
      />
    );
  }

  return (
    <span className={cn("relative block overflow-hidden", className)}>
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        className="absolute max-w-none"
        style={box ?? { width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 18%" }}
      />
    </span>
  );
}
