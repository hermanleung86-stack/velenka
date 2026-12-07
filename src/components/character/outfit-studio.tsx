import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { amIGmFn } from "@/lib/sheet/access";
import {
  applyOutfitFn,
  favoriteOutfitFn,
  importOutfitPlatesFn,
  listOutfitBoardFn,
  previewOutfitFn,
  revertOutfitFn,
} from "@/lib/sheet/outfit";
import { filterOutfits, type PoseId } from "@/lib/sheet/outfit-catalog";
import type { Character } from "@/lib/sheet/types";

function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("讀不到圖"));
    reader.readAsDataURL(file);
  });
}

export function OutfitStudio({ character, onClose }: { character: Character; onClose: () => void }) {
  const queryClient = useQueryClient();
  const board = useQuery({
    queryKey: ["outfit-board", character.tabId],
    queryFn: () => listOutfitBoardFn({ data: { tabId: character.tabId, name: character.name } }),
  });
  const [query, setQuery] = useState("");
  const [outfitId, setOutfitId] = useState("academy");
  const [poseId, setPoseId] = useState<PoseId>("stand");
  const [frame, setFrame] = useState<"body" | "head">("body");
  const [shown, setShown] = useState(character.wornBody || character.bodyPortrait || character.portrait || "");
  const [busy, setBusy] = useState(false);
  const [bodyFile, setBodyFile] = useState<File | null>(null);
  const [headFile, setHeadFile] = useState<File | null>(null);
  const gm = useQuery({ queryKey: ["am-i-gm"], queryFn: () => amIGmFn() });
  const outfits = filterOutfits(query, board.data?.outfits ?? []);
  const outfit = outfits.find((item) => item.id === outfitId) ?? outfits[0];
  const poses = outfit?.poses ?? [];
  const pose = poses.includes(poseId) ? poseId : poses[0] ?? "stand";
  const ready = Boolean(outfit && board.data?.ready.includes(`${outfit.id}:${pose}`));
  const applied =
    board.data?.applied?.outfit_id === outfit?.id && board.data?.applied?.pose_id === pose;
  const missing = board.isSuccess && !ready ? "這個組合還沒有圖。先保持上一個畫面。" : "";

  useEffect(() => {
    if (!outfit || !ready) return;
    let cancel = false;
    void previewOutfitFn({
      data: {
        tabId: character.tabId,
        name: character.name,
        outfitId: outfit.id,
        poseId: pose,
        slot: frame,
      },
    })
      .then((plate) => {
        if (cancel || !plate.ready) return;
        setShown(`data:${plate.mime};base64,${plate.data}`);
      })
      .catch(() => {
        /* 載圖失敗就留著上一張 */
      });
    return () => {
      cancel = true;
    };
  }, [character.tabId, character.name, outfit, pose, frame, ready]);

  function showCurrent(next: "body" | "head") {
    setFrame(next);
    if (ready) return;
    const src = next === "body"
      ? character.wornBody || character.bodyPortrait || character.portrait || ""
      : character.wornZoom || character.zoomPortrait || character.portrait || "";
    if (src) setShown(src);
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["outfit-board", character.tabId] });
    await queryClient.invalidateQueries({ queryKey: ["character", character.tabId] });
    await queryClient.invalidateQueries({ queryKey: ["character-cutouts"] });
  }

  async function apply() {
    if (!outfit) return;
    setBusy(true);
    try {
      const saved = await applyOutfitFn({
        data: { tabId: character.tabId, name: character.name, outfitId: outfit.id, poseId: pose },
      });
      setShown(frame === "body" ? saved.wornBody : saved.wornZoom);
      await refresh();
      toast.success("已套用造型");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "套用失敗，之前的造型還在");
    } finally {
      setBusy(false);
    }
  }

  async function favorite() {
    if (!outfit) return;
    setBusy(true);
    try {
      await favoriteOutfitFn({
        data: { tabId: character.tabId, name: character.name, outfitId: outfit.id, poseId: pose, on: true },
      });
      await refresh();
      toast.success("已收藏");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "收藏失敗");
    } finally {
      setBusy(false);
    }
  }

  async function uploadPlates() {
    if (!outfit || !bodyFile || !headFile) return;
    setBusy(true);
    try {
      const scope = character.name.includes("秋澄") ? "qiucheng" : character.tabId.trim().toLowerCase();
      await importOutfitPlatesFn({
        data: {
          items: [
            {
              characterId: scope,
              outfitId: outfit.id,
              poseId: pose,
              body: await readImage(bodyFile),
              head: await readImage(headFile),
            },
          ],
        },
      });
      await refresh();
      toast.success("已匯入這組圖");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "匯入失敗");
    } finally {
      setBusy(false);
    }
  }

  async function revert() {
    setBusy(true);
    try {
      await revertOutfitFn({ data: { tabId: character.tabId } });
      setShown(character.bodyPortrait || character.portrait || "");
      await refresh();
      toast.success("已換回原造型");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "沒有換回");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex bg-bg" onClick={onClose}>
      <section
        role="dialog"
        aria-label="造型"
        className="flex h-dvh w-full flex-col overflow-hidden p-3 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:gap-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mb-2 flex items-center gap-2">
            <h2 className="min-w-0 flex-1 font-serif text-xl">造型</h2>
            <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-[var(--radius-sm)] bg-elevated" aria-label="關閉">
              <X className="size-5" />
            </button>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-[var(--radius-lg)] bg-elevated">
            {shown ? (
              <img src={shown} alt="" className="size-full object-contain object-center" />
            ) : (
              <p className="p-6 text-sm text-muted">還沒有可顯示的圖。</p>
            )}
          </div>
          <p className="mt-2 text-sm text-muted">{applied ? "已套用" : "正在試穿"}{missing ? `。${missing}` : ""}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => showCurrent("body")} className={frame === "body" ? "h-11 rounded-[var(--radius-sm)] bg-fg text-sm text-bg" : "h-11 rounded-[var(--radius-sm)] bg-elevated text-sm"}>全身</button>
            <button type="button" onClick={() => showCurrent("head")} className={frame === "head" ? "h-11 rounded-[var(--radius-sm)] bg-fg text-sm text-bg" : "h-11 rounded-[var(--radius-sm)] bg-elevated text-sm"}>頭像</button>
          </div>
        </div>
        <div className="mt-3 flex min-h-0 flex-col gap-2 md:mt-0">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜尋衣服" className="h-11 rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            {outfits.map((item) => (
              <button key={item.id} type="button" onClick={() => setOutfitId(item.id)} className={item.id === outfit?.id ? "h-11 rounded-[var(--radius-sm)] bg-fg px-2 text-sm text-bg" : "h-11 rounded-[var(--radius-sm)] bg-elevated px-2 text-sm"}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {poses.map((id) => (
              <button key={id} type="button" onClick={() => setPoseId(id)} className={id === pose ? "h-11 rounded-[var(--radius-sm)] bg-fg text-sm text-bg" : "h-11 rounded-[var(--radius-sm)] bg-elevated text-sm"}>
                {id === "stand" ? "自然站立" : id === "arms" ? "抱臂" : id === "wave" ? "打招呼" : id === "step" ? "跨步" : "拿照片"}
              </button>
            ))}
          </div>
          <button type="button" disabled={busy || !ready} onClick={() => void apply()} className="h-12 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg disabled:opacity-50">套用造型</button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy || !ready} onClick={() => void favorite()} className="h-11 rounded-[var(--radius-sm)] bg-elevated text-sm disabled:opacity-50">收藏</button>
            <button type="button" disabled={busy} onClick={() => void revert()} className="h-11 rounded-[var(--radius-sm)] bg-elevated text-sm disabled:opacity-50">原造型</button>
          </div>
          {gm.data?.gm ? (
            <div className="grid gap-2 rounded-[var(--radius-sm)] bg-elevated p-2 text-sm">
              <p>GM 匯入 GPT 成品。全身和頭像要同一套。</p>
              <label className="flex h-11 items-center gap-2">
                全身
                <input type="file" accept="image/png,image/webp" onChange={(event) => setBodyFile(event.target.files?.[0] ?? null)} />
              </label>
              <label className="flex h-11 items-center gap-2">
                頭像
                <input type="file" accept="image/png,image/webp" onChange={(event) => setHeadFile(event.target.files?.[0] ?? null)} />
              </label>
              <button type="button" disabled={busy || !bodyFile || !headFile} onClick={() => void uploadPlates()} className="h-11 rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50">
                匯入這組
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
