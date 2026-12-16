import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { Button } from "@/components/ui/button";
import {
  MISSION_NATURES,
  MISSION_SERIES,
  addMissionFn,
  deleteMissionFn,
  listMissionsFn,
  moveMissionFn,
  setMissionDoneFn,
  updateMissionFn,
} from "@/lib/sheet/missions";
import { cn } from "@/lib/utils";

type Cast = { tabId: string; name: string };

function toggleTag<T extends string>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((row) => row !== item) : [...list, item];
}

function shrinkMissionImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("讀不到圖"));
    reader.onload = () => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const max = 720;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("畫不出來"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = () => reject(new Error("讀不到圖"));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function ChipRow<T extends string>({
  items,
  value,
  onToggle,
}: {
  items: readonly T[];
  value: readonly T[];
  onToggle: (item: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onToggle(item)}
          className={cn(
            "h-8 rounded-[var(--radius-xs)] border px-2 text-[11px]",
            value.includes(item)
              ? "border-fg bg-elevated text-fg"
              : "border-border text-muted",
          )}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function MissionBoard({ cast }: { cast: Cast[] }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [series, setSeries] = useState<Array<(typeof MISSION_SERIES)[number]>>([]);
  const [natures, setNatures] = useState<Array<(typeof MISSION_NATURES)[number]>>(["主線"]);
  const [seriesFilter, setSeriesFilter] = useState<string>("全部");
  const [natureFilter, setNatureFilter] = useState<string>("全部");
  const missions = useQuery({
    queryKey: ["missions"],
    queryFn: () => listMissionsFn(),
  });

  function apply(next: Awaited<ReturnType<typeof listMissionsFn>>) {
    queryClient.setQueryData(["missions"], next);
  }

  const add = useMutation({
    mutationFn: () => addMissionFn({ data: { title, detail, series, natures } }),
    onSuccess: (next) => {
      apply(next);
      setTitle("");
      setDetail("");
      toast.success("已新增任務");
    },
    onError: () => toast.error("新增任務失敗"),
  });

  const patch = useMutation({
    mutationFn: (data: {
      id: string;
      title?: string;
      code?: string;
      detail?: string;
      ending?: string;
      series?: string[];
      natures?: string[];
      card?: {
        missionType?: string;
        headcount?: string;
        duration?: string;
        requirement?: string;
        difficulty?: string;
        showType?: boolean;
        showHeadcount?: boolean;
        showDuration?: boolean;
        showRequirement?: boolean;
        showDifficulty?: boolean;
        showImage?: boolean;
        image?: string;
      };
    }) => updateMissionFn({ data }),
    onSuccess: apply,
  });

  const move = useMutation({
    mutationFn: (data: { id: string; dir: -1 | 1 }) => moveMissionFn({ data }),
    onSuccess: apply,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteMissionFn({ data: { id } }),
    onSuccess: apply,
    onError: () => toast.error("刪除失敗"),
  });

  const check = useMutation({
    mutationFn: (data: { missionId: string; tabId: string; done: boolean }) =>
      setMissionDoneFn({ data }),
    onSuccess: apply,
  });

  const rows = (missions.data ?? []).filter((row) => {
    if (seriesFilter !== "全部" && !row.series.includes(seriesFilter as never)) return false;
    if (natureFilter !== "全部" && !row.natures.includes(natureFilter as never)) return false;
    return true;
  });

  return (
    <FoldSection title="任務勾選" className="mt-8">
      <p className="kicker">MISSION LEDGER</p>
      <p className="text-sm leading-relaxed text-muted">
        系列與性質都可多選。勾選角色代表已完成，會出現在角色卡經歷頁。
      </p>

      <form
        className="panel mt-4 space-y-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          add.mutate();
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="任務名稱，例如 找回失竊的香"
          className="h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-base outline-none ring-accent focus:ring-1"
        />
        <textarea
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          placeholder="任務說明（可選）"
          rows={2}
          className="w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 py-2 text-sm outline-none ring-accent focus:ring-1"
        />
        <p className="kicker">系列</p>
        <ChipRow
          items={MISSION_SERIES}
          value={series}
          onToggle={(item) => setSeries((prev) => toggleTag(prev, item))}
        />
        <p className="kicker pt-1">性質（可多選）</p>
        <ChipRow
          items={MISSION_NATURES}
          value={natures}
          onToggle={(item) => setNatures((prev) => toggleTag(prev, item))}
        />
        <Button type="submit" className="w-full" disabled={add.isPending || !title.trim()}>
          <Plus className="size-4" />
          {add.isPending ? "新增中…" : "新增任務"}
        </Button>
      </form>

      <p className="kicker mt-4">篩選 · 系列</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {["全部", ...MISSION_SERIES].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setSeriesFilter(item)}
            className={cn(
              "h-9 rounded-[var(--radius-xs)] border px-2 text-xs",
              seriesFilter === item ? "border-fg bg-elevated text-fg" : "border-border text-muted",
            )}
          >
            {item}
          </button>
        ))}
      </div>
      <p className="kicker mt-3">篩選 · 性質</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {["全部", ...MISSION_NATURES].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setNatureFilter(item)}
            className={cn(
              "h-9 rounded-[var(--radius-xs)] border px-2 text-xs",
              natureFilter === item ? "border-fg bg-elevated text-fg" : "border-border text-muted",
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">還沒有符合的任務。</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((mission, i) => {
            const key = mission.series[0] || "";
            const prevKey = rows[i - 1]?.series[0] || "";
            const nextKey = rows[i + 1]?.series[0] || "";
            return (
            <li key={mission.id} className="panel p-3">
              <div className="flex items-start gap-2">
                <div className="flex shrink-0 flex-col">
                  <button
                    type="button"
                    aria-label="上移"
                    disabled={i === 0 || prevKey !== key || move.isPending}
                    onClick={() => move.mutate({ id: mission.id, dir: -1 })}
                    className="flex size-9 items-center justify-center text-muted hover:text-fg disabled:opacity-30"
                  >
                    <ChevronUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="下移"
                    disabled={i === rows.length - 1 || nextKey !== key || move.isPending}
                    onClick={() => move.mutate({ id: mission.id, dir: 1 })}
                    className="flex size-9 items-center justify-center text-muted hover:text-fg disabled:opacity-30"
                  >
                    <ChevronDown className="size-4" />
                  </button>
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    defaultValue={mission.title}
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next && next !== mission.title) {
                        patch.mutate({ id: mission.id, title: next });
                      }
                    }}
                    className="h-10 w-full rounded-[var(--radius-sm)] border border-transparent bg-transparent px-1 font-serif text-lg outline-none ring-accent focus:border-border focus:ring-1"
                  />
                  <input
                    defaultValue={mission.code}
                    placeholder="編號"
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next !== mission.code) patch.mutate({ id: mission.id, code: next });
                    }}
                    className="h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
                  />
                  <details className="rounded-[var(--radius-sm)] border border-border px-2 py-1.5">
                    <summary className="cursor-pointer text-xs text-muted">任務內容</summary>
                    <textarea
                      defaultValue={mission.detail}
                      placeholder="任務說明"
                      rows={3}
                      onBlur={(e) => {
                        const next = e.target.value;
                        if (next !== mission.detail) {
                          patch.mutate({ id: mission.id, detail: next });
                        }
                      }}
                      className="mt-2 w-full rounded-[var(--radius-sm)] border border-transparent bg-transparent px-1 text-sm text-muted outline-none ring-accent focus:border-border focus:ring-1"
                    />
                  </details>
                  <details className="rounded-[var(--radius-sm)] border border-border px-2 py-1.5">
                    <summary className="cursor-pointer text-xs text-muted">結局大概</summary>
                    <textarea
                      defaultValue={mission.ending}
                      placeholder="結局大概"
                      rows={3}
                      onBlur={(e) => {
                        const next = e.target.value;
                        if (next !== mission.ending) patch.mutate({ id: mission.id, ending: next });
                      }}
                      className="mt-2 w-full rounded-[var(--radius-sm)] border border-transparent bg-transparent px-1 text-sm text-muted outline-none ring-accent focus:border-border focus:ring-1"
                    />
                  </details>
                  <p className="kicker">系列</p>
                  <ChipRow
                    items={MISSION_SERIES}
                    value={mission.series}
                    onToggle={(item) =>
                      patch.mutate({
                        id: mission.id,
                        series: toggleTag(mission.series, item),
                      })
                    }
                  />
                  <p className="kicker">性質</p>
                  <ChipRow
                    items={MISSION_NATURES}
                    value={mission.natures}
                    onToggle={(item) =>
                      patch.mutate({
                        id: mission.id,
                        natures: toggleTag(mission.natures, item),
                      })
                    }
                  />
                  <div className="grid gap-2">
                    {(
                      [
                        ["missionType", "showType", "任務類型"],
                        ["headcount", "showHeadcount", "人數"],
                        ["duration", "showDuration", "時長"],
                        ["requirement", "showRequirement", "要求"],
                        ["difficulty", "showDifficulty", "難度"],
                      ] as const
                    ).map(([key, flag, label]) => (
                      <label key={key} className="block text-xs text-muted">
                        <span className="flex items-center justify-between gap-2">
                          {label}
                          <span className="flex items-center gap-1">
                            顯示
                            <input
                              type="checkbox"
                              checked={Boolean(mission[flag])}
                              onChange={(event) =>
                                patch.mutate({ id: mission.id, card: { [flag]: event.target.checked } })
                              }
                            />
                          </span>
                        </span>
                        <input
                          defaultValue={mission[key]}
                          onBlur={(event) => {
                            if (event.target.value !== mission[key]) {
                              patch.mutate({ id: mission.id, card: { [key]: event.target.value } });
                            }
                          }}
                          className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg"
                        />
                      </label>
                    ))}
                    <label className="flex items-center gap-2 text-xs text-muted">
                      <input
                        type="checkbox"
                        checked={mission.showImage}
                        onChange={(event) =>
                          patch.mutate({ id: mission.id, card: { showImage: event.target.checked } })
                        }
                      />
                      顯示配圖
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      aria-label="任務配圖"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        void shrinkMissionImage(file)
                          .then((image) => patch.mutate({ id: mission.id, card: { image, showImage: true } }))
                          .catch(() => toast.error("配圖沒有放上去"));
                      }}
                      className="text-xs"
                    />
                    {mission.image ? (
                      <img src={mission.image} alt="" className="max-h-32 w-full rounded-[var(--radius-sm)] object-cover" />
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="刪除任務"
                  onClick={() => {
                    if (!window.confirm(`刪除「${mission.title.trim() || "未命名"}」？`)) return;
                    remove.mutate(mission.id);
                  }}
                  className="flex size-9 shrink-0 items-center justify-center text-muted hover:text-fg"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <p className="kicker mt-3">完成角色</p>
              {cast.length === 0 ? (
                <p className="mt-2 text-xs text-muted">角色庫是空的，先灌入角色。</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {cast.map((person) => {
                    const on = mission.done.some(
                      (id) => id.trim().toLowerCase() === person.tabId.trim().toLowerCase(),
                    );
                    return (
                      <button
                        key={person.tabId}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          check.mutate({
                            missionId: mission.id,
                            tabId: person.tabId,
                            done: !on,
                          })
                        }
                        className={cn(
                          "rounded-[var(--radius-xs)] border px-2 py-1 text-xs",
                          on
                            ? "border-fg bg-elevated text-fg"
                            : "border-border text-muted",
                        )}
                      >
                        {person.name || person.tabId}
                      </button>
                    );
                  })}
                </div>
              )}
            </li>
            );
          })}
        </ul>
      )}
    </FoldSection>
  );
}
