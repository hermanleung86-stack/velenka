import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ExportOverlay } from "@/components/export-overlay";
import { cardFileName, renderCitizenCard } from "@/lib/id-card";
import { listMissionsFn } from "@/lib/sheet/missions";
import type { Character } from "@/lib/sheet/types";

export function IdCardExport({ character }: { character: Character }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const missions = useQuery({
    queryKey: ["missions"],
    queryFn: () => listMissionsFn(),
  });

  async function make() {
    setBusy(true);
    try {
      const key = character.tabId.trim().toLowerCase();
      const rows = missions.data ?? (await listMissionsFn());
      const done = rows
        .filter((row) => row.done.some((id) => id.trim().toLowerCase() === key))
        .map((row) => row.title.trim() || row.id);
      const blob = await renderCitizenCard(character, done);
      const next = URL.createObjectURL(blob);
      setUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return next;
      });
      setOpen(true);
    } catch {
      toast.error("無法繪製公民卡");
    } finally {
      setBusy(false);
    }
  }

  async function blobOf() {
    if (!url) return null;
    const res = await fetch(url);
    return res.blob();
  }

  async function download() {
    const blob = await blobOf();
    if (!blob) return;
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = cardFileName(character);
    a.click();
    URL.revokeObjectURL(href);
    toast.success("已下載公民卡圖片");
  }

  async function share() {
    const blob = await blobOf();
    if (!blob) return;
    const file = new File([blob], cardFileName(character), { type: "image/png" });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    try {
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `${character.name} · 瓦倫卡公民卡`,
          text: `${character.name} · 檔案 ${character.tabId}`,
        });
        return;
      }
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast.success("已複製公民卡，可貼到 Instagram / WhatsApp / Discord");
    } catch {
      await download();
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label="匯出公民卡"
        title="匯出公民卡圖片"
        onClick={() => void make()}
        disabled={busy}
        className="flex h-11 items-center gap-1 rounded-[var(--radius-sm)] px-1.5 text-fg hover:bg-elevated disabled:opacity-50"
      >
        <span className="kicker whitespace-nowrap">公民卡-》</span>
        <Share2 className="size-5" />
      </button>
      {open && url ? (
        <ExportOverlay
          kicker="CIVIC PASS"
          title="公民卡快照"
          onClose={() => setOpen(false)}
        >
          <img
            src={url}
            alt={`${character.name} 公民卡`}
            className="mx-auto max-h-[58dvh] w-auto max-w-full rounded-[var(--radius-md)] border border-border object-contain"
          />
          <p className="mt-3 text-xs leading-relaxed text-muted">
            手機按分享會開系統選單，可選 Instagram、WhatsApp、Discord。電腦可下載或複製圖片後貼上。
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => void download()}>
              <Download className="size-4" />
              下載
            </Button>
            <Button type="button" onClick={() => void share()}>
              <Share2 className="size-4" />
              分享
            </Button>
          </div>
        </ExportOverlay>
      ) : null}
    </>
  );
}
