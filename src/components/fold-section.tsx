import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const STORE = "velenka-buried-sections";

type GraveApi = {
  buried: Set<string>;
  bury: (id: string) => void;
  restore: (id: string) => void;
  target: HTMLElement | null;
  setTarget: (node: HTMLElement | null) => void;
  shown: number;
  mount: (id: string) => void;
  unmount: (id: string) => void;
};

const GraveContext = createContext<GraveApi | null>(null);

export function SectionGraveProvider({ children }: { children: ReactNode }) {
  const [buried, setBuried] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(STORE) || "[]") as unknown;
      if (Array.isArray(raw)) setBuried(new Set(raw.filter((row) => typeof row === "string")));
    } catch {
      /* keep empty */
    }
  }, []);
  const bury = useCallback((id: string) => {
    setBuried((current) => {
      const next = new Set(current);
      next.add(id);
      window.localStorage.setItem(STORE, JSON.stringify([...next]));
      return next;
    });
  }, []);
  const restore = useCallback((id: string) => {
    setBuried((current) => {
      const next = new Set(current);
      next.delete(id);
      window.localStorage.setItem(STORE, JSON.stringify([...next]));
      return next;
    });
  }, []);
  const mount = useCallback(() => setShown((count) => count + 1), []);
  const unmount = useCallback(() => setShown((count) => Math.max(0, count - 1)), []);
  const api = useMemo<GraveApi>(
    () => ({ buried, bury, restore, target, setTarget, shown, mount, unmount }),
    [buried, bury, restore, target, shown, mount, unmount],
  );
  return <GraveContext.Provider value={api}>{children}</GraveContext.Provider>;
}

export function GraveBin() {
  const grave = useContext(GraveContext);
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const setTarget = grave?.setTarget;
  useEffect(() => {
    if (!node || !setTarget) return;
    setTarget(node);
    return () => setTarget(null);
  }, [setTarget, node]);
  return (
    <section className="mt-10 border-t border-dashed border-border pt-4">
      <h2 className="font-serif text-2xl">墓園</h2>
      <p className="mt-1 text-sm text-muted">這個分頁刪掉的部分會堆在這裡。移回去就回到原來的位置。</p>
      <div ref={setNode} className="mt-3 space-y-4" />
      {grave && grave.shown === 0 ? <p className="mt-3 text-sm text-muted">墓園是空的。</p> : null}
    </section>
  );
}

export function FoldSection({
  title,
  children,
  className,
  defaultOpen = true,
  compact = false,
  id,
  lock = false,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  defaultOpen?: boolean;
  compact?: boolean;
  id?: string;
  lock?: boolean;
}) {
  const grave = useContext(GraveContext);
  const key = id || title;
  const buried = Boolean(grave && !lock && grave.buried.has(key));
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    if (!buried || !grave) return;
    grave.mount(key);
    return () => grave.unmount(key);
    // grave identity changes when the count changes; only re-bind when this section is buried
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buried, key]);
  function remove(event: { stopPropagation: () => void }) {
    event.stopPropagation();
    if (!window.confirm(`把「${title}」移去墓園？`)) return;
    grave?.bury(key);
  }
  const body = (
    <section className={cn(className, buried && "rounded-[var(--radius-sm)] border border-dashed border-border p-3")}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 py-1 text-left"
        >
          <span className={cn("min-w-0 font-serif leading-tight", compact ? "text-lg" : "text-2xl")}>{title}</span>
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
            {open ? "收起" : "展開"}
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </span>
        </button>
        {grave && !lock && !buried ? (
          <button type="button" data-gm-skip="" onClick={remove} className="h-8 shrink-0 rounded-[var(--radius-xs)] px-2 text-xs text-muted">
            刪除
          </button>
        ) : null}
        {buried ? (
          <button type="button" data-gm-skip="" onClick={() => grave?.restore(key)} className="h-8 shrink-0 rounded-[var(--radius-xs)] bg-fg px-2 text-xs text-bg">
            移回
          </button>
        ) : null}
      </div>
      <div className={open ? "mt-3 space-y-4" : "hidden"}>{children}</div>
    </section>
  );
  if (buried) {
    if (!grave?.target) return null;
    return createPortal(body, grave.target);
  }
  return body;
}
