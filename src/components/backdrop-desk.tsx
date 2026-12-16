import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deletePartyBackdropFn,
  listPartyBackdropsFn,
  uploadPartyBackdropFn,
} from "@/lib/sheet/backdrop";
import { FoldSection } from "@/components/fold-section";
import { cn } from "@/lib/utils";

function compressBackdrop(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1400;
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

export function BackdropDesk() {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const pickSlot = useRef(1);
  const [busy, setBusy] = useState<number | null>(null);
  const rows = useQuery({
    queryKey: ["party-backdrops"],
    queryFn: () => listPartyBackdropsFn(),
  });

  const upload = useMutation({
    mutationFn: (payload: { slot: number; dataUrl: string }) =>
      uploadPartyBackdropFn({ data: payload }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["party-backdrops"] });
      toast.success("背景已上載");
    },
    onError: () => toast.error("上載失敗"),
  });

  const remove = useMutation({
    mutationFn: (slot: number) => deletePartyBackdropFn({ data: { slot } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["party-backdrops"] });
      toast.success("已移除背景");
    },
    onError: () => toast.error("移除失敗"),
  });

  const slots = rows.data ?? Array.from({ length: 8 }, (_, i) => ({
    slot: i + 1,
    url: null as string | null,
    updatedAt: 0,
  }));

  return (
    <FoldSection title="背景" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        最多 8 張合照背景。上載後，角色卡按合照就能選這些圖。
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const slot = pickSlot.current;
          setBusy(slot);
          void compressBackdrop(file)
            .then((dataUrl) => upload.mutateAsync({ slot, dataUrl }))
            .catch((err: Error) => toast.error(err.message || "讀圖失敗"))
            .finally(() => setBusy(null));
        }}
      />
      <ul className="mt-5 grid grid-cols-2 gap-3">
        {slots.map((row) => (
          <li key={row.slot}>
            <button
              type="button"
              disabled={busy === row.slot}
              onClick={() => {
                pickSlot.current = row.slot;
                fileRef.current?.click();
              }}
              className={cn(
                "relative flex h-28 w-full items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-border bg-elevated",
                busy === row.slot && "opacity-60",
              )}
            >
              {row.url ? (
                <img src={row.url} alt="" className="size-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-1 text-subtle">
                  <ImagePlus className="size-5" />
                  <span className="text-xs">上載 {row.slot}</span>
                </span>
              )}
            </button>
            {row.url ? (
              <button
                type="button"
                onClick={() => remove.mutate(row.slot)}
                className="mt-1.5 flex h-9 w-full items-center justify-center gap-1 rounded-[var(--radius-sm)] text-xs text-muted hover:bg-elevated hover:text-fg"
              >
                <Trash2 className="size-3.5" />
                移除
              </button>
            ) : (
              <p className="mt-1.5 h-9 text-center text-[11px] leading-9 text-subtle">空位</p>
            )}
          </li>
        ))}
      </ul>
    </FoldSection>
  );
}
