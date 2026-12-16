import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { X } from "lucide-react";

export type GachaHandle = { play: () => void; stop: () => void };

export const GachaReveal = forwardRef<GachaHandle, {
  active: boolean;
  ready: boolean;
  name: string;
  photo?: string;
  background?: string | null;
  children?: React.ReactNode;
  onClose: () => void;
}>(function GachaReveal({ active, ready, name, photo, background, children, onClose }, ref) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [soon, setSoon] = useState(false);
  const [ended, setEnded] = useState(false);
  const cutout = useWhiteCutout(photo);

  useImperativeHandle(ref, () => ({
    play() {
      const video = videoRef.current;
      if (!video) return;
      setSoon(false);
      setEnded(false);
      video.loop = false;
      video.muted = false;
      video.volume = 1;
      video.currentTime = 0;
      void video.play().catch(() => {
        video.muted = true;
        void video.play();
      });
    },
    stop() {
      const video = videoRef.current;
      setSoon(false);
      setEnded(false);
      if (!video) return;
      video.pause();
      video.currentTime = 0;
    },
  }));

  const show = active && ready && (soon || ended);

  return (
    <div
      className={active ? "fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-5" : "pointer-events-none fixed top-0 left-0 -z-10 size-px overflow-hidden opacity-0"}
      style={active && background ? { backgroundImage: `linear-gradient(rgba(0,0,0,.45), rgba(0,0,0,.72)), url(${background})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
      role="dialog"
      aria-label="扭蛋結果"
      aria-hidden={active ? undefined : true}
    >
      <div className="relative w-full max-w-sm">
        {active ? (
          <button type="button" onClick={onClose} aria-label="關閉" className="absolute top-3 right-3 z-20 text-[#f6efe2]">
            <X className="size-5" />
          </button>
        ) : null}
        <video
          ref={videoRef}
          src="https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/gacha/cat.mp4"
          playsInline
          preload="auto"
          onTimeUpdate={(event) => {
            const video = event.currentTarget;
            if (video.duration && video.duration - video.currentTime <= 0.95) setSoon(true);
          }}
          onEnded={() => setEnded(true)}
          onError={() => setEnded(true)}
          className={ended ? "hidden" : "w-full rounded-2xl bg-black"}
        />
        {show ? (
          <div className={ended ? "gacha-pop" : "gacha-pop is-over"}>
            <div className="gacha-rays" aria-hidden />
            <div className="gacha-halo">
              {photo ? (
                cutout ? <img src={cutout} alt="" className="max-h-full max-w-full object-contain" /> : null
              ) : (
                children
              )}
            </div>
            <p className="mt-3 font-serif text-2xl leading-tight text-[#f6efe2]">{name}</p>
            <p className="mt-1 text-sm text-[#f6efe2]/80">扭到了</p>
            <button type="button" onClick={onClose} className="mt-4 h-12 w-full rounded-xl bg-[#f3e6c8] font-serif text-lg text-[#1c140c]">
              收下
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
});

function useWhiteCutout(src?: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!src) return;
    let dead = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) return;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const frame = ctx.getImageData(0, 0, width, height);
      const data = frame.data;
      for (let i = 0; i < data.length; i += 4) {
        const red = data[i] ?? 0;
        const green = data[i + 1] ?? 0;
        const blue = data[i + 2] ?? 0;
        const min = Math.min(red, green, blue);
        const max = Math.max(red, green, blue);
        if (min > 228 && max - min < 28) {
          const fade = Math.min(1, (min - 228) / 27);
          data[i + 3] = Math.round((data[i + 3] ?? 255) * (1 - fade));
        }
      }
      ctx.putImageData(frame, 0, 0);
      if (!dead) setUrl(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      if (!dead) setUrl(src);
    };
    img.src = src;
    return () => {
      dead = true;
    };
  }, [src]);
  return url;
}
