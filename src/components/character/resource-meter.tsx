import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { GmLine } from "@/components/gm-line";
import type { Resource } from "@/lib/sheet/types";

const TONE: Record<string, string> = {
  hp: "meter-fill-hp",
  energy: "meter-fill-energy",
  stress: "meter-fill-stress",
  leadership: "meter-fill-leadership",
  knowledge: "meter-fill-knowledge",
};

export function ResourceMeter({
  resource,
  tone,
  onChange,
  editing = false,
  onMaxChange,
  breakOnMax = false,
  boost = 0,
  temp = 0,
  fullText = "",
  locked = false,
  dense = false,
  note = "",
}: {
  resource: Resource;
  tone: keyof typeof TONE;
  onChange: (value: number) => void;
  editing?: boolean;
  onMaxChange?: (value: number) => void;
  breakOnMax?: boolean;
  boost?: number;
  temp?: number;
  fullText?: string;
  locked?: boolean;
  dense?: boolean;
  note?: string;
}) {
  const max = Math.max(resource?.max ?? 0, 1);
  const current = resource?.current ?? 0;
  const ratio = Math.min(1, Math.max(0, current / max));
  const spent = Boolean(fullText) && (resource?.max ?? 0) > 0 && current >= (resource?.max ?? 0);
  const plusDisabled = breakOnMax
    ? (resource?.max ?? 0) <= 0
    : current >= (resource?.max ?? 0);

  return (
    <div
      className={cn(
        "slip relative",
        boost > 0 && "ring-1 ring-energy/40",
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-1">
        <span className="flex min-w-0 items-center gap-1">
          <span className={cn("font-medium tracking-wide text-muted", dense ? "text-[10px] leading-tight" : "text-xs")}>
            <GmLine id={`res.${resource.label || tone}`} fallback={resource.label || tone} className={cn("font-medium tracking-wide text-muted", dense ? "text-xs" : "text-sm")} />
          </span>
          {boost > 0 ? (
            <span className="rounded-[var(--radius-xs)] bg-energy/15 px-1.5 py-0.5 text-xs font-medium tabular-nums text-energy">
              +{boost}
            </span>
          ) : null}
          {temp > 0 ? (
            <span className="rounded-[var(--radius-xs)] bg-stress/15 px-1.5 py-0.5 text-xs font-medium tabular-nums text-stress">
              臨時 +{temp}
            </span>
          ) : null}
        </span>
        <span className={cn("shrink-0 font-serif tabular-nums leading-none text-fg", dense ? "text-base" : "text-xl")}>
          {spent ? (
            fullText
          ) : (
            <>
              {current}
              <span className="text-sm text-subtle">/{resource?.max ?? 0}</span>
            </>
          )}
        </span>
      </div>
      <div className="meter-track mb-3">
        <div
          className={cn("meter-fill", TONE[tone])}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      {editing && onMaxChange && !locked ? (
        <label className="mb-2 flex items-center justify-between gap-2 text-xs text-muted">
          <GmLine id="res.cap" fallback="上限" />
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            aria-label={`${resource.label}上限`}
            value={resource.max}
            onChange={(e) => {
              const n = Number.parseInt(e.target.value, 10);
              if (!Number.isFinite(n)) return;
              onMaxChange(Math.max(0, Math.min(99, n)));
            }}
            className="h-11 w-20 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center text-base tabular-nums text-fg outline-none ring-accent focus:ring-1"
          />
        </label>
      ) : null}
      {locked ? (
        <p className="text-xs text-subtle">登入自己的角色才能改</p>
      ) : (
      <div className="flex gap-2">
        <button
          type="button"
          aria-label={`減少${resource.label}`}
          disabled={current <= 0}
          onClick={() => onChange(current - 1)}
          className="flex h-11 flex-1 items-center justify-center rounded-[var(--radius-sm)] bg-surface text-fg transition-transform duration-150 active:not-disabled:scale-[0.96] disabled:text-subtle"
        >
          <Minus className="size-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label={
            breakOnMax && current >= max && max > 0
              ? `壓力爆表`
              : `增加${resource.label}`
          }
          disabled={plusDisabled}
          onClick={() => onChange(current + 1)}
          className="flex h-11 flex-1 items-center justify-center rounded-[var(--radius-sm)] bg-surface text-fg transition-transform duration-150 active:not-disabled:scale-[0.96] disabled:text-subtle"
        >
          {breakOnMax && current >= max && max > 0 ? (
            <span className="text-sm tracking-wide">爆</span>
          ) : (
            <Plus className="size-4" strokeWidth={2} />
          )}
        </button>
      </div>
      )}
      {note ? <p className="mt-1.5 text-[11px] leading-snug text-muted">{note}</p> : null}
    </div>
  );
}
