import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Clock, Eye, Ghost, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { fireScareFn, getBreakScareFn, peekScareFn, setBreakScareFn } from "@/lib/sheet/scare";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { loadAdventureFn } from "@/lib/sheet/server";
import { useLiveInterval } from "@/lib/live-interval";
import { Button } from "@/components/ui/button";
import { FoldSection } from "@/components/fold-section";
import { FileFrame } from "@/components/chrome";
import { StickyPortrait } from "@/components/sticky-portrait";
import { cn } from "@/lib/utils";
import type { HubCard } from "@/lib/sheet/hub";
import type { ScareMood } from "@/lib/sheet/scare-db";

const SCARE_POLL_MS = 500;
const DEFAULT_LINE = "看見你了";
const DEFAULT_SRC = "https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/jump-scare.jpg";
const SLOT_COUNT = 5;
const SLOT_KEY = "velenka-scare-slots";

const MOODS: { id: ScareMood; label: string }[] = [
  { id: "ghost", label: "幽靈光" },
  { id: "shake", label: "快速震動" },
  { id: "warm", label: "溫暖" },
  { id: "grim", label: "霸氣" },
  { id: "blood", label: "名字血紅" },
];

type ScareShow = {
  src: string;
  line: string;
  ms: number;
  gif: boolean;
  mood: ScareMood;
};

type ScareSlot = {
  src: string;
  gif: boolean;
  line: string;
  mood: ScareMood;
  secs: number;
};

function clampSlotSecs(value: unknown) {
  const n = Math.round(Number(value) || 0);
  if (!Number.isFinite(n) || n < 1) return 3;
  return Math.min(15, n);
}

function emptySlots(): ScareSlot[] {
  return Array.from({ length: SLOT_COUNT }, () => ({
    src: "",
    gif: false,
    line: "",
    mood: "ghost",
    secs: 3,
  }));
}

function readSlots(): ScareSlot[] {
  const fallback = emptySlots();
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(SLOT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(parsed)) return fallback;
    return fallback.map((slot, i) => {
      const row = parsed[i] as Partial<ScareSlot> | undefined;
      if (!row || typeof row !== "object") return slot;
      return {
        src: typeof row.src === "string" ? row.src : "",
        gif: Boolean(row.gif),
        line: typeof row.line === "string" ? row.line.slice(0, 80) : "",
        mood:
          row.mood === "shake" || row.mood === "warm" || row.mood === "grim" || row.mood === "ghost" || row.mood === "blood"
            ? row.mood
            : "ghost",
        secs: clampSlotSecs(row.secs),
      };
    });
  } catch {
    return fallback;
  }
}

function writeSlots(slots: ScareSlot[]) {
  try {
    window.localStorage.setItem(SLOT_KEY, JSON.stringify(slots));
  } catch {
    try {
      window.localStorage.setItem(
        SLOT_KEY,
        JSON.stringify(slots.map((slot) => ({ ...slot, src: "" }))),
      );
    } catch {
      /* quota */
    }
  }
}

function hitsTarget(tabId: string, targets: string[]) {
  const key = tabId.trim().toLowerCase();
  if (!key || targets.length === 0) return false;
  return targets.some((id) => id.trim().toLowerCase() === key);
}

function compressScare(file: File): Promise<string> {
  if (file.type === "image/gif" || file.type === "image/webp" || /\.(gif|webp)$/i.test(file.name)) {
    if (file.size > 2_400_000) return Promise.reject(new Error("動態圖太大（上限 2MB）"));
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        if (!result.startsWith("data:image/")) {
          reject(new Error("讀取 GIF 失敗"));
          return;
        }
        resolve(result);
      };
      reader.onerror = () => reject(new Error("讀取 GIF 失敗"));
      reader.readAsDataURL(file);
    });
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 960;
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
      resolve(canvas.toDataURL("image/jpeg", 0.74));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("無法讀圖"));
    };
    img.src = url;
  });
}

function ScareStage({ show, onDone }: { show: ScareShow; onDone: () => void }) {
  const [ready, setReady] = useState(!show.gif);

  useEffect(() => {
    if (!show.gif) {
      setReady(true);
      return;
    }
    setReady(false);
    const warm = window.setTimeout(() => setReady(true), 160);
    return () => window.clearTimeout(warm);
  }, [show.src, show.gif]);

  useEffect(() => {
    if (!ready) return;
    const hide = window.setTimeout(onDone, show.ms);
    return () => window.clearTimeout(hide);
  }, [ready, show.ms, onDone]);

  return (
    <div
      className={cn(
        "jump-scare",
        `is-${show.mood}`,
        show.gif && "is-gif",
        ready && "is-ready",
      )}
      role="presentation"
      style={{ "--scare-ms": `${show.ms}ms` } as CSSProperties}
    >
      <img src={show.src} alt="" decoding="sync" />
      {show.gif && !ready ? <span className="jump-scare-veil" /> : null}
      <p className="jump-scare-kicker">市政廳檔案室</p>
      <p className="jump-scare-line">{show.line}</p>
    </div>
  );
}

export function JumpScareWatch({ tabId }: { tabId: string }) {
  const live = useLiveInterval(SCARE_POLL_MS);
  const seen = useRef<number | null>(null);
  const blobRef = useRef<string | null>(null);
  const [show, setShow] = useState<ScareShow | null>(null);
  const cue = useQuery({
    queryKey: ["jump-scare"],
    queryFn: () => peekScareFn(),
    refetchInterval: live,
  });

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = DEFAULT_SRC;
  }, []);

  useEffect(() => {
    const token = cue.data?.token;
    if (typeof token !== "number") return;
    if (seen.current == null) {
      seen.current = token;
      return;
    }
    if (token === seen.current) return;
    seen.current = token;
    if (!hitsTarget(tabId, cue.data?.targets ?? [])) return;
    const src = cue.data?.hasImage ? `/api/scare-image?t=${token}` : DEFAULT_SRC;
    const line = cue.data?.line?.trim() || DEFAULT_LINE;
    const secs = Math.max(1, Math.min(15, cue.data?.secs || 3));
    const gif = Boolean(cue.data?.gif);
    let stop = false;

    void (async () => {
      let url = src;
      if (cue.data?.hasImage) {
        try {
          const res = await fetch(src, { cache: "no-store" });
          if (!res.ok) throw new Error("missing");
          const blob = await res.blob();
          if (stop) return;
          if (blobRef.current) URL.revokeObjectURL(blobRef.current);
          url = URL.createObjectURL(blob);
          blobRef.current = url;
        } catch {
          url = DEFAULT_SRC;
        }
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = url;
      try {
        await img.decode();
      } catch {
        /* still show */
      }
      if (stop) return;
      setShow({ src: url, line, ms: secs * 1000, gif, mood: cue.data?.mood || "ghost" });
    })();

    return () => {
      stop = true;
    };
  }, [
    tabId,
    cue.data?.token,
    cue.data?.hasImage,
    cue.data?.line,
    cue.data?.secs,
    cue.data?.gif,
    cue.data?.targets,
    cue.data?.mood,
  ]);

  useEffect(() => {
    if (show) return;
    if (!blobRef.current) return;
    URL.revokeObjectURL(blobRef.current);
    blobRef.current = null;
  }, [show]);

  if (!show) return null;
  return <ScareStage show={show} onDone={() => setShow(null)} />;
}


export type BreakScareEvent = { id: string; at: number } | null;

/** 壓力爆發驚嚇：GM 開關開住時，以 GM 動態圖取代正常爆發畫面。 */
export function BreakScareWatch({
  tabId,
  breakEvent,
}: {
  tabId: string;
  breakEvent: BreakScareEvent;
}) {
  const live = useLiveInterval(15_000);
  const [show, setShow] = useState<ScareShow | null>(null);
  const [reduced, setReduced] = useState(false);
  const processing = useRef<string | null>(null);
  const blobRef = useRef<{ version: number; url: string } | null>(null);
  const config = useQuery({
    queryKey: ["break-scare"],
    queryFn: () => getBreakScareFn(),
    refetchInterval: live,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  // 開卡預載動態圖，爆發嗰陣唔使等 load。
  useEffect(() => {
    const data = config.data;
    if (!data?.enabled || !data.hasImage) return;
    if (blobRef.current?.version === data.version) return;
    let stop = false;
    void (async () => {
      try {
        const res = await fetch(`/api/break-scare-image?v=${data.version}`, { cache: "no-store" });
        if (!res.ok) return;
        const blob = await res.blob();
        if (stop) return;
        if (blobRef.current) URL.revokeObjectURL(blobRef.current.url);
        const url = URL.createObjectURL(blob);
        blobRef.current = { version: data.version, url };
        const img = new Image();
        img.src = url;
        await img.decode().catch(() => undefined);
      } catch { /* 爆發時再試 */ }
    })();
    return () => { stop = true; };
  }, [config.data]);

  useEffect(() => {
    if (!breakEvent?.id) return;
    const key = `velenka-break-scare-seen-${tabId}`;
    let seen: string | null = null;
    try { seen = window.localStorage.getItem(key); } catch { /* ignore */ }
    if (seen === breakEvent.id || processing.current === breakEvent.id) return;
    processing.current = breakEvent.id;
    const mark = () => { try { window.localStorage.setItem(key, breakEvent.id); } catch { /* ignore */ } };
    let stop = false;
    void (async () => {
      // 爆發嗰刻攞最新開關狀態，唔好俾 stale cache 食咗。
      const fresh = (await config.refetch().catch(() => null))?.data ?? config.data;
      if (stop) return;
      if (Date.now() - breakEvent.at > 24 * 3600_000) { mark(); return; }
      if (!fresh?.enabled || !fresh.hasImage) { mark(); return; }
      let url = blobRef.current?.version === fresh.version
        ? blobRef.current.url
        : `/api/break-scare-image?v=${fresh.version}`;
      if (url.startsWith("/api/")) {
        try {
          const res = await fetch(url, { cache: "no-store" });
          if (res.ok) {
            const blob = await res.blob();
            if (blobRef.current) URL.revokeObjectURL(blobRef.current.url);
            url = URL.createObjectURL(blob);
            blobRef.current = { version: fresh.version, url };
          }
        } catch { /* 用原 URL 照播 */ }
      }
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => undefined);
      if (stop) return;
      mark();
      setShow({ src: url, line: "壓力爆發", ms: fresh.secs * 1000, gif: fresh.gif, mood: "ghost" });
    })();
    return () => { stop = true; processing.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabId, breakEvent?.id, breakEvent?.at]);

  if (!show) return null;
  if (reduced) {
    return (
      <div className="jump-scare is-ready" role="presentation">
        <ReducedScareImage src={show.src} ms={show.ms} onDone={() => setShow(null)} />
        <p className="jump-scare-kicker">市政廳檔案室</p>
        <p className="jump-scare-line">{show.line}</p>
      </div>
    );
  }
  return <ScareStage show={show} onDone={() => setShow(null)} />;
}

function ReducedScareImage({ src, ms, onDone }: { src: string; ms: number; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = ref.current;
      if (!canvas) return;
      const scale = Math.min(1, 1280 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 960) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 960) * scale));
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = src;
    const hide = window.setTimeout(() => doneRef.current(), ms);
    return () => window.clearTimeout(hide);
  }, [src, ms]);
  return <canvas ref={ref} aria-hidden="true" style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
}

function BreakScareDesk({ slots, onPreview }: { slots: ScareSlot[]; onPreview: (show: ScareShow) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [secs, setSecs] = useState(3);
  const config = useQuery({ queryKey: ["break-scare"], queryFn: () => getBreakScareFn() });
  useEffect(() => { if (config.data) setSecs(config.data.secs); }, [config.data?.secs]);
  const save = useMutation({
    mutationFn: (input: { enabled?: boolean; image?: string; secs?: number }) =>
      setBreakScareFn({ data: { clerkPin: ADMIN_PIN, ...input } }),
    onSuccess: () => { void config.refetch(); toast.success("壓力爆發驚嚇已更新"); },
    onError: () => toast.error("更新失敗"),
  });
  const on = Boolean(config.data?.enabled);
  return (
    <FoldSection title="壓力爆發驚嚇" className="panel mt-8 p-4">
      <p className="kicker">STRESS BREAK SCARE</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <span className="flex-1" />
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="壓力爆發驚嚇開關"
          disabled={save.isPending || config.isLoading}
          onClick={() => save.mutate({ enabled: !on })}
          className={cn(
            "relative h-11 w-16 shrink-0 rounded-full border transition-colors",
            on ? "border-red-400 bg-red-950" : "border-border bg-elevated",
          )}
        >
          <span className={cn("absolute top-[9px] size-6 rounded-full bg-fg transition-all", on ? "left-8" : "left-1")} />
          <span className="sr-only">{on ? "開" : "關"}</span>
        </button>
      </div>
      <p className="mt-1 text-sm text-fg">{on ? (config.data?.hasImage ? "而家：開" : "而家：開，未設定動態圖") : "而家：關"}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-[220px_1fr]">
        <div className="overflow-hidden rounded-[var(--radius-sm)] bg-elevated outline outline-1 -outline-offset-1 outline-fg/15">
          {config.data?.hasImage ? (
            <img src={`/api/break-scare-image?v=${config.data.version}`} alt="壓力爆發動態圖" className="aspect-square w-full object-cover" />
          ) : (
            <div className="flex aspect-square items-center justify-center text-sm text-subtle">未設定動態圖</div>
          )}
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/gif,image/webp,image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              void compressScare(file)
                .then((src) => save.mutate({ image: src }))
                .catch((err: Error) => toast.error(err.message || "讀取圖片失敗"));
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="size-4" />上載 GIF／WebP
            </Button>
            {config.data?.hasImage ? (
              <Button type="button" variant="outline" onClick={() => save.mutate({ image: "" })}>清除動態圖</Button>
            ) : null}
            {slots.map((slot, i) => slot.src ? (
              <Button key={i} type="button" variant="outline" onClick={() => save.mutate({ image: slot.src })}>
                用第 {i + 1} 格
              </Button>
            ) : null)}
          </div>
          <label className="kicker mt-4 flex items-center gap-1"><Clock className="size-3" />顯示秒數</label>
          <div className="mt-1 flex max-w-xs gap-2">
            <input
              type="number" min={1} max={15} value={secs}
              onChange={(e) => setSecs(clampSlotSecs(e.target.value))}
              className="h-10 w-24 rounded-[var(--radius-sm)] border border-border bg-elevated px-2.5 text-sm text-fg outline-none"
            />
            <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ secs })}>
              儲存秒數
            </Button>
          </div>
          <Button
            type="button"
            className="mt-4"
            disabled={!config.data?.hasImage}
            onClick={() => onPreview({
              src: `/api/break-scare-image?v=${config.data?.version ?? 0}`,
              line: "壓力爆發",
              ms: secs * 1000,
              gif: Boolean(config.data?.gif),
              mood: "ghost",
            })}
          >
            <Eye className="size-4" />試播
          </Button>
        </div>
      </div>
    </FoldSection>
  );
}

export function JumpScareDesk({ cards, onOpenDesk }: { cards: HubCard[]; onOpenDesk?: (desk: "party") => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const pickSlot = useRef(0);
  const [slots, setSlots] = useState<ScareSlot[]>(emptySlots);
  const [picked, setPicked] = useState<string[]>([]);
  const [preview, setPreview] = useState<ScareShow | null>(null);
  const [armed, setArmed] = useState<number | null>(null);
  const adventure = useQuery({
    queryKey: ["adventure"],
    queryFn: () => loadAdventureFn(),
    refetchInterval: 8_000,
  });
  const partyIds = adventure.data ?? [];
  const members = partyIds.map((id) => {
    const card = cards.find((item) => item.tabId === id);
    return {
      tabId: id,
      name: card?.name || id,
      portrait: card?.portrait ?? null,
    };
  });

  useEffect(() => {
    setSlots(readSlots());
  }, []);

  useEffect(() => {
    const ids = members.map((item) => item.tabId);
    setPicked((prev) => {
      if (ids.length === 0) return [];
      if (prev.length === 0) return ids;
      const keep = prev.filter((id) => ids.includes(id));
      const extra = ids.filter((id) => !prev.includes(id));
      return [...keep, ...extra];
    });
  }, [partyIds.join("|")]);

  const fire = useMutation({
    mutationFn: (payload: {
      image?: string;
      line?: string;
      secs?: number;
      targets: string[];
      mood?: ScareMood;
    }) => fireScareFn({ data: payload }),
    onSuccess: (_cue, payload) =>
      toast.success(`已放出驚嚇。${payload.targets.length} 個勾選角色會看到`),
    onError: () => toast.error("驚嚇沒送出去"),
    onSettled: () => setArmed(null),
  });

  function patchSlot(index: number, next: Partial<ScareSlot>) {
    setSlots((prev) => {
      const copy = prev.map((slot, i) => (i === index ? { ...slot, ...next } : slot));
      writeSlots(copy);
      return copy;
    });
  }

  function clip(slot: ScareSlot): ScareShow {
    return {
      src: slot.src || DEFAULT_SRC,
      gif: Boolean(slot.src) && slot.gif,
      line: slot.line.trim() || DEFAULT_LINE,
      ms: clampSlotSecs(slot.secs) * 1000,
      mood: slot.mood || "ghost",
    };
  }

  function send(index: number) {
    if (picked.length === 0) {
      toast.error("未勾選角色");
      return;
    }
    const slot = slots[index];
    if (!slot) return;
    setArmed(index);
    fire.mutate({
      image: slot.src || undefined,
      line: slot.line.trim() || undefined,
      secs: clampSlotSecs(slot.secs),
      targets: picked,
      mood: slot.mood || "ghost",
    });
  }

  return (
    <div className="mt-6">
      {preview ? <ScareStage show={preview} onDone={() => setPreview(null)} /> : null}
      <FoldSection title="驚嚇" className="panel p-4">
        <p className="kicker">JUMP SCARE</p>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const index = pickSlot.current;
            const gif = file.type === "image/gif" || /\.gif$/i.test(file.name);
            void compressScare(file)
              .then((src) => {
                patchSlot(index, { src, gif });
                toast.success(`第 ${index + 1} 格已備好`);
              })
              .catch((err: Error) => toast.error(err.message || "讀取圖片失敗"));
          }}
        />
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {slots.map((slot, index) => (
            <article key={index} className="slip p-3">
              <p className="slip-index">SCARE-0{index + 1}</p>
              <div className="mt-2 flex gap-3">
                <button
                  type="button"
                  aria-label={`上載第 ${index + 1} 格圖片`}
                  onClick={() => {
                    pickSlot.current = index;
                    fileRef.current?.click();
                  }}
                  className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] bg-elevated outline outline-1 -outline-offset-1 outline-fg/15"
                >
                  {slot.src ? (
                    <img src={slot.src} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="flex flex-col items-center gap-0.5 text-subtle">
                      <ImagePlus className="size-5" />
                      <span className="text-[10px] tracking-wide">上載</span>
                    </span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <label className="kicker">文字</label>
                  <input
                    value={slot.line}
                    maxLength={80}
                    placeholder="看見你了"
                    onChange={(e) => patchSlot(index, { line: e.target.value })}
                    className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-elevated px-2.5 text-sm text-fg outline-none"
                  />
                  <label className="kicker mt-2 flex items-center gap-1">
                    <Clock className="size-3" />
                    秒數
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={slot.secs}
                    onChange={(e) =>
                      patchSlot(index, { secs: clampSlotSecs(e.target.value) })
                    }
                    className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-elevated px-2.5 text-sm text-fg outline-none"
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {MOODS.map((mood) => (
                  <button
                    key={mood.id}
                    type="button"
                    aria-pressed={slot.mood === mood.id}
                    onClick={() => patchSlot(index, { mood: mood.id })}
                    className={cn(
                      "h-8 rounded-[var(--radius-xs)] border px-2 text-[11px] tracking-wide",
                      slot.mood === mood.id
                        ? "border-fg bg-elevated text-fg"
                        : "border-transparent text-subtle hover:text-fg",
                    )}
                  >
                    {mood.label}
                  </button>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreview(clip(slot))}
                >
                  <Eye className="size-4" />
                  測試
                </Button>
                <Button
                  type="button"
                  disabled={fire.isPending}
                  onClick={() => send(index)}
                >
                  <Ghost className="size-4" />
                  {fire.isPending && armed === index ? "放出中…" : "放出"}
                </Button>
              </div>
            </article>
          ))}
        </div>
      </FoldSection>

      <BreakScareDesk slots={slots} onPreview={setPreview} />
      <FoldSection title="現在隊伍" className="mt-8">
          {members.length > 0 ? (
            <div className="flex gap-3 pb-1 text-xs text-muted">
              <button type="button" className="min-h-11 rounded-[var(--radius-sm)] border border-border px-3 underline underline-offset-2" onClick={() => setPicked(members.map((item) => item.tabId))}>
                全選
              </button>
              <button type="button" className="min-h-11 rounded-[var(--radius-sm)] border border-border px-3 underline underline-offset-2" onClick={() => setPicked([])}>
                全不選
              </button>
            </div>
          ) : null}
        {members.length === 0 ? (
          <div className="mt-3">
            <p className="text-sm leading-relaxed text-muted">還沒有組隊。</p>
            {onOpenDesk ? <button type="button" onClick={() => onOpenDesk("party")} className="mt-3 min-h-11 rounded-[var(--radius-sm)] bg-accent px-4 text-sm text-accent-fg transition-opacity hover:opacity-85">去組隊勾選角色 ›</button> : null}
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {members.map((member) => {
              const on = picked.includes(member.tabId);
              return (
                <li key={member.tabId}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setPicked((prev) =>
                        on
                          ? prev.filter((id) => id !== member.tabId)
                          : [...prev, member.tabId],
                      )
                    }
                    className={cn(
                      "panel flex min-h-14 w-full items-center gap-3 p-2.5 text-left",
                      on && "ring-1 ring-fg/30",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border",
                        on ? "border-fg bg-accent text-accent-fg" : "border-border text-subtle",
                      )}
                    >
                      {on ? <Check className="size-4" /> : null}
                    </span>
                    <FileFrame
                      compact
                      className="size-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated"
                    >
                      {member.portrait || member.tabId ? (
                        <StickyPortrait
                          id={member.tabId}
                          src={member.portrait}
                          alt=""
                          fallback={member.name}
                          className="size-12 object-cover object-top"
                        />
                      ) : (
                        <div className="flex size-12 items-center justify-center font-serif text-lg text-subtle">
                          {member.name.slice(0, 1)}
                        </div>
                      )}
                    </FileFrame>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif text-lg leading-tight">
                        {member.name}
                      </p>
                      <p className="kicker mt-0.5 truncate">檔案 {member.tabId}</p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </FoldSection>
    </div>
  );
}
