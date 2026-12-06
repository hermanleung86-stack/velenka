import { cn } from "@/lib/utils";

type Shared = {
  editing: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  displayClassName?: string;
  "aria-label"?: string;
};

export function EditableText({
  editing,
  value,
  onChange,
  placeholder = "—",
  className,
  displayClassName,
  "aria-label": ariaLabel,
}: Shared) {
  if (!editing) {
    return <span className={cn(displayClassName, className)}>{value || placeholder}</span>;
  }
  return (
    <input
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-base outline-none ring-accent focus:ring-1",
        className,
      )}
    />
  );
}

export function EditableArea({
  editing,
  value,
  onChange,
  placeholder = "—",
  className,
  displayClassName,
  rows = 4,
  "aria-label": ariaLabel,
}: Shared & { rows?: number }) {
  if (!editing) {
    return (
      <p className={cn("text-sm leading-relaxed text-muted", displayClassName, className)}>
        {value || placeholder}
      </p>
    );
  }
  return (
    <textarea
      aria-label={ariaLabel}
      value={value}
      rows={rows}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "w-full resize-y rounded-[var(--radius-md)] border border-border bg-bg px-3 py-2.5 text-base leading-relaxed outline-none ring-accent focus:ring-1",
        className,
      )}
    />
  );
}

export function EditableNumber({
  editing,
  value,
  onChange,
  min = 0,
  max = 99,
  className,
  displayClassName,
  "aria-label": ariaLabel,
}: {
  editing: boolean;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  className?: string;
  displayClassName?: string;
  "aria-label"?: string;
}) {
  if (!editing) {
    return (
      <span className={cn("tabular-nums", displayClassName, className)}>{value}</span>
    );
  }
  return (
    <input
      aria-label={ariaLabel}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => {
        const n = Number.parseInt(e.target.value, 10);
        if (!Number.isFinite(n)) {
          onChange(min);
          return;
        }
        onChange(Math.max(min, Math.min(max, n)));
      }}
      className={cn(
        "h-11 w-20 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center text-base tabular-nums outline-none ring-accent focus:ring-1",
        className,
      )}
    />
  );
}

export function ChipEditor({
  items,
  editing,
  onChange,
  placeholder = "新增",
}: {
  items: string[];
  editing: boolean;
  onChange: (items: string[]) => void;
  placeholder?: string;
}) {
  if (!editing) return null;
  return (
    <div className="mt-2 space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <input
            value={item}
            onChange={(e) => {
              const next = items.slice();
              next[i] = e.target.value;
              onChange(next);
            }}
            className="h-11 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-base outline-none ring-accent focus:ring-1"
          />
          <button
            type="button"
            aria-label="刪除"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="h-11 shrink-0 rounded-[var(--radius-sm)] px-3 text-sm text-muted hover:bg-elevated hover:text-fg"
          >
            刪
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, ""])}
        className="h-11 w-full rounded-[var(--radius-sm)] border border-dashed border-border text-sm text-muted hover:bg-elevated hover:text-fg"
      >
        {placeholder}
      </button>
    </div>
  );
}
