import { useRankTheme } from "@/lib/rank-theme";
import { cn } from "@/lib/utils";

export function RankPicker() {
  const { mode, setMode, rank } = useRankTheme();
  const on = mode === "rank";
  return (
    <button
      type="button"
      aria-pressed={on}
      title={on ? "階層主題：依角色出身換裝。再按一次關閉。" : "使用階層主題"}
      onClick={() => setMode(on ? "off" : "rank")}
      className={cn(
        "mr-1 flex h-9 shrink-0 items-center rounded-[var(--radius-xs)] border px-2 font-serif text-[11px] tracking-wide transition-transform duration-150 active:scale-[0.96]",
        on ? "border-fg bg-elevated text-fg" : "border-transparent text-subtle hover:text-fg",
      )}
    >
      {on ? rank || "階層" : "無"}
    </button>
  );
}
