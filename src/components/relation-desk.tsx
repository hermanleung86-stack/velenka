import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { Button } from "@/components/ui/button";
import {
  addRelationOptionFn,
  listNpcLevelsFn,
  listRelationOptionsFn,
  removeRelationOptionFn,
  setNpcLevelLabelFn,
  updateRelationOptionFn,
} from "@/lib/sheet/npcs";

function LevelLegend() {
  const queryClient = useQueryClient();
  const levels = useQuery({
    queryKey: ["npc-levels"],
    queryFn: () => listNpcLevelsFn(),
  });
  const [draft, setDraft] = useState<Record<number, string>>({});
  const save = useMutation({
    mutationFn: async (rows: { level: number; label: string }[]) => {
      let next = rows;
      for (const row of rows) {
        const label = draft[row.level];
        if (label != null && label !== row.label) {
          next = await setNpcLevelLabelFn({ data: { level: row.level, label } });
        }
      }
      return next;
    },
    onSuccess: (next) => {
      queryClient.setQueryData(["npc-levels"], next);
      setDraft({});
      toast.success("已更新等級意思");
    },
    onError: () => toast.error("等級意思沒有寫上"),
  });
  const rows = levels.data ?? [];
  return (
    <div className="panel mt-4 p-3">
      <p className="kicker">關係等級</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">-8 到 8。改意思後，角色卡的關係頁會看到同一張表。</p>
      <div className="mt-3 overflow-hidden rounded-[var(--radius-xs)] border border-border">
        <div className="grid grid-cols-[3.5rem_1fr] border-b border-border bg-elevated text-xs text-muted">
          <span className="px-2 py-1.5">等級</span>
          <span className="px-2 py-1.5">意思</span>
        </div>
        {rows.map((row) => (
          <label key={row.level} className="grid grid-cols-[3.5rem_1fr] items-center border-b border-border last:border-b-0">
            <span className="px-2 text-sm tabular-nums">{row.level}</span>
            <input
              value={draft[row.level] ?? row.label}
              onChange={(event) => setDraft((prev) => ({ ...prev, [row.level]: event.target.value }))}
              className="h-9 border-0 bg-transparent px-2 text-sm outline-none"
            />
          </label>
        ))}
      </div>
      <Button type="button" className="mt-3" disabled={save.isPending || rows.length === 0} onClick={() => save.mutate(rows)}>
        {save.isPending ? "儲存中…" : "儲存等級意思"}
      </Button>
    </div>
  );
}

function RelationOptions() {
  const queryClient = useQueryClient();
  const options = useQuery({
    queryKey: ["npc-options"],
    queryFn: () => listRelationOptionsFn(),
  });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState("");
  function apply(next: { id: string; label: string }[]) {
    queryClient.setQueryData(["npc-options"], next);
  }
  const add = useMutation({
    mutationFn: () => addRelationOptionFn({ data: { label: adding } }),
    onSuccess: (next) => {
      apply(next);
      setAdding("");
    },
    onError: () => toast.error("沒有加上選項"),
  });
  const rename = useMutation({
    mutationFn: (input: { id: string; label: string }) => updateRelationOptionFn({ data: input }),
    onSuccess: (next) => {
      apply(next);
      toast.success("已更新選項");
    },
    onError: () => toast.error("選項沒有寫上"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeRelationOptionFn({ data: { id } }),
    onSuccess: apply,
    onError: () => toast.error("沒有移除"),
  });
  const rows = options.data ?? [];
  return (
    <div className="panel mt-4 p-3">
      <p className="kicker">關係選項</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">這些會出現在角色卡的 NPC 欄。每一邊可以選「對他/她」或「是他/她的」。</p>
      <div className="mt-3 space-y-2">
        {rows.map((row) => (
          <div key={row.id} className="flex gap-2">
            <input
              value={draft[row.id] ?? row.label}
              onChange={(event) => setDraft((prev) => ({ ...prev, [row.id]: event.target.value }))}
              className="h-10 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm"
            />
            <Button
              type="button"
              variant="outline"
              disabled={rename.isPending}
              onClick={() => rename.mutate({ id: row.id, label: draft[row.id] ?? row.label })}
            >
              儲存
            </Button>
            <button type="button" className="px-2 text-muted" onClick={() => remove.mutate(row.id)} aria-label="移除選項">
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        {rows.length === 0 ? <p className="text-sm text-muted">還沒有選項。</p> : null}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (adding.trim()) add.mutate();
        }}
      >
        <input
          value={adding}
          onChange={(event) => setAdding(event.target.value)}
          placeholder="新的關係選項"
          className="h-10 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm"
        />
        <Button type="submit" disabled={add.isPending || !adding.trim()}>
          加入
        </Button>
      </form>
    </div>
  );
}

export function RelationDesk() {
  return (
    <FoldSection title="關係設定" className="mt-8">
      <p className="kicker">關係</p>
      <p className="text-sm text-muted">改選項和等級意思。角色卡的關係頁會跟著變。</p>
      <RelationOptions />
      <LevelLegend />
    </FoldSection>
  );
}
