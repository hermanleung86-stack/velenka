import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { AlertTriangle, Hand, Swords, Trees, X } from "lucide-react";
import type { StressBreakScene } from "@/lib/sheet/stress-break";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Character } from "@/lib/sheet/types";
import {
  activeBreakLabels,
  latestStressBreak,
  recoverStressDrop,
  discardStressDrop,
  markBreakTarget,
  clearBreakStatus,
} from "@/lib/sheet/stress-break";
import {
  fireStressSnapFn,
  peekStressSnapFn,
  resolveStressSnapFn,
} from "@/lib/sheet/stress-snap";
import { loadPartyLiveFn } from "@/lib/sheet/server";
import { useLiveInterval } from "@/lib/live-interval";
import { PART_IDS, PART_LABEL, partDebuffLines, resolvePartMarks } from "@/lib/sheet/vitals";
import { PLAY_SYNC_MS } from "@/lib/sheet/types";

function sameId(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function firePartySnap(
  character: Character,
  partyIds: string[],
  mode: "snap" | "scold" = "snap",
) {
  const targets = partyIds.filter((id) => !sameId(id, character.tabId));
  if (targets.length === 0) return;
  void fireStressSnapFn({
    data: {
      fromId: character.tabId,
      fromName: character.name || character.tabId,
      targets,
      mode,
    },
  });
}

export function StressBreakChooser({
  onPick,
  onCancel,
}: {
  onPick: (scene: StressBreakScene) => void;
  onCancel: () => void;
}) {
  const panel = (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4">
      <article className="w-full max-w-md rounded-[var(--radius-sm)] bg-bg px-3 py-3 shadow-lg">
        <p className="kicker">壓力爆表</p>
        <p className="mt-1 font-serif text-lg leading-tight">現在是戰鬥中，還是戰鬥外？</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">按錯會收回剛剛那一點壓力，不會爆發。</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onPick("combat")}
            className="flex min-h-24 flex-col items-start gap-1 rounded-[var(--radius-sm)] border border-border bg-elevated px-3 py-3 text-left"
          >
            <Swords className="size-4 text-accent" />
            <span className="font-serif text-base">戰鬥中</span>
            <span className="text-[11px] leading-snug text-muted">
              失血、虛脫、武器脫手、道具掉落、手抖、發脾氣、心緒不靈、強制逃離、虛弱、回氣、爆發
            </span>
          </button>
          <button
            type="button"
            onClick={() => onPick("calm")}
            className="flex min-h-24 flex-col items-start gap-1 rounded-[var(--radius-sm)] border border-border px-3 py-3 text-left"
          >
            <Trees className="size-4 text-accent" />
            <span className="font-serif text-base">戰鬥外</span>
            <span className="text-[11px] leading-snug text-muted">
              失血、虛脫、道具掉落、視覺模糊、失去耐心、發脾氣、心緒不靈、罵單人、虛弱、回氣
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-2 flex h-11 w-full items-center justify-center rounded-[var(--radius-sm)] border border-border text-sm"
        >
          按錯
        </button>
      </article>
    </div>
  );
  if (typeof document === "undefined") return panel;
  return createPortal(panel, document.body);
}

export function StressBreakPanel({
  character,
  locked,
  onPlayPatch,
}: {
  character: Character;
  locked: boolean;
  onPlayPatch: (updater: (c: Character) => Character) => void;
}) {
  const latest = latestStressBreak(character);
  const effects = activeBreakLabels(character.stressBreaks);
  const drops = character.stressBreaks?.drops ?? [];
  const mates = usePartyMates().filter((row) => !sameId(row.tabId || row.id, character.tabId));
  const needScold = latest?.kind === "scold" && !latest.targetName;
  if (!needScold && effects.length === 0 && drops.length === 0) return null;

  return (
    <section className="mt-2 space-y-1">
      {needScold ? (
        <article className="slip border-stress/40 px-3 py-3">
          <p className="kicker flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 text-stress" />
            罵單人
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted">選一個對象進行壓力檢定。</p>
          <div className="mt-3 space-y-2">
            {mates.length === 0 ? (
              <p className="text-xs text-subtle">現在隊伍裡沒有其他人。</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {mates.map((mate) => (
                  <button
                    key={mate.id}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      const id = mate.tabId || mate.id;
                      onPlayPatch((c) => markBreakTarget(c, latest.id, mate.name || id));
                      firePartySnap(character, [id], "scold");
                      toast(`罵了「${mate.name || id}」`);
                    }}
                    className="h-10 rounded-[var(--radius-sm)] border border-border px-3 text-sm disabled:opacity-50"
                  >
                    {mate.name || mate.tabId}
                  </button>
                ))}
              </div>
            )}
          </div>
        </article>
      ) : null}
      {effects.map((row) => (
        <article key={row.key} className="slip flex items-center gap-1.5 px-2 py-1.5">
          <AlertTriangle className="size-3.5 shrink-0 text-stress" />
          <span className="min-w-0 flex-1 text-sm leading-tight">
            {row.title}{row.stacks > 1 ? ` ×${row.stacks}` : ""}：{row.detail}
          </span>
          <button
            type="button"
            aria-label={`移除${row.title}`}
            disabled={locked}
            onClick={() => {
              onPlayPatch((c) => clearBreakStatus(c, row.key));
              toast(`已移除「${row.title}」`);
            }}
            className="flex size-7 shrink-0 items-center justify-center text-muted hover:text-fg disabled:opacity-50"
          >
            <X className="size-3.5" />
          </button>
        </article>
      ))}
      {drops.length > 0 ? (
        <ul className="space-y-2">
          {drops.map((drop) => (
            <li key={drop.id} className="slip flex items-center gap-3 px-3 py-3">
              <Hand className="size-4 shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-base leading-tight">{drop.name}</span>
                <span className="mt-0.5 block text-xs text-muted">{drop.note}</span>
              </span>
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  onPlayPatch((c) => recoverStressDrop(c, drop.id));
                  toast.success(`已拾回「${drop.name}」`);
                }}
                className="shrink-0 rounded-[var(--radius-xs)] border border-border px-2 py-1 text-xs disabled:opacity-50"
              >
                拾取
              </button>
              <button
                type="button"
                aria-label={`移除${drop.name}`}
                disabled={locked}
                onClick={() => {
                  onPlayPatch((c) => discardStressDrop(c, drop.id));
                  toast(`已移除「${drop.name}」`);
                }}
                className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-xs)] text-muted hover:text-fg disabled:opacity-50"
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function StressSnapBanner({
  tabId,
  locked,
  onFail,
}: {
  tabId: string;
  locked: boolean;
  onFail: () => void;
}) {
  const queryClient = useQueryClient();
  const live = useLiveInterval(PLAY_SYNC_MS);
  const cue = useQuery({
    queryKey: ["stress-snap"],
    queryFn: () => peekStressSnapFn(),
    refetchInterval: live,
  });
  const resolve = useMutation({
    mutationFn: (result: "pass" | "fail") =>
      resolveStressSnapFn({ data: { tabId, result } }),
    onSuccess: (next) => queryClient.setQueryData(["stress-snap"], next),
  });

  const data = cue.data;
  if (!data?.token || !data.at) return null;
  if (Date.now() - data.at > 20 * 60 * 1000) return null;
  if (sameId(data.fromId, tabId)) return null;
  const hit = data.targets.some((id) => sameId(id, tabId));
  if (!hit) return null;
  const done = data.resolved[tabId.trim().toLowerCase()];
  if (done) {
    return (
      <p className="mt-3 text-xs leading-relaxed text-subtle">
        已回應 {data.fromName || "隊友"}
        {data.mode === "scold" ? " 的謾罵" : " 的發脾氣"}：
        {done === "fail" ? "壓力檢定失敗，壓力 +1" : "撐住了"}
      </p>
    );
  }

  return (
    <article className="slip mt-3 px-3 py-3">
      <p className="kicker">{data.mode === "scold" ? "被罵了" : "隊友壓力檢定"}</p>
      <p className="mt-1 text-sm leading-relaxed text-fg">
        {data.mode === "scold"
          ? `${data.fromName || "隊友"} 罵了你。請做壓力檢定；失敗者壓力 +1。`
          : `${data.fromName || "隊友"} 發脾氣。請做壓力檢定；失敗者壓力 +1。`}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={locked || resolve.isPending}
          onClick={() => resolve.mutate("pass")}
          className={cn(
            "h-10 rounded-[var(--radius-sm)] border text-sm",
            "border-border text-fg disabled:opacity-50",
          )}
        >
          撐住
        </button>
        <button
          type="button"
          disabled={locked || resolve.isPending}
          onClick={() => {
            resolve.mutate("fail");
            onFail();
          }}
          className="h-10 rounded-[var(--radius-sm)] border border-stress/50 bg-elevated text-sm text-fg disabled:opacity-50"
        >
          失敗 · 壓力 +1
        </button>
      </div>
    </article>
  );
}

export function usePartyMates() {
  const live = useLiveInterval(PLAY_SYNC_MS);
  const party = useQuery({
    queryKey: ["party-live"],
    queryFn: () => loadPartyLiveFn(),
    refetchInterval: live,
    staleTime: 0,
  });
  return party.data ?? [];
}

export function usePartyIds() {
  return usePartyMates().map((row) => row.tabId || row.id).filter(Boolean);
}

export function StatusBoard({
  character,
  hurtNote = "",
  crippleNote = "",
}: {
  character: Character;
  hurtNote?: string;
  crippleNote?: string;
}) {
  const marks = resolvePartMarks(
    character.parts,
    character.hp.current,
    character.hp.max,
    character.partMarks,
    character,
  );
  const red = PART_IDS.filter((id) => marks[id] === "crippled").map((id) => PART_LABEL[id]);
  const yellow = PART_IDS.filter((id) => marks[id] === "hurt").map((id) => PART_LABEL[id]);
  const impact = partDebuffLines(marks);
  const other: string[] = [];
  for (const drop of character.stressBreaks?.drops ?? []) {
    other.push(drop.kind === "weapon" ? `掉了武器 ${drop.name}` : `掉了道具 ${drop.name}`);
  }
  if ((character.stressTemp ?? 0) > 0) other.push(`臨時壓力 ${character.stressTemp}`);
  if (character.nameBlood) other.push("名字染血");
  if ((character.energy?.max ?? 0) > 0 && Math.round(character.energy.current) <= 0) other.push("沒有能量");
  const stress = activeBreakLabels(character.stressBreaks);
  const body: string[] = [];
  if (Math.round(character.hp.current) <= 0) body.push("倒下");
  if (red.length > 0) body.push(`重傷：${red.join("，")}`);
  if (yellow.length > 0) body.push(`受傷：${yellow.join("，")}`);
  if (impact.length > 0) body.push(`總影響：${impact.join("。")}`);
  const pressure = stress.map((row) => (row.stacks > 1 ? `${row.title} ×${row.stacks}` : row.title));
  return (
    <div className="mt-2 space-y-1 text-sm leading-snug">
      <StatusFold title="身體狀態" lines={body} sep="。">
        {red.length > 0 ? <p className="text-[11px] text-muted">{crippleNote || "重傷部位不能使用，相關檢定 −2"}</p> : null}
        {yellow.length > 0 ? <p className="text-[11px] text-muted">{hurtNote || "受傷部位檢定 −1"}</p> : null}
      </StatusFold>
      <StatusFold title="壓力狀態" lines={pressure} sep="、" />
      <StatusFold title="其他狀態" lines={other} sep="、" />
    </div>
  );
}

function StatusFold({
  title,
  lines,
  sep,
  children,
}: {
  title: string;
  lines: string[];
  sep: string;
  children?: ReactNode;
}) {
  const filled = lines.length > 0;
  const [shown, setShown] = useState(filled);
  const had = useRef(filled);
  useEffect(() => {
    if (filled && !had.current) setShown(true);
    if (!filled && had.current) setShown(false);
    had.current = filled;
  }, [filled]);
  return (
    <details
      open={shown}
      onToggle={(event) => setShown(event.currentTarget.open)}
      className="slip px-2 py-1.5"
    >
      <summary data-gm-skip="" className="kicker cursor-pointer">
        {title}
      </summary>
      <div className="mt-1">
        {children}
        <p>{filled ? lines.join(sep) : "無"}</p>
      </div>
    </details>
  );
}
