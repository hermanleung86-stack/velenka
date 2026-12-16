import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ImagePlus, Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FoldSection } from "@/components/fold-section";
import { cn } from "@/lib/utils";
import {
  deleteIntelFn,
  listIntelBriefsFn,
  listIntelEnemiesFn,
  saveIntelBriefFn,
  saveIntelEnemyFn,
  shareIntelFn,
} from "@/lib/sheet/intel";
import type { IntelBrief, IntelEnemy } from "@/lib/sheet/intel-db";

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 900;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("無法讀圖"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("無法讀圖"));
    };
    img.src = url;
  });
}

function ImagePick({
  src,
  onPick,
}: {
  src: string | null;
  onPick: (dataUrl: string) => void;
}) {
  return (
    <label className="relative flex h-28 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-dashed border-border bg-elevated">
      {src ? (
        <img src={src} alt="" className="size-full object-cover object-top" />
      ) : (
        <ImagePlus className="size-5 text-subtle" />
      )}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void compressImage(file)
            .then(onPick)
            .catch(() => toast.error("讀取圖片失敗"));
        }}
      />
    </label>
  );
}

function ShareToggle({
  on,
  onClick,
}: {
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-[var(--radius-xs)] border px-2 py-1 text-[11px]",
        on ? "border-fg bg-accent text-accent-fg" : "border-border text-muted",
      )}
    >
      {on ? "已分享" : "分享給隊伍"}
    </button>
  );
}

export function IntelBoard() {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState<"enemy" | "brief" | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const enemies = useQuery({
    queryKey: ["intel-enemies"],
    queryFn: () => listIntelEnemiesFn(),
  });
  const briefs = useQuery({
    queryKey: ["intel-briefs"],
    queryFn: () => listIntelBriefsFn(),
  });

  function toggleOpen(id: string) {
    setOpen((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const shareEnemy = useMutation({
    mutationFn: (data: { id: string; shared: boolean }) =>
      shareIntelFn({ data: { kind: "enemy", ...data } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["intel-enemies"], next);
      void queryClient.invalidateQueries({ queryKey: ["intel-shared-enemies"] });
    },
  });
  const shareBrief = useMutation({
    mutationFn: (data: { id: string; shared: boolean }) =>
      shareIntelFn({ data: { kind: "brief", ...data } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["intel-briefs"], next);
      void queryClient.invalidateQueries({ queryKey: ["intel-shared-briefs"] });
    },
  });
  const remove = useMutation({
    mutationFn: (data: { kind: "enemy" | "brief"; id: string }) =>
      deleteIntelFn({ data }),
    onSuccess: (next, vars) => {
      queryClient.setQueryData(
        vars.kind === "enemy" ? ["intel-enemies"] : ["intel-briefs"],
        next,
      );
      void queryClient.invalidateQueries({
        queryKey: vars.kind === "enemy" ? ["intel-shared-enemies"] : ["intel-shared-briefs"],
      });
      toast.success("已刪除");
    },
  });

  const enemyRows = enemies.data ?? [];
  const briefRows = briefs.data ?? [];

  return (
    <FoldSection title="戰場資料" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        新增敵人與任務資料，收合方便一覽。按「分享給隊伍」後，玩家角色卡的「資料」分頁才會看到。
      </p>

      <div className="mt-5 flex items-center justify-between gap-2">
        <p className="kicker">敵人</p>
        <Button
          type="button"
          variant="outline"
          className="h-9 px-3"
          onClick={() => setAdding(adding === "enemy" ? null : "enemy")}
        >
          {adding === "enemy" ? <Minus className="size-4" /> : <Plus className="size-4" />}
          新增敵人
        </Button>
      </div>
      {adding === "enemy" ? (
        <EnemyEditor
          onCancel={() => setAdding(null)}
          onSaved={(next) => {
            queryClient.setQueryData(["intel-enemies"], next);
            setAdding(null);
            toast.success("已新增敵人");
          }}
        />
      ) : null}
      <ul className="mt-3 space-y-2">
        {enemyRows.map((row) => {
          const expanded = Boolean(open[row.id]);
          return (
            <li key={row.id} className="slip">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleOpen(row.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="flex h-12 w-9 shrink-0 overflow-hidden rounded-[var(--radius-xs)] bg-elevated">
                    {row.imageUrl ? (
                      <img src={row.imageUrl} alt="" className="size-full object-cover object-top" />
                    ) : (
                      <span className="m-auto font-serif text-sm text-subtle">
                        {row.name.slice(0, 1) || "?"}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif leading-tight">{row.name || row.id}</span>
                    <span className="mt-0.5 block text-[11px] text-muted">
                      命中 {row.hit || "—"} · 回避 {row.dodge || "—"} · 血 {row.hp || "—"}
                    </span>
                  </span>
                  {expanded ? (
                    <Minus className="size-4 shrink-0 text-subtle" />
                  ) : (
                    <ChevronDown className="size-4 shrink-0 text-subtle" />
                  )}
                </button>
                <ShareToggle
                  on={row.shared}
                  onClick={() => shareEnemy.mutate({ id: row.id, shared: !row.shared })}
                />
              </div>
              {expanded ? (
                <EnemyEditor
                  existing={row}
                  onCancel={() => toggleOpen(row.id)}
                  onSaved={(next) => {
                    queryClient.setQueryData(["intel-enemies"], next);
                    toast.success("已更新");
                  }}
                  onDelete={() => remove.mutate({ kind: "enemy", id: row.id })}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {enemyRows.length === 0 && adding !== "enemy" ? (
        <p className="mt-2 text-sm text-muted">還沒有自訂敵人。</p>
      ) : null}

      <div className="mt-8 flex items-center justify-between gap-2">
        <p className="kicker">任務資料</p>
        <Button
          type="button"
          variant="outline"
          className="h-9 px-3"
          onClick={() => setAdding(adding === "brief" ? null : "brief")}
        >
          {adding === "brief" ? <Minus className="size-4" /> : <Plus className="size-4" />}
          新增資料
        </Button>
      </div>
      {adding === "brief" ? (
        <BriefEditor
          onCancel={() => setAdding(null)}
          onSaved={(next) => {
            queryClient.setQueryData(["intel-briefs"], next);
            setAdding(null);
            toast.success("已新增資料");
          }}
        />
      ) : null}
      <ul className="mt-3 space-y-2">
        {briefRows.map((row) => {
          const expanded = Boolean(open[row.id]);
          return (
            <li key={row.id} className="slip">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleOpen(row.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="flex h-12 w-9 shrink-0 overflow-hidden rounded-[var(--radius-xs)] bg-elevated">
                    {row.imageUrl ? (
                      <img src={row.imageUrl} alt="" className="size-full object-cover object-top" />
                    ) : (
                      <span className="m-auto font-serif text-sm text-subtle">資</span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm leading-snug">
                    {row.detail || row.id}
                  </span>
                  {expanded ? (
                    <Minus className="size-4 shrink-0 text-subtle" />
                  ) : (
                    <ChevronDown className="size-4 shrink-0 text-subtle" />
                  )}
                </button>
                <ShareToggle
                  on={row.shared}
                  onClick={() => shareBrief.mutate({ id: row.id, shared: !row.shared })}
                />
              </div>
              {expanded ? (
                <BriefEditor
                  existing={row}
                  onCancel={() => toggleOpen(row.id)}
                  onSaved={(next) => {
                    queryClient.setQueryData(["intel-briefs"], next);
                    toast.success("已更新");
                  }}
                  onDelete={() => remove.mutate({ kind: "brief", id: row.id })}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {briefRows.length === 0 && adding !== "brief" ? (
        <p className="mt-2 text-sm text-muted">還沒有任務資料。</p>
      ) : null}
    </FoldSection>
  );
}

function EnemyEditor({
  existing,
  onCancel,
  onSaved,
  onDelete,
}: {
  existing?: IntelEnemy;
  onCancel: () => void;
  onSaved: (next: IntelEnemy[]) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [hit, setHit] = useState(existing?.hit ?? "");
  const [dodge, setDodge] = useState(existing?.dodge ?? "");
  const [hp, setHp] = useState(existing?.hp ?? "");
  const [traits, setTraits] = useState(existing?.traits ?? "");
  const [image, setImage] = useState<string | null>(existing?.imageUrl ?? null);
  const [fresh, setFresh] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: () =>
      saveIntelEnemyFn({
        data: {
          id: existing?.id,
          name,
          hit,
          dodge,
          hp,
          traits,
          image: fresh,
          shared: existing?.shared,
        },
      }),
    onSuccess: onSaved,
    onError: () => toast.error("儲存失敗"),
  });

  return (
    <form
      className="mt-3 space-y-2 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        save.mutate();
      }}
    >
      <div className="flex gap-3">
        <ImagePick
          src={image}
          onPick={(url) => {
            setImage(url);
            setFresh(url);
          }}
        />
        <div className="min-w-0 flex-1 space-y-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="名字"
            className="h-11 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-3 text-sm outline-none"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              value={hit}
              onChange={(e) => setHit(e.target.value)}
              placeholder="命中"
              className="h-11 rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-sm outline-none"
            />
            <input
              value={dodge}
              onChange={(e) => setDodge(e.target.value)}
              placeholder="回避"
              className="h-11 rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-sm outline-none"
            />
            <input
              value={hp}
              onChange={(e) => setHp(e.target.value)}
              placeholder="血量"
              className="h-11 rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-sm outline-none"
            />
          </div>
        </div>
      </div>
      <textarea
        value={traits}
        onChange={(e) => setTraits(e.target.value)}
        placeholder="特性"
        rows={3}
        className="w-full rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-sm outline-none"
      />
      <div className="flex gap-2">
        {onDelete ? (
          <Button type="button" variant="outline" onClick={onDelete}>
            <Trash2 className="size-4" />
            刪除
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={onCancel}>
            取消
          </Button>
        )}
        <Button type="submit" className="flex-1" disabled={!name.trim() || save.isPending}>
          {save.isPending ? "儲存中…" : existing ? "更新" : "新增"}
        </Button>
      </div>
    </form>
  );
}

function BriefEditor({
  existing,
  onCancel,
  onSaved,
  onDelete,
}: {
  existing?: IntelBrief;
  onCancel: () => void;
  onSaved: (next: IntelBrief[]) => void;
  onDelete?: () => void;
}) {
  const [detail, setDetail] = useState(existing?.detail ?? "");
  const [image, setImage] = useState<string | null>(existing?.imageUrl ?? null);
  const [fresh, setFresh] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: () =>
      saveIntelBriefFn({
        data: {
          id: existing?.id,
          detail,
          image: fresh,
          shared: existing?.shared,
        },
      }),
    onSuccess: onSaved,
    onError: () => toast.error("儲存失敗"),
  });

  return (
    <form
      className="mt-3 space-y-2 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!detail.trim() && !fresh && !image) return;
        save.mutate();
      }}
    >
      <div className="flex gap-3">
        <ImagePick
          src={image}
          onPick={(url) => {
            setImage(url);
            setFresh(url);
          }}
        />
        <textarea
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          placeholder="描述"
          rows={5}
          className="min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-sm outline-none"
        />
      </div>
      <div className="flex gap-2">
        {onDelete ? (
          <Button type="button" variant="outline" onClick={onDelete}>
            <Trash2 className="size-4" />
            刪除
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={onCancel}>
            取消
          </Button>
        )}
        <Button type="submit" className="flex-1" disabled={save.isPending}>
          {save.isPending ? "儲存中…" : existing ? "更新" : "新增"}
        </Button>
      </div>
    </form>
  );
}
