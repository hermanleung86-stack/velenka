import { useEffect, useState } from "react";

export function JobBar({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-xs text-subtle">
        <span className="min-w-0 truncate">{label}</span>
        <span className="shrink-0 tabular-nums">{pct}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-border">
        <div
          className="h-full rounded-full bg-fg transition-[width] duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** Creeps toward 92% while a job has no real percent, then the caller can finish. */
export function useJobProgress(active: boolean) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!active) {
      setValue(0);
      return;
    }
    setValue(0.06);
    const id = window.setInterval(() => {
      setValue((current) => Math.min(0.92, current + (0.92 - current) * 0.07));
    }, 450);
    return () => window.clearInterval(id);
  }, [active]);
  return active ? value : 0;
}
