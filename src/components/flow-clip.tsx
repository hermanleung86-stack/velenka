import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Trash2, Upload, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { addFlowClipFn, getFlowClipFn, saveFlowClipsFn } from "@/lib/sheet/flow";
import type { FlowBeat, FlowClipMeta } from "@/lib/sheet/flow-db";

function clock(seconds: number) {
  const safe = Math.max(0, seconds);
  const min = Math.floor(safe / 60);
  const sec = Math.floor(safe % 60);
  return `${min}:${String(sec).padStart(2, "0")}`;
}

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });
}

function durationOf(url: string) {
  return new Promise<number>((resolve) => {
    const audio = new Audio(url);
    audio.onloadedmetadata = () => resolve(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => resolve(0);
  });
}

export function FlowClip({ beat }: { beat: Pick<FlowBeat, "id" | "clips"> }) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urls = useRef<Record<string, string>>({});
  const [ranges, setRanges] = useState<Record<string, { start: number; end: number }>>({});
  const [busy, setBusy] = useState(false);
  const clips = beat.clips ?? [];
  const sig = clips.map((clip) => `${clip.id}:${clip.in}:${clip.out}:${clip.dur}`).join("|");

  useEffect(() => {
    const next: Record<string, { start: number; end: number }> = {};
    for (const clip of clips) {
      next[clip.id] = {
        start: clip.in,
        end: clip.out > clip.in ? clip.out : clip.dur || clip.out,
      };
    }
    setRanges(next);
  }, [sig]);

  function apply(next: FlowBeat[]) {
    queryClient.setQueryData(["flow-beats"], next);
  }

  const saveOrder = useMutation({
    mutationFn: (next: FlowClipMeta[]) =>
      saveFlowClipsFn({ data: { id: beat.id, clips: next } }),
    onSuccess: apply,
    onError: () => toast.error("聲音順序沒有存好"),
  });

  function commit(clip: FlowClipMeta, start: number, end: number) {
    const span = Math.max(clip.dur, end, start, 0.1);
    const a = Math.max(0, Math.min(start, span));
    const b = Math.max(a + 0.05, Math.min(end, span));
    setRanges((prev) => ({ ...prev, [clip.id]: { start: a, end: b } }));
    if (Math.abs(a - clip.in) < 0.05 && Math.abs(b - clip.out) < 0.05) return;
    const next = clips.map((item) =>
      item.id === clip.id
        ? { ...item, in: Number(a.toFixed(2)), out: Number(b.toFixed(2)) }
        : item,
    );
    saveOrder.mutate(next);
  }

  function move(index: number, dir: -1 | 1) {
    const next = clips.slice();
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item!);
    saveOrder.mutate(next);
  }

  function remove(id: string) {
    audioRef.current?.pause();
    saveOrder.mutate(clips.filter((clip) => clip.id !== id));
  }

  async function onFiles(files: File[]) {
    const room = 8 - clips.length;
    if (room <= 0) {
      toast.error("一列最多 8 個聲音");
      return;
    }
    const picked = files.slice(0, room);
    setBusy(true);
    try {
      let latest: FlowBeat[] | null = null;
      for (const file of picked) {
        if (!file.type.startsWith("audio/") && !/\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name)) {
          toast.error(`${file.name} 不是聲音檔`);
          continue;
        }
        if (file.size > 8 * 1024 * 1024) {
          toast.error(`${file.name} 請小於 8MB`);
          continue;
        }
        const dataUrl = await readFile(file);
        const dur = Number((await durationOf(dataUrl)).toFixed(2));
        latest = await addFlowClipFn({
          data: {
            id: beat.id,
            clip: dataUrl,
            name: file.name,
            clipIn: 0,
            clipOut: dur,
            clipDur: dur,
          },
        });
      }
      if (latest) apply(latest);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "聲音沒有存好");
    } finally {
      setBusy(false);
    }
  }

  async function urlFor(clipId: string) {
    const cached = urls.current[clipId];
    if (cached) return cached;
    const data = await getFlowClipFn({ data: { id: beat.id, clipId } });
    const url = data?.clip ?? "";
    if (url) urls.current[clipId] = url;
    return url;
  }

  async function playOne(clip: FlowClipMeta, chain: FlowClipMeta[] = []) {
    const url = await urlFor(clip.id);
    if (!url) return;
    const audio = audioRef.current ?? new Audio();
    audioRef.current = audio;
    audio.pause();
    if (audio.src !== url) audio.src = url;
    const range = ranges[clip.id];
    const from = range?.start ?? clip.in;
    const to = (range?.end ?? clip.out) > from ? (range?.end ?? clip.out) : audio.duration || clip.dur;
    const stop = () => {
      if (audio.currentTime >= to - 0.03) {
        audio.pause();
        audio.removeEventListener("timeupdate", stop);
        const rest = chain.slice(1);
        if (rest[0]) void playOne(rest[0], rest);
      }
    };
    audio.addEventListener("timeupdate", stop);
    audio.currentTime = from;
    await audio.play();
  }

  async function play(clip?: FlowClipMeta) {
    setBusy(true);
    try {
      if (clip) await playOne(clip);
      else if (clips[0]) await playOne(clips[0], clips);
    } catch {
      toast.error("播放失敗");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1 border-l border-border px-1.5 py-1.5">
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) void onFiles(files);
        }}
      />
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={busy || clips.length >= 8}
          onClick={() => fileRef.current?.click()}
          className="inline-flex h-7 items-center gap-1 rounded-[var(--radius-xs)] border border-border px-1.5 text-[10px] text-muted hover:text-fg disabled:opacity-50"
        >
          <Upload className="size-3" />
          上傳
        </button>
        {clips.length > 1 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void play()}
            className="inline-flex h-7 items-center gap-1 rounded-[var(--radius-xs)] border border-border px-1.5 text-[10px] text-muted hover:text-fg"
          >
            <Volume2 className="size-3" />
            順序
          </button>
        ) : null}
      </div>
      {clips.length === 0 ? (
        <p className="text-[10px] leading-snug text-subtle">可上傳多個聲音，再用上下箭頭排順序</p>
      ) : (
        <ol className="space-y-1.5">
          {clips.map((clip, index) => {
            const range = ranges[clip.id] ?? { start: clip.in, end: clip.out || clip.dur };
            const span = Math.max(clip.dur, range.end, 0.1);
            return (
              <li key={clip.id} className="rounded-[var(--radius-xs)] bg-elevated/60 px-1 py-1">
                <div className="flex items-center gap-0.5">
                  <span className="w-3 shrink-0 text-[10px] tabular-nums text-subtle">{index + 1}</span>
                  <p className="min-w-0 flex-1 truncate text-[10px] text-muted">{clip.name || "聲音檔"}</p>
                  <button type="button" aria-label="上移" disabled={index === 0} onClick={() => move(index, -1)} className="flex size-5 items-center justify-center text-muted hover:text-fg disabled:opacity-30">
                    <ChevronUp className="size-3" />
                  </button>
                  <button type="button" aria-label="下移" disabled={index === clips.length - 1} onClick={() => move(index, 1)} className="flex size-5 items-center justify-center text-muted hover:text-fg disabled:opacity-30">
                    <ChevronDown className="size-3" />
                  </button>
                  <button type="button" aria-label="播放" disabled={busy} onClick={() => void play(clip)} className="flex size-5 items-center justify-center text-muted hover:text-fg">
                    <Volume2 className="size-3" />
                  </button>
                  <button type="button" aria-label="移除" onClick={() => remove(clip.id)} className="flex size-5 items-center justify-center text-subtle hover:text-hp">
                    <Trash2 className="size-3" />
                  </button>
                </div>
                <label className="block text-[10px] text-subtle">
                  起 {clock(range.start)}
                  <input
                    type="range"
                    min={0}
                    max={span}
                    step={0.1}
                    value={Math.min(range.start, span)}
                    onChange={(event) =>
                      setRanges((prev) => ({
                        ...prev,
                        [clip.id]: { start: Number(event.target.value), end: range.end },
                      }))
                    }
                    onPointerUp={(event) => commit(clip, Number(event.currentTarget.value), range.end)}
                    onKeyUp={(event) => commit(clip, Number(event.currentTarget.value), range.end)}
                    className="w-full"
                  />
                </label>
                <label className="block text-[10px] text-subtle">
                  迄 {clock(range.end)}
                  <input
                    type="range"
                    min={0}
                    max={span}
                    step={0.1}
                    value={Math.min(range.end, span)}
                    onChange={(event) =>
                      setRanges((prev) => ({
                        ...prev,
                        [clip.id]: { start: range.start, end: Number(event.target.value) },
                      }))
                    }
                    onPointerUp={(event) => commit(clip, range.start, Number(event.currentTarget.value))}
                    onKeyUp={(event) => commit(clip, range.start, Number(event.currentTarget.value))}
                    className="w-full"
                  />
                </label>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
