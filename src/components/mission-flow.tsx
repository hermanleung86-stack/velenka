import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  addFlowBeatFn,
  deleteFlowBeatFn,
  deleteFlowModuleFn,
  deleteFlowSceneFn,
  listFlowBeatsFn,
  pullFlowFromSheetFn,
  renameFlowSceneFn,
  restoreFlowModulesFn,
  setFlowSceneLocationFn,
  updateFlowBeatFn,
} from "@/lib/sheet/flow";
import { FlowClip } from "@/components/flow-clip";
import { FLOW_SPREADSHEET_URL } from "@/lib/sheet/types";
import type { FlowBeat } from "@/lib/sheet/flow-db";

type Cast = { tabId: string; name: string };

export function MissionFlow({ cast: _cast, moduleName }: { cast: Cast[]; moduleName?: string }) {
  const queryClient = useQueryClient();
  const [module, setModule] = useState(moduleName ?? "");
  const [sceneId, setSceneId] = useState("");
  const [newScene, setNewScene] = useState(false);
  const flow = useQuery({
    queryKey: ["flow-beats"],
    queryFn: () => listFlowBeatsFn(),
  });

  const rows = flow.data ?? [];
  const modules = useMemo(() => {
    const names = [...new Set(rows.map((row) => row.module).filter(Boolean))];
    return names.length ? names : ["山神"];
  }, [rows]);

  const scopedRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    // 只喺換模組嗰陣 reset 場景；編輯流程令 rows 更新唔好踢返第一場。
    if (moduleName !== scopedRef.current) {
      scopedRef.current = moduleName;
      if (moduleName) {
        setModule(moduleName);
        setSceneId("");
        setNewScene(false);
      }
    } else if (!moduleName && !module && modules[0]) setModule(modules[0]);
  }, [moduleName, module, modules]);

  function apply(next: FlowBeat[]) {
    queryClient.setQueryData(["flow-beats"], next);
  }

  const pull = useMutation({
    mutationFn: () => pullFlowFromSheetFn(),
    onSuccess: (next) => {
      apply(next);
      toast.success(`已從模組表灌入 ${next.length} 列`);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "";
      toast.error(
        msg.includes("PRIVATE")
          ? "模組表還未公開"
          : msg || "灌入模組流程失敗",
      );
    },
  });

  useEffect(() => {
    pull.mutate();
    // refresh sheet mapping once when opening 流程
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const add = useMutation({
    mutationFn: (data: {
      module: string;
      scene: string;
      location: string;
      source: string;
      content: string;
      note?: string;
    }) => addFlowBeatFn({ data }),
    onSuccess: (next) => {
      apply(next);
      setNewScene(false);
    },
    onError: () => toast.error("新增失敗"),
  });

  const locate = useMutation({
    mutationFn: (data: { module: string; scene: string; location: string }) =>
      setFlowSceneLocationFn({ data }),
    onSuccess: apply,
    onError: () => toast.error("地點沒寫上"),
  });

  const patch = useMutation({
    mutationFn: (data: {
      id: string;
      scene?: string;
      location?: string;
      source?: string;
      content?: string;
      note?: string;
    }) => updateFlowBeatFn({ data }),
    onSuccess: apply,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteFlowBeatFn({ data: { id } }),
    onSuccess: apply,
    onError: () => toast.error("刪除失敗"),
  });

  const removeScene = useMutation({
    mutationFn: (scene: string) =>
      deleteFlowSceneFn({ data: { module, scene } }),
    onSuccess: (next) => {
      apply(next);
      setSceneId("");
    },
    onError: () => toast.error("刪除失敗"),
  });

  const removeModule = useMutation({
    mutationFn: (name: string) => deleteFlowModuleFn({ data: { module: name } }),
    onSuccess: (next) => {
      apply(next);
      setModule("");
      setSceneId("");
    },
    onError: () => toast.error("刪除失敗"),
  });

  const renameScene = useMutation({
    mutationFn: (data: { from: string; to: string }) =>
      renameFlowSceneFn({
        data: { module, scene: data.from, name: data.to },
      }),
    onSuccess: (next, data) => {
      apply(next);
      setSceneId(data.to.trim());
    },
    onError: () => toast.error("改名失敗"),
  });

  const restore = useMutation({
    mutationFn: () => restoreFlowModulesFn(),
    onSuccess: (next) => {
      apply(next);
      toast.success("已恢復並重新灌入");
    },
    onError: () => toast.error("恢復失敗"),
  });

  const shown = rows.filter((row) => row.module === module);
  const scenes = useMemo(() => {
    const map = new Map<string, FlowBeat[]>();
    for (const beat of shown) {
      const list = map.get(beat.scene) ?? [];
      list.push(beat);
      map.set(beat.scene, list);
    }
    return [...map.entries()];
  }, [shown]);

  return (
    <FoldSection title="模組流程" className="mt-6">
      <p className="kicker">MODULE FLOW</p>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        流程 Sheet：
        <a
          href={FLOW_SPREADSHEET_URL}
          target="_blank"
          rel="noreferrer"
          className="text-accent underline-offset-2 hover:underline"
        >
          docs.google.com 模組表
        </a>
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={pull.isPending}
          onClick={() => pull.mutate()}
        >
          <Download className="size-4" />
          {pull.isPending ? "灌入中…" : "從 Sheet 灌入"}
        </Button>
        <a
          href={FLOW_SPREADSHEET_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-11 items-center px-3 text-sm text-accent"
        >
          開啟模組表
        </a>
        <button
          type="button"
          className="inline-flex h-11 items-center px-3 text-sm text-muted"
          onClick={() => restore.mutate()}
        >
          恢復已移除
        </button>
      </div>

      {moduleName ? null : (
      <div className="mt-4 flex gap-1 overflow-x-auto rounded-[var(--radius-sm)] bg-elevated p-0.5">
        {modules.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              setModule(name);
              setSceneId("");
              setNewScene(false);
            }}
            className={cn(
              "h-10 shrink-0 px-3 text-sm",
              module === name ? "rounded-[var(--radius-xs)] bg-surface text-fg" : "text-muted",
            )}
          >
            {name}
          </button>
        ))}
        {module ? (
          <button
            type="button"
            className="flex h-10 shrink-0 items-center gap-1 px-3 text-sm text-hp"
            onClick={() => {
              if (!window.confirm(`移除模組「${module}」流程？`)) return;
              removeModule.mutate(module);
            }}
          >
            <Trash2 className="size-3.5" />
            移除模組流程
          </button>
        ) : null}
      </div>
      )}

      {flow.isLoading && !flow.data ? (
        <p className="mt-4 text-sm text-muted">正在載入流程…</p>
      ) : scenes.length === 0 && !newScene ? (
        <p className="mt-4 text-sm text-muted">這個模組還沒有流程。</p>
      ) : (
        <FlowStage
          scenes={scenes}
          sceneId={sceneId}
          onScene={setSceneId}
          newScene={newScene}
          setNewScene={setNewScene}
          module={module}
          pending={add.isPending}
          onAdd={(data) => add.mutate(data)}
          onLocate={(scene, location) =>
            locate.mutate({ module, scene, location })
          }
          onPatch={(id, data) => patch.mutate({ id, ...data })}
          onDelete={(id) => {
            if (!window.confirm("刪除這列？")) return;
            remove.mutate(id);
          }}
          onDeleteScene={(scene) => {
            if (!window.confirm(`移除「${scene}」？`)) return;
            removeScene.mutate(scene);
          }}
          onRenameScene={(from, to) => renameScene.mutate({ from, to })}
        />
      )}
    </FoldSection>
  );
}

function scenePlace(beats: FlowBeat[]) {
  const counts = new Map<string, number>();
  for (const beat of beats) {
    const place = beat.location.trim();
    if (!place) continue;
    counts.set(place, (counts.get(place) ?? 0) + 1);
  }
  let best = "";
  let n = 0;
  for (const [place, count] of counts) {
    if (count > n) {
      best = place;
      n = count;
    }
  }
  return best;
}

function FlowStage({
  scenes,
  sceneId,
  onScene,
  newScene,
  setNewScene,
  module,
  pending,
  onAdd,
  onLocate,
  onPatch,
  onDelete,
  onDeleteScene,
  onRenameScene,
}: {
  scenes: [string, FlowBeat[]][];
  sceneId: string;
  onScene: (id: string) => void;
  newScene: boolean;
  setNewScene: (open: boolean) => void;
  module: string;
  pending: boolean;
  onAdd: (data: {
    module: string;
    scene: string;
    location: string;
    source: string;
    content: string;
    note?: string;
  }) => void;
  onLocate: (scene: string, location: string) => void;
  onPatch: (
    id: string,
    data: { source?: string; content?: string; note?: string },
  ) => void;
  onDelete: (id: string) => void;
  onDeleteScene: (scene: string) => void;
  onRenameScene: (from: string, to: string) => void;
}) {
  const current =
    scenes.find(([scene]) => scene === sceneId) ?? scenes[0] ?? null;
  return (
    <div className="mt-4 flex items-start gap-3">
      <nav className="sticky top-3 flex max-h-[75dvh] w-32 shrink-0 flex-col gap-1 overflow-y-auto min-[768px]:w-44">
        {scenes.map(([scene, beats]) => {
          const place = scenePlace(beats);
          const active = current?.[0] === scene && !newScene;
          return (
            <div key={scene} className="flex items-stretch gap-0.5">
              <div
                className={cn(
                  "min-w-0 flex-1 rounded-[var(--radius-xs)] px-2 py-1.5",
                  active ? "bg-elevated text-fg" : "text-muted",
                )}
              >
                <input
                  key={scene}
                  defaultValue={scene}
                  aria-label={`${scene} 名稱`}
                  onFocus={() => {
                    setNewScene(false);
                    onScene(scene);
                  }}
                  onBlur={(event) => {
                    const next = event.target.value.trim();
                    if (next && next !== scene) onRenameScene(scene, next);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                  className="w-full bg-transparent text-xs leading-snug outline-none"
                />
                {place ? (
                  <span className="mt-0.5 block truncate text-[11px] leading-tight">
                    {place}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={`移除 ${scene}`}
                onClick={() => onDeleteScene(scene)}
                className="flex w-7 shrink-0 items-center justify-center rounded-[var(--radius-xs)] text-muted hover:text-hp"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => setNewScene(true)}
          className={cn(
            "mt-1 flex h-10 items-center gap-1 rounded-[var(--radius-xs)] px-2 text-left text-xs",
            newScene ? "bg-elevated text-fg" : "text-muted",
          )}
        >
          <Plus className="size-3.5" />
          新場景
        </button>
      </nav>
      <div className="min-w-0 flex-1">
        {newScene ? (
          <div className="rounded-[var(--radius-md)] border border-dashed border-border p-3">
            <BeatForm
              module={module}
              pending={pending}
              onSave={(data) => onAdd({ ...data, module })}
            />
          </div>
        ) : current ? (
          <SceneColumn
            scene={current[0]}
            beats={current[1]}
            adding={pending}
            onAdd={(data) =>
              onAdd({
                module,
                scene: current[0],
                location: scenePlace(current[1]),
                source: data.source,
                content: data.content || "（新列）",
                note: data.note,
              })
            }
            onPatch={onPatch}
            onLocate={(location) => onLocate(current[0], location)}
            onDelete={onDelete}
          />
        ) : null}
      </div>
    </div>
  );
}

function SceneColumn({
  scene,
  beats,
  adding,
  onAdd,
  onPatch,
  onLocate,
  onDelete,
}: {
  scene: string;
  beats: FlowBeat[];
  adding: boolean;
  onAdd: (data: { source: string; content: string; note: string }) => void;
  onPatch: (
    id: string,
    patch: { source?: string; content?: string; note?: string },
  ) => void;
  onLocate: (location: string) => void;
  onDelete: (id: string) => void;
}) {
  const places = [...new Set(beats.map((beat) => beat.location.trim()).filter(Boolean))];
  const place = places.join(" · ");
  return (
    <section className="flex min-w-0 flex-col rounded-[var(--radius-md)] border border-border bg-surface">
      <header className="shrink-0 border-b border-border bg-elevated px-3 py-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="kicker">{scene}</p>
          <p className="text-[11px] tabular-nums text-muted">{beats.length} 列</p>
        </div>
        <label className="mt-1 block">
          <span className="text-[11px] text-muted">地點</span>
          <input
            key={place}
            defaultValue={place}
            placeholder="這個場景的地點"
            onBlur={(e) => {
              const next = e.target.value.trim();
              if (next !== place) onLocate(next);
            }}
            className="mt-0.5 h-8 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm outline-none"
          />
        </label>
      </header>
      <div className="grid shrink-0 grid-cols-[7rem_minmax(0,1.25fr)_minmax(6rem,0.26fr)_minmax(11rem,0.42fr)] border-b border-border bg-bg text-[10px] tracking-wide text-muted">
        <span className="border-r border-border px-2 py-1.5">資料來源</span>
        <span className="border-r border-border px-2 py-1.5">內容</span>
        <span className="border-r border-border px-2 py-1.5">備註</span>
        <span className="px-2 py-1.5">聲音</span>
      </div>
      <div>
        {beats.map((beat) => (
          <BeatRow
            key={beat.id}
            beat={beat}
            onPatch={(data) => onPatch(beat.id, data)}
            onDelete={() => onDelete(beat.id)}
          />
        ))}
      </div>
      <button
        type="button"
        disabled={adding}
        onClick={() => onAdd({ source: "", content: "", note: "" })}
        className="flex h-10 shrink-0 items-center justify-center gap-1 border-t border-border text-xs text-muted hover:bg-elevated hover:text-fg disabled:opacity-50"
      >
        <Plus className="size-3.5" />
        加一列
      </button>
    </section>
  );
}

function FitArea({
  className,
  defaultValue,
  onBlur,
  placeholder,
}: {
  className?: string;
  defaultValue: string;
  placeholder?: string;
  onBlur: (event: FocusEvent<HTMLTextAreaElement>) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function fit() {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }
  useEffect(() => {
    fit();
  }, [defaultValue]);
  return (
    <textarea
      ref={ref}
      defaultValue={defaultValue}
      placeholder={placeholder}
      rows={2}
      onInput={fit}
      onBlur={onBlur}
      className={className}
    />
  );
}

function BeatRow({
  beat,
  onPatch,
  onDelete,
}: {
  beat: FlowBeat;
  onPatch: (patch: { source?: string; content?: string; note?: string }) => void;
  onDelete: () => void;
}) {
  const cell =
    "min-h-full w-full resize-none bg-transparent px-1.5 py-1.5 text-[13px] leading-snug outline-none focus:bg-elevated min-[768px]:overflow-hidden";
  return (
    <div className="group grid grid-cols-[7rem_minmax(0,1.25fr)_minmax(6rem,0.26fr)_minmax(11rem,0.42fr)] border-b border-border">
      <FitArea
        defaultValue={beat.source}
        placeholder="—"
        onBlur={(e) => {
          const next = e.target.value.trim();
          if (next !== beat.source) onPatch({ source: next });
        }}
        className={cn(cell, "border-r border-border text-muted")}
      />
      <FitArea
        defaultValue={beat.content}
        placeholder="內容"
        onBlur={(e) => {
          const next = e.target.value;
          if (next !== beat.content) onPatch({ content: next });
        }}
        className={cn(cell, "border-r border-border")}
      />
      <div className="relative min-w-0">
        <FitArea
          defaultValue={beat.note}
          placeholder="備註"
          onBlur={(e) => {
            const next = e.target.value;
            if (next !== beat.note) onPatch({ note: next });
          }}
          className={cn(cell, "pr-8 text-muted")}
        />
        <button
          type="button"
          aria-label="刪除"
          onClick={onDelete}
          className="absolute right-0.5 top-0.5 flex size-9 items-center justify-center text-subtle opacity-70 hover:text-fg hover:opacity-100"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
      <FlowClip beat={beat} />
    </div>
  );
}

function BeatForm({
  module,
  pending,
  onSave,
}: {
  module: string;
  pending: boolean;
  onSave: (data: {
    scene: string;
    location: string;
    source: string;
    content: string;
    note: string;
  }) => void;
}) {
  const [scene, setScene] = useState("");
  const [location, setLocation] = useState("");
  const [source, setSource] = useState("");
  const [content, setContent] = useState("");
  const [note, setNote] = useState("");
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          scene: scene.trim() || "scene",
          location: location.trim(),
          source: source.trim(),
          content: content.trim() || "（新場景）",
          note: note.trim(),
        });
      }}
    >
      <p className="kicker">新場景 · {module}</p>
      <input
        value={scene}
        onChange={(e) => setScene(e.target.value)}
        placeholder="scene4"
        className="h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
      />
      <input
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        placeholder="地點"
        className="h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
      />
      <input
        value={source}
        onChange={(e) => setSource(e.target.value)}
        placeholder="資料來源"
        className="h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
      />
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="內容"
        rows={3}
        className="w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 py-2 text-sm outline-none"
      />
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="備註"
        rows={2}
        className="w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 py-2 text-sm outline-none"
      />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "新增中…" : "新增場景"}
      </Button>
    </form>
  );
}
