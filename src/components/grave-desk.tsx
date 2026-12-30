import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { buryCharacterFn, listGraveFn, restoreCharacterFn } from "@/lib/sheet/grave";
import type { HubCard } from "@/lib/sheet/hub";

export function GraveDesk({ cards }: { cards: HubCard[] }) {
  const queryClient = useQueryClient();
  const grave = useQuery({ queryKey: ["grave"], queryFn: () => listGraveFn() });
  const buried = new Set((grave.data ?? []).map((row) => row.id.trim().toLowerCase()));
  const living = cards.filter((card) => !buried.has(card.tabId.trim().toLowerCase()));
  const dead = cards.filter((card) => buried.has(card.tabId.trim().toLowerCase()));

  const bury = useMutation({
    mutationFn: (id: string) => buryCharacterFn({ data: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["grave"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      toast.success("已送去墓園");
    },
    onError: () => toast.error("沒有移走"),
  });
  const restore = useMutation({
    mutationFn: (id: string) => restoreCharacterFn({ data: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["grave"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      toast.success("已移回名冊");
    },
    onError: () => toast.error("沒有移回"),
  });

  return (
    <div className="mt-2 space-y-2">
      <div>
        <h2 className="font-serif text-2xl">墓園</h2>
      </div>
      <section>
        <h3 className="font-serif text-lg">墓園名單</h3>
        {grave.isPending ? <p className="mt-2 text-sm text-muted">正在讀取…</p> : null}
        {dead.length === 0 ? <p className="mt-2 rounded-[var(--radius-sm)] border border-dashed border-border p-4 text-sm text-muted">墓園是空的。</p> : null}
        <ul className="mt-2 grid gap-2 lg:grid-cols-2 xl:grid-cols-3">
          {dead.map((card) => (
            <li key={card.tabId} className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-border px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-serif">{card.name || "未命名"}</span>
                <span className="block text-xs text-muted">{card.tabId}</span>
              </span>
              <button
                type="button"
                disabled={restore.isPending}
                onClick={() => restore.mutate(card.tabId)}
                className="h-9 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"
              >
                移回名冊
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="font-serif text-lg">送去墓園</h3>
        <ul className="mt-2 grid gap-2 lg:grid-cols-2 xl:grid-cols-3">
          {living.map((card) => (
            <li key={card.tabId} className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-border px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-serif">{card.name || "未命名"}</span>
                <span className="block text-xs text-muted">{card.tabId}</span>
              </span>
              <button
                type="button"
                disabled={bury.isPending}
                onClick={() => bury.mutate(card.tabId)}
                className="h-9 shrink-0 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg"
              >
                送去墓園
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
