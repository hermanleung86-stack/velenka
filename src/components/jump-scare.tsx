import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Clock, Eye, Ghost, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { fireScareFn, peekScareFn } from "@/lib/sheet/scare";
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
  if (file.type === "image/gif" || /\.gif$/i.test(file.name)) {
    if (file.size > 2_400_000) return Promise.reject(new Error("GIF 太大，請小於 2MB"));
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

export function JumpScareDesk({ cards }: { cards: HubCard[] }) {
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
      toast.error("先勾選要驚嚇的角色");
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
        <p className="text-sm leading-relaxed text-muted">
          五格各自一張圖、一句話。按該格的測試或放出。只打到下面勾選、而且正在看自己角色卡的人。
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

      <FoldSection title="現在隊伍" className="mt-8" defaultOpen={false}>
          {members.length > 0 ? (
            <div className="flex gap-3 pb-1 text-xs text-muted">
              <button type="button" onClick={() => setPicked(members.map((item) => item.tabId))}>
                全選
              </button>
              <button type="button" onClick={() => setPicked([])}>
                全不選
              </button>
            </div>
          ) : null}
        {members.length === 0 ? (
          <p className="mt-3 text-sm leading-relaxed text-muted">
            還沒有組隊。請先到組隊分頁勾選這次冒險的角色。
          </p>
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
