import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { FileFrame } from "@/components/chrome";
import { JobBar } from "@/components/job-bar";
import { StickyPortrait } from "@/components/sticky-portrait";
import { cutoutFlatScreen, cutoutFromSrc, fitBodyHeight, shrinkDataUrl, type JobProgress } from "@/lib/portrait-cutout";
import { characterCutoutPath, characterOriginalPath, portraitFileKey, type CutoutKind } from "@/lib/sheet/portrait-url";
import { compressPortrait } from "@/components/portrait-upload";
import { deleteCutoutFn, listCutoutsFn, uploadCutoutFn } from "@/lib/sheet/cutout";
import { uploadCharacterPortraitFn } from "@/lib/sheet/server";
import { ensureOriginalFn, generateFigureFn, listOriginalsFn } from "@/lib/sheet/figure-gen";
import type { HubCard } from "@/lib/sheet/hub";
import { cn } from "@/lib/utils";

function readCutout(file: File, kind: CutoutKind, onProgress?: JobProgress): Promise<string> {
  const url = URL.createObjectURL(file);
  return cutoutFromSrc(url, kind === "body" ? 1200 : 960, onProgress).finally(() => {
    URL.revokeObjectURL(url);
  });
}

function Slot({
  tabId,
  kind,
  label,
  at,
  uploading,
  progress,
  detail,
  onPick,
  onClear,
}: {
  tabId: string;
  kind: CutoutKind;
  label: string;
  at?: number;
  uploading: boolean;
  progress: number;
  detail: string;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const src = at ? characterCutoutPath(tabId, kind, String(at)) : null;
  return (
    <div className="min-w-0 flex-1">
      <p className="kicker mb-1.5">{label}</p>
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "relative flex w-full items-end justify-center overflow-hidden rounded-[var(--radius-sm)] border border-border bg-elevated",
          "h-40",
          uploading && "opacity-60",
        )}
      >
        {src ? (
          <img
            src={src}
            alt=""
            className={cn(
              "max-h-full max-w-full",
              kind === "body" ? "object-contain object-bottom" : "h-full w-full object-cover object-top",
            )}
          />
        ) : (
          <span className="flex flex-col items-center gap-1 pb-8 text-subtle">
            <ImagePlus className="size-5" />
            <span className="text-xs">上載</span>
          </span>
        )}
        {uploading ? (
          <span className="absolute inset-x-2 bottom-2">
            <JobBar label={detail} value={progress} />
          </span>
        ) : null}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPick(file);
        }}
      />
      {src ? (
        <button
          type="button"
          onClick={onClear}
          className="mt-1.5 flex h-9 w-full items-center justify-center gap-1 rounded-[var(--radius-sm)] text-xs text-muted hover:bg-elevated hover:text-fg"
        >
          <Trash2 className="size-3.5" />
          移除
        </button>
      ) : (
        <p className="mt-1.5 h-9 text-center text-[11px] leading-9 text-subtle">每角色一張</p>
      )}
    </div>
  );
}

type GenJob = { progress: number; detail: string };

const GEN_LIMIT = 2;

export function PortraitDesk({ cards }: { cards: HubCard[] }) {
  const queryClient = useQueryClient();
  const [jobs, setJobs] = useState<Record<string, GenJob>>({});
  const [uploads, setUploads] = useState<Record<string, GenJob>>({});
  const queued = useRef(new Set<string>());
  const waiting = useRef<{ id: string; name: string; kinds: Array<"body" | "zoom"> }[]>([]);
  const running = useRef(0);
  const creeps = useRef<Record<string, number>>({});
  const alive = useRef(true);
  const cutouts = useQuery({
    queryKey: ["character-cutouts"],
    queryFn: () => listCutoutsFn(),
  });
  const originals = useQuery({
    queryKey: ["character-originals"],
    queryFn: () => listOriginalsFn(),
  });
  const map = cutouts.data ?? {};
  const originalMap = originals.data ?? {};

  const upload = useMutation({
    mutationFn: (payload: { id: string; kind: CutoutKind; dataUrl: string }) =>
      uploadCutoutFn({ data: payload }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["character-cutouts"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      toast.success("已存去背圖");
    },
    onError: () => toast.error("上載失敗"),
  });

  const uploadBase = useMutation({
    mutationFn: (payload: { id: string; dataUrl: string }) =>
      uploadCharacterPortraitFn({ data: payload }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["character-cutouts"] });
      void queryClient.invalidateQueries({ queryKey: ["character-originals"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      toast.success("已換成底圖");
    },
    onError: () => toast.error("底圖上載失敗"),
  });

  const remove = useMutation({
    mutationFn: (payload: { id: string; kind: CutoutKind }) =>
      deleteCutoutFn({ data: payload }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["character-cutouts"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      toast.success("已移除");
    },
    onError: () => toast.error("移除失敗"),
  });

  function metaOf(tabId: string) {
    return map[portraitFileKey(tabId)] ?? map[tabId] ?? {};
  }

  function originalAt(tabId: string) {
    return originalMap[portraitFileKey(tabId)] ?? originalMap[tabId] ?? 0;
  }

  function missingKinds(tabId: string): Array<"body" | "zoom"> {
    const meta = metaOf(tabId);
    const kinds: Array<"body" | "zoom"> = [];
    if (!meta.body) kinds.push("body");
    if (!meta.zoom) kinds.push("zoom");
    return kinds;
  }

  const pending = cards.filter((card) => missingKinds(card.tabId).length > 0);

  function stopCreep(id: string) {
    const timer = creeps.current[id];
    if (timer != null) window.clearInterval(timer);
    delete creeps.current[id];
  }

  function patchJob(id: string, progress: number, detail?: string) {
    if (!alive.current) return;
    setJobs((current) => {
      const prev = current[id];
      if (!prev) return current;
      return { ...current, [id]: { progress, detail: detail ?? prev.detail } };
    });
  }

  function startCreep(id: string, from: number, cap: number, detail: string) {
    stopCreep(id);
    patchJob(id, from, detail);
    creeps.current[id] = window.setInterval(() => {
      setJobs((current) => {
        const prev = current[id];
        if (!prev) return current;
        const progress = Math.min(cap, prev.progress + (cap - prev.progress) * 0.08);
        return { ...current, [id]: { ...prev, progress } };
      });
    }, 400);
  }

  async function makeFigures(tabId: string, name: string, kinds: Array<"body" | "zoom">) {
    startCreep(tabId, 0.04, 0.16, "保存原頭像");
    await ensureOriginalFn({ data: { id: tabId } });
    void queryClient.invalidateQueries({ queryKey: ["character-originals"] });
    if (!alive.current) return false;
    let saved = false;
    for (const kind of kinds) {
      const part = kind === "body" ? "全身" : "特寫";
      startCreep(tabId, 0.18, 0.62, `生成${part}`);
      const row = await generateFigureFn({ data: { id: tabId, kind } });
      stopCreep(tabId);
      saved = true;
      void queryClient.invalidateQueries({ queryKey: ["character-cutouts"] });
      if (!alive.current) return saved;
      try {
        patchJob(tabId, 0.7, `${part}去背`);
        const fetched = await fetch(row.url);
        if (!fetched.ok) throw new Error("讀不到生成圖");
        const blob = await fetched.blob();
        const raw = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("讀不到生成圖"));
          reader.readAsDataURL(blob);
        });
        let dataUrl = await cutoutFlatScreen(raw, 2048);
        if (kind === "body" && row.heightCm) {
          patchJob(tabId, 0.9, `按身高 ${row.heightCm}cm`);
          dataUrl = await fitBodyHeight(dataUrl, row.heightCm);
        }
        dataUrl = await shrinkDataUrl(dataUrl);
        if (!alive.current) return saved;
        await uploadCutoutFn({ data: { id: tabId, kind, dataUrl } });
        void queryClient.invalidateQueries({ queryKey: ["character-cutouts"] });
        void queryClient.invalidateQueries({ queryKey: ["character"] });
        void queryClient.invalidateQueries({ queryKey: ["roster"] });
      } catch (error) {
        toast.error(error instanceof Error ? `${name} ${part}：${error.message}` : `${name} ${part}已生成，去背失敗`);
      }
      patchJob(tabId, 0.94, `${part}已存`);
    }
    return saved;
  }

  function pump() {
    while (running.current < GEN_LIMIT && waiting.current.length > 0) {
      const job = waiting.current.shift()!;
      running.current += 1;
      void makeFigures(job.id, job.name, job.kinds)
        .then((ok) => {
          if (ok && alive.current) toast.success(`${job.name} 已生成`);
        })
        .catch((error: unknown) => {
          toast.error(error instanceof Error ? `${job.name}：${error.message}` : `${job.name} 生成失敗`);
        })
        .finally(() => {
          running.current -= 1;
          queued.current.delete(job.id);
          stopCreep(job.id);
          if (alive.current) {
            setJobs((current) => {
              const next = { ...current };
              delete next[job.id];
              return next;
            });
          }
          pump();
        });
    }
  }

  function enqueue(id: string, name: string, kinds: Array<"body" | "zoom">) {
    if (kinds.length === 0 || queued.current.has(id)) return;
    queued.current.add(id);
    waiting.current.push({ id, name, kinds });
    if (alive.current) setJobs((current) => ({ ...current, [id]: { progress: 0.02, detail: "排隊" } }));
    pump();
  }

  function fillBlanks() {
    for (const card of pending) enqueue(card.tabId, card.name, missingKinds(card.tabId));
  }

  function makeOne(tabId: string, name: string) {
    enqueue(tabId, name, missingKinds(tabId));
  }

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      for (const id of Object.keys(creeps.current)) stopCreep(id);
    };
  }, []);

  const jobCount = Object.keys(jobs).length;

  async function pick(tabId: string, kind: CutoutKind, file: File) {
    const key = `${tabId}:${kind}`;
    setUploads((current) => ({ ...current, [key]: { progress: 0.02, detail: "讀取圖片" } }));
    try {
      const dataUrl = await readCutout(file, kind, (value, label) => {
        setUploads((current) => ({
          ...current,
          [key]: { progress: value, detail: label || "去背" },
        }));
      });
      await upload.mutateAsync({ id: tabId, kind, dataUrl });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "讀圖失敗");
    } finally {
      setUploads((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }

  return (
    <FoldSection title="角色圖" className="mt-2">
      <button
        type="button"
        disabled={!cutouts.isSuccess || pending.length === 0}
        onClick={fillBlanks}
        className="mt-3 h-11 w-full rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50"
      >
        {jobCount > 0 ? `生成中（${jobCount}）` : pending.length === 0 ? "全部都有全身和特寫" : `為缺少的角色生成（${pending.length}）`}
      </button>
      {cards.length === 0 ? (
        <div className="mt-6 rounded-[var(--radius-sm)] border border-dashed border-border p-4">
          <p className="text-sm text-muted">角色庫還是空的。</p>
          <a href="/hall/index.html" className="mt-3 inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-accent px-4 text-sm text-accent-fg transition-opacity hover:opacity-85">去大堂建立角色 ›</a>
        </div>
      ) : (
        <ul className="mt-2 grid items-start gap-2 xl:grid-cols-2">
          {cards.map((card) => {
            const meta = metaOf(card.tabId);
            return (
              <li key={card.tabId} className="panel p-2">
                <div className="mb-1.5 flex items-center gap-2">
                  <FileFrame
                    compact
                    className="size-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated"
                  >
                    <StickyPortrait
                      id={card.tabId}
                      src={card.portrait}
                      alt=""
                      fallback={card.name}
                      className="size-12 object-cover object-top"
                    />
                  </FileFrame>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-lg leading-tight">{card.name}</p>
                    <p className="kicker mt-0.5 truncate">檔案 {card.tabId}</p>
                    {originalAt(card.tabId) ? (
                      <img
                        src={characterOriginalPath(card.tabId, String(originalAt(card.tabId)))}
                        alt=""
                        className="mt-1 h-8 w-8 rounded-[var(--radius-sm)] object-cover"
                      />
                    ) : (
                      <p className="mt-1 text-[11px] text-subtle">原頭像尚未保存</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(jobs[card.tabId]) || missingKinds(card.tabId).length === 0}
                    onClick={() => makeOne(card.tabId, card.name)}
                    className="h-10 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs disabled:opacity-50"
                  >
                    {jobs[card.tabId] ? "生成中…" : missingKinds(card.tabId).length === 0 ? "已有" : "生成全身和特寫"}
                  </button>
                  <label className="flex h-10 shrink-0 cursor-pointer items-center rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg">
                    {uploadBase.isPending ? "上載中…" : "上傳底圖"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={uploadBase.isPending}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        void compressPortrait(file)
                          .then((dataUrl) => uploadBase.mutate({ id: card.tabId, dataUrl }))
                          .catch(() => toast.error("讀取圖片失敗"));
                      }}
                    />
                  </label>
                </div>
                {jobs[card.tabId] ? (
                  <div className="mb-3">
                    <JobBar label={jobs[card.tabId]!.detail} value={jobs[card.tabId]!.progress} />
                  </div>
                ) : null}
                <div className="flex gap-3">
                  <Slot
                    tabId={card.tabId}
                    kind="body"
                    label="全身"
                    at={meta.body}
                    uploading={Boolean(uploads[`${card.tabId}:body`])}
                    progress={uploads[`${card.tabId}:body`]?.progress ?? 0}
                    detail={uploads[`${card.tabId}:body`]?.detail ?? "去背"}
                    onPick={(file) => void pick(card.tabId, "body", file)}
                    onClear={() => remove.mutate({ id: card.tabId, kind: "body" })}
                  />
                  <Slot
                    tabId={card.tabId}
                    kind="zoom"
                    label="特寫"
                    at={meta.zoom}
                    uploading={Boolean(uploads[`${card.tabId}:zoom`])}
                    progress={uploads[`${card.tabId}:zoom`]?.progress ?? 0}
                    detail={uploads[`${card.tabId}:zoom`]?.detail ?? "去背"}
                    onPick={(file) => void pick(card.tabId, "zoom", file)}
                    onClear={() => remove.mutate({ id: card.tabId, kind: "zoom" })}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </FoldSection>
  );
}
