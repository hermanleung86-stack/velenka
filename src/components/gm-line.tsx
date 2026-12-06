import { useEffect, useState } from "react";
import { useLoaderData } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ADMIN_PIN, isAdminUnlocked } from "@/lib/admin-gate";
import { getRulesFn, setSurfaceFn, type GameRules } from "@/lib/sheet/rules";
import { cn } from "@/lib/utils";

const CACHE = "velenka-surface-v1";

export function readSurfaceCache(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE) || "{}") as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string" && value.trim()) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeSurfaceCache(map: Record<string, string>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CACHE, JSON.stringify(map));
}

export function useGameRules() {
  const loaded = useLoaderData({ from: "__root__" }) as GameRules;
  return useQuery({
    queryKey: ["game-rules"],
    queryFn: () => getRulesFn(),
    initialData: loaded,
    staleTime: 60_000,
  });
}

export function useGmEdit() {
  const rules = useGameRules();
  const [clerk, setClerk] = useState(false);
  useEffect(() => {
    const sync = () => setClerk(isAdminUnlocked());
    sync();
    window.addEventListener("velenka-admin", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("velenka-admin", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  return { on: Boolean(rules.data?.gmEdit && clerk), clerk, rules: rules.data };
}

export function GmLine({
  id,
  fallback,
  className,
  as = "span",
}: {
  id: string;
  fallback: string;
  className?: string;
  as?: "span" | "p" | "h1" | "h2";
}) {
  const { on, rules } = useGmEdit();
  const queryClient = useQueryClient();
  const [cache, setCache] = useState<Record<string, string>>({});
  useEffect(() => {
    setCache(readSurfaceCache());
  }, [rules?.surface]);
  const saved = rules?.surface?.[id] || cache[id] || "";
  const text = saved || fallback;
  const [armed, setArmed] = useState(false);
  const [draft, setDraft] = useState(text);
  useEffect(() => {
    setDraft(text);
  }, [text]);
  useEffect(() => {
    const open = (event: Event) => {
      if ((event as CustomEvent<string>).detail === id) setArmed(true);
    };
    window.addEventListener("velenka-edit-line", open);
    return () => window.removeEventListener("velenka-edit-line", open);
  }, [id]);
  const save = useMutation({
    mutationFn: (value: string) => setSurfaceFn({ data: { key: id, value, clerkPin: ADMIN_PIN } }),
    onMutate: (value) => {
      const cache = { ...readSurfaceCache() };
      const nextValue = value.trim();
      if (nextValue) cache[id] = nextValue;
      else delete cache[id];
      writeSurfaceCache(cache);
      const prev = queryClient.getQueryData<GameRules>(["game-rules"]);
      if (prev) {
        const surface = { ...prev.surface };
        if (nextValue) surface[id] = nextValue;
        else delete surface[id];
        queryClient.setQueryData(["game-rules"], { ...prev, surface });
      }
    },
    onSuccess: (next) => {
      writeSurfaceCache(next.surface);
      queryClient.setQueryData(["game-rules"], next);
      setArmed(false);
    },
    onError: () => toast.error("沒有保存"),
  });
  if (armed) {
    return (
      <input
        data-gm-ui=""
        aria-label={fallback}
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value.slice(0, 200))}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onBlur={() => {
          if (draft.trim() !== text) save.mutate(draft);
          else setArmed(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        }}
        className={cn(className, "min-w-0 rounded-[var(--radius-sm)] border border-dashed border-accent bg-transparent px-1 outline-none")}
      />
    );
  }
  const Tag = as;
  return (
    <Tag
      data-gm-id={id}
      className={className}
      onClick={(event) => {
        if (!on) return;
        if ((event.target as HTMLElement).closest("a, button")) return;
        event.stopPropagation();
        setArmed(true);
      }}
    >
      {text}
    </Tag>
  );
}
