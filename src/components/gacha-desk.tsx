import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GACHA_KINDS, getRulesFn, setGachaDeskFn } from "@/lib/sheet/rules";
import { deleteGachaBackdropFn, gachaBackdropFn, uploadGachaBackdropFn } from "@/lib/sheet/backdrop";

function compress(file: File): Promise<string> {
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

export function GachaDesk() {
  const queryClient = useQueryClient();
  const rules = useQuery({ queryKey: ["game-rules"], queryFn: () => getRulesFn() });
  const backdrop = useQuery({ queryKey: ["gacha-backdrop"], queryFn: () => gachaBackdropFn() });
  const fileRef = useRef<HTMLInputElement>(null);
  const [kinds, setKinds] = useState<string[]>([...GACHA_KINDS]);

  useEffect(() => {
    if (!rules.data) return;
    setKinds(rules.data.gachaKinds ?? [...GACHA_KINDS]);
  }, [rules.data]);

  const save = useMutation({
    mutationFn: () => setGachaDeskFn({ data: { kinds } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["game-rules"], next);
      toast.success("抽獎類別已保存");
    },
    onError: () => toast.error("沒有保存"),
  });

  const upload = useMutation({
    mutationFn: (dataUrl: string) => uploadGachaBackdropFn({ data: { dataUrl } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["gacha-backdrop"], next);
      toast.success("抽獎背景已上載");
    },
    onError: () => toast.error("上載失敗"),
  });

  const remove = useMutation({
    mutationFn: () => deleteGachaBackdropFn({ data: {} }),
    onSuccess: (next) => {
      queryClient.setQueryData(["gacha-backdrop"], next);
      toast.success("已移除背景");
    },
    onError: () => toast.error("沒有移除"),
  });

  function toggle(kind: string) {
    setKinds((current) => (current.includes(kind) ? current.filter((row) => row !== kind) : [...current, kind]));
  }

  const photo = backdrop.data?.url;

  return (
    <section className="mt-6 space-y-4">
      <p className="text-sm leading-relaxed text-muted">
        勾了的類別才會進扭蛋。沒勾的不會抽到。更衣室裡解鎖方式是「扭蛋」的東西，才算進對應類別。人仔另外要在血量 2.0 勾過才會出現。玩家已經有的不會再抽到。
      </p>
      <div className="grid grid-cols-2 gap-2">
        {GACHA_KINDS.map((kind) => (
          <label key={kind} className="flex h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-border px-3 text-sm">
            <input type="checkbox" checked={kinds.includes(kind)} onChange={() => toggle(kind)} />
            {kind}
          </label>
        ))}
      </div>
      <button type="button" disabled={save.isPending} onClick={() => save.mutate()} className="h-11 rounded-[var(--radius-sm)] bg-fg px-4 text-sm text-bg disabled:opacity-40">
        {save.isPending ? "保存中" : "保存"}
      </button>
      <div className="border-t border-border pt-4">
        <h3 className="font-serif text-lg">抽獎背景</h3>
        <p className="mt-1 text-sm text-muted">抽獎動畫後面會用這張圖。沒有的話維持全黑。</p>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void compress(file)
              .then((dataUrl) => upload.mutate(dataUrl))
              .catch((err: Error) => toast.error(err.message || "讀圖失敗"));
          }}
        />
        {photo ? <img src={photo} alt="" className="mt-3 h-36 w-full rounded-[var(--radius-sm)] object-cover" /> : null}
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} className="h-11 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm">
            {upload.isPending ? "上載中" : photo ? "換背景" : "加入背景"}
          </button>
          {photo ? (
            <button type="button" onClick={() => remove.mutate()} className="h-11 rounded-[var(--radius-sm)] px-3 text-sm text-muted">
              移除
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
