import { useQuery } from "@tanstack/react-query";
import { THEMES, useTheme, type ThemeId } from "@/lib/theme";
import { isAdminUnlocked } from "@/lib/admin-gate";
import { getAccountFn } from "@/lib/sheet/account";
import { cn } from "@/lib/utils";

export function ThemePicker({
  compact = false,
  rail = false,
}: {
  compact?: boolean;
  rail?: boolean;
}) {
  const { theme, setTheme } = useTheme();
  const account = useQuery({ queryKey: ["account"], queryFn: () => getAccountFn() });
  const looks = account.data?.ledger.looks ?? [];
  const blocked = account.data?.ledger.blockedLooks ?? [];
  const themeOpen = (id: ThemeId) => id === "ink" || theme === id || isAdminUnlocked() || (looks.includes(`theme:${id}`) && !blocked.includes(`theme:${id}`));

  if (rail) {
    return (
      <div
        role="radiogroup"
        aria-label="紙色"
        className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto px-3"
      >
        {THEMES.map((item) => {
          const active = theme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={themeOpen(item.id) ? item.label : `${item.label}（未解鎖）`}
              title={themeOpen(item.id) ? `${item.label} · ${item.desc}` : `${item.label} · 未解鎖`}
              disabled={!themeOpen(item.id)}
              onClick={() => setTheme(item.id)}
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border font-serif text-xs transition-transform duration-150 active:scale-[0.96]",
                active ? "border-fg" : "border-transparent",
              )}
              style={{
                background: item.swatch[0],
                color: item.swatch[2],
              }}
            >
              瓦
            </button>
          );
        })}
      </div>
    );
  }

  if (compact) {
    return (
      <div className="flex flex-wrap gap-2">
        {THEMES.map((item) => {
          const active = theme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={themeOpen(item.id) ? item.label : `${item.label}（未解鎖）`}
              aria-pressed={active}
              title={themeOpen(item.id) ? `${item.label} · ${item.desc}` : `${item.label} · 未解鎖`}
              disabled={!themeOpen(item.id)}
              onClick={() => setTheme(item.id)}
              className={cn(
                "flex size-11 items-center justify-center rounded-[var(--radius-xs)] border text-sm font-serif transition-transform duration-150 active:scale-[0.96]",
                active ? "border-fg" : "border-transparent",
              )}
              style={{
                background: item.swatch[0],
                color: item.swatch[2],
              }}
            >
              瓦
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      {THEMES.map((item) => {
        const active = theme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            disabled={!themeOpen(item.id)}
            aria-label={themeOpen(item.id) ? item.label : `${item.label}（未解鎖）`}
            onClick={() => setTheme(item.id as ThemeId)}
            className={cn(
              "overflow-hidden rounded-[var(--radius-lg)] border text-left transition-colors",
              active ? "border-fg" : "border-border",
            )}
          >
            <span
              className="flex h-14 items-end px-3 pb-2 font-serif text-lg"
              style={{ background: item.swatch[0], color: item.swatch[2] }}
            >
              瓦倫卡
            </span>
            <span className="block bg-surface px-3 py-2">
              <p className="text-sm text-fg">{item.label}{themeOpen(item.id) ? "" : " 🔒 未解鎖"}</p>
              <p className="mt-0.5 text-xs leading-snug text-subtle">
                {item.desc}
              </p>
            </span>
          </button>
        );
      })}
    </div>
  );
}
