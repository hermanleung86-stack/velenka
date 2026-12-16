import { Eraser, ImagePlus, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { JobBar } from "@/components/job-bar";
import { cn } from "@/lib/utils";
import { cutoutPortrait } from "@/lib/portrait-cutout";

export function compressPortrait(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 720;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("無法讀圖"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("無法讀圖"));
    };
    img.src = url;
  });
}

export function PortraitPick({
  busy,
  onPick,
  className,
}: {
  busy?: boolean;
  onPick: (dataUrl: string) => void;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "absolute right-3 top-3 z-10 flex size-11 cursor-pointer items-center justify-center rounded-full bg-bg/78 text-fg shadow-sm backdrop-blur-sm hover:bg-bg",
        busy && "pointer-events-none opacity-50",
        className,
      )}
    >
      <ImagePlus className="size-5" />
      <span className="sr-only">更換頭像</span>
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void compressPortrait(file)
            .then(onPick)
            .catch(() => toast.error("讀取圖片失敗"));
        }}
      />
    </label>
  );
}

export function PortraitCutout({
  id,
  src,
  busy,
  onDone,
}: {
  id: string;
  src?: string | null;
  busy?: boolean;
  onDone: (dataUrl: string) => void;
}) {
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [detail, setDetail] = useState("去背");
  const blocked = busy || working;
  return (
    <>
      <button
        type="button"
        aria-label="移除頭像背景"
        title="移除頭像背景"
        disabled={blocked}
        onClick={() => {
          if (blocked) return;
          setWorking(true);
          setProgress(0.02);
          setDetail("讀取圖片");
          void cutoutPortrait(id, src ?? null, (value, label) => {
            setProgress(value);
            if (label) setDetail(label);
          })
            .then((dataUrl) => {
              onDone(dataUrl);
              toast.success("已移除背景");
            })
            .catch((err: Error) => toast.error(err.message || "去背失敗"))
            .finally(() => setWorking(false));
        }}
        className={cn(
          "absolute right-3 top-3 z-10 flex size-11 items-center justify-center rounded-full bg-bg/78 text-fg shadow-sm backdrop-blur-sm hover:bg-bg disabled:opacity-50",
        )}
      >
        {working ? <LoaderCircle className="size-5 animate-spin" /> : <Eraser className="size-5" />}
      </button>
      {working ? (
        <span className="absolute inset-x-3 bottom-3 z-10">
          <JobBar label={detail} value={progress} />
        </span>
      ) : null}
    </>
  );
}
