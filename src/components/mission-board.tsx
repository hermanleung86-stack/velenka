import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Monitor, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { Button } from "@/components/ui/button";
import { MissionFlow } from "@/components/mission-flow";
import { ADMIN_PIN } from "@/lib/admin-gate";
import {
  MISSION_NATURES,
  MISSION_SERIES,
  addMissionFn,
  deleteMissionFn,
  getMissionFlowLinkFn,
  listMissionsFn,
  loadPartyMissionFn,
  moveMissionFn,
  setMissionDoneFn,
  setMissionFlowLinkFn,
  setPartyMissionFn,
  updateMissionFn,
} from "@/lib/sheet/missions";
import type { Mission } from "@/lib/sheet/mission-db";
import { listTeamsFn, startTeamMissionFn } from "@/lib/sheet/admin-desks";
import { listFlowBeatsFn } from "@/lib/sheet/flow";
import { cn } from "@/lib/utils";

type Cast = { tabId: string; name: string };

const inputCls =
  "h-11 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30";
const btnCls =
  "h-11 lg:h-9 shrink-0 rounded-[var(--radius-sm)] bg-fg px-4 text-sm text-bg transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40";
const ghostCls =
  "h-11 lg:h-9 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm transition-colors hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40";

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
          aria-pressed={value.includes(item)}
          onClick={() => onToggle(item)}
          className={cn(
            "h-8 rounded-[var(--radius-xs)] border px-2 text-[11px] transition-colors",
            value.includes(item)
              ? "border-fg bg-elevated text-fg"
              : "border-border text-muted hover:text-fg",
          )}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

function metaLine(mission: Mission) {
  return [
    mission.missionType,
    mission.headcount ? `${mission.headcount} 人` : "",
    mission.duration,
    mission.difficulty ? `難度 ${mission.difficulty}` : "",
    mission.requirement,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * 模組櫃檯：左邊模組 list（搜尋＋系列篩選），右邊打開模組詳情
 * （內容／流程／編輯），可以設為當前模組、揀隊伍開始模組。
 * 流程係模組一部分，喺詳情入面，唔再係獨立櫃檯。
 */
export function MissionBoard({
  cast,
  onOpenDesk,
}: {
  cast: Cast[];
  onOpenDesk?: (desk: "stage" | "teams") => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [series, setSeries] = useState<Array<(typeof MISSION_SERIES)[number]>>([]);
  const [natures, setNatures] = useState<Array<(typeof MISSION_NATURES)[number]>>(["主線"]);
  const [seriesFilter, setSeriesFilter] = useState<string>("全部");
  const [natureFilter, setNatureFilter] = useState<string>("全部");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [tab, setTab] = useState<"content" | "flow" | "edit">("content");
  const [teamCode, setTeamCode] = useState("");
  const [flowPick, setFlowPick] = useState("");
  const detailRef = useRef<HTMLDivElement>(null);
  const missions = useQuery({ queryKey: ["missions"], queryFn: () => listMissionsFn() });
  const current = useQuery({
    queryKey: ["party-mission"],
    queryFn: () => loadPartyMissionFn(),
  });
  const teams = useQuery({
    queryKey: ["gm-teams"],
    queryFn: () => listTeamsFn({ data: { clerkPin: ADMIN_PIN } }),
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
      toast.success("已新增模組");
    },
    onError: () => toast.error("新增模組失敗"),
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
    onSuccess: (next, id) => {
      apply(next);
      if (selectedId === id) setSelectedId("");
      toast.success("已刪除模組");
    },
    onError: () => toast.error("刪除失敗"),
  });

  const check = useMutation({
    mutationFn: (data: { missionId: string; tabId: string; done: boolean }) =>
      setMissionDoneFn({ data: { ...data, clerkPin: ADMIN_PIN } }),
    onSuccess: apply,
  });

  const setCurrent = useMutation({
    mutationFn: (id: string) => setPartyMissionFn({ data: { id } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["party-mission"], result);
      void queryClient.invalidateQueries({ queryKey: ["party-live"] });
      toast.success(result.id ? `當前模組：${result.label}` : "已取消當前模組");
    },
    onError: () => toast.error("設定當前模組失敗"),
  });

  const startTeam = useMutation({
    mutationFn: (input: { code: string; missionId: string }) =>
      startTeamMissionFn({ data: { clerkPin: ADMIN_PIN, ...input } }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["gm-teams"] });
      void queryClient.invalidateQueries({ queryKey: ["party-mission"] });
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      const rested = result.rested.filter((row) => row.ok).length;
      toast.success(
        `隊伍 ${result.team.code} 開始模組「${result.team.missionTitle}」，已休息 ${rested}/${result.rested.length} 人`,
      );
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "開始模組失敗"),
  });

  const all = missions.data ?? [];
  const needle = search.trim().toLowerCase();
  const rows = all.filter((row) => {
    if (seriesFilter !== "全部" && !row.series.includes(seriesFilter as never)) return false;
    if (natureFilter !== "全部" && !row.natures.includes(natureFilter as never)) return false;
    if (
      needle &&
      !`${row.title} ${row.code} ${row.series.join(" ")} ${row.natures.join(" ")}`
        .toLowerCase()
        .includes(needle)
    ) {
      return false;
    }
    return true;
  });
  const selected =
    all.find((row) => row.id === selectedId) ??
    all.find((row) => row.id === current.data?.id) ??
    rows[0] ??
    null;
  const flowLink = useQuery({
    queryKey: ["mission-flow-link", selected?.id ?? ""],
    queryFn: () =>
      getMissionFlowLinkFn({ data: { clerkPin: ADMIN_PIN, missionId: selected!.id } }),
    enabled: Boolean(selected),
  });
  const flowBeats = useQuery({
    queryKey: ["flow-beats"],
    queryFn: () => listFlowBeatsFn(),
    enabled: tab === "flow",
  });
  const flowModuleNames = useMemo(
    () => [...new Set((flowBeats.data ?? []).map((row) => row.module).filter(Boolean))],
    [flowBeats.data],
  );
  // 流程 module 名來自 Sheet 分頁，唔一定等於模組名：有綁定用綁定，
  // 冇綁定但有同名流程就用同名，兩樣都冇就俾 GM 認領現有流程。
  const linkedFlow = flowLink.data?.flowModule?.trim() ?? "";
  const effectiveFlow =
    linkedFlow ||
    (selected && flowModuleNames.includes(selected.title) ? selected.title : "");
  const bindFlow = useMutation({
    mutationFn: (flowModule: string) =>
      setMissionFlowLinkFn({
        data: { clerkPin: ADMIN_PIN, missionId: selected!.id, flowModule },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["mission-flow-link", selected?.id ?? ""],
      });
      toast.success("已綁定流程");
    },
    onError: () => toast.error("綁定失敗"),
  });
  const runningTeams = useMemo(
    () =>
      (teams.data ?? []).filter(
        (team) => team.status === "進行中" && selected && team.missionId === selected.id,
      ),
    [teams.data, selected],
  );

  return (
    <FoldSection title="模組" className="mt-6">
      <p className="kicker">MODULES</p>
      <p className="text-sm leading-relaxed text-muted">
        {current.data?.id ? `當前模組：「${current.data.label}」` : "未設當前模組"}
      </p>

      <div className="mt-2 grid items-start gap-3 lg:grid-cols-[minmax(300px,4fr)_8fr]">
        {/* ── 模組 list ── */}
        <div className="min-w-0">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              className={cn(inputCls, "pl-9")}
              placeholder="搜尋模組名、編號、系列"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="篩選系列">
            {["全部", ...MISSION_SERIES].map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={seriesFilter === item}
                onClick={() => setSeriesFilter(item)}
                className={cn(
                  "h-9 rounded-[var(--radius-xs)] border px-2.5 text-xs transition-colors",
                  seriesFilter === item
                    ? "border-fg bg-elevated text-fg"
                    : "border-border text-muted hover:text-fg",
                )}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5" aria-label="篩選性質">
            {["全部", ...MISSION_NATURES].map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={natureFilter === item}
                onClick={() => setNatureFilter(item)}
                className={cn(
                  "h-9 rounded-[var(--radius-xs)] border px-2.5 text-xs transition-colors",
                  natureFilter === item
                    ? "border-fg bg-elevated text-fg"
                    : "border-border text-muted hover:text-fg",
                )}
              >
                {item}
              </button>
            ))}
          </div>

          {missions.isLoading ? (
            <p className="mt-4 text-sm text-muted">讀取模組中…</p>
          ) : rows.length === 0 ? (
            <div className="mt-4 rounded-[var(--radius-sm)] border border-dashed border-border p-4">
              <p className="text-sm text-muted">還沒有符合的模組。</p>
              <button
                type="button"
                className="mt-3 min-h-11 lg:min-h-9 lg:h-9 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm transition-colors hover:bg-border/60"
                onClick={() => { setSearch(""); setSeriesFilter("全部"); setNatureFilter("全部"); }}
              >
                清走搜尋同篩選
              </button>
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {rows.map((mission) => {
                const on = selected?.id === mission.id;
                const isCurrent = current.data?.id === mission.id;
                const running = (teams.data ?? []).filter(
                  (team) => team.status === "進行中" && team.missionId === mission.id,
                );
                return (
                  <li key={mission.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setSelectedId(mission.id);
                        setTab("content");
                        setTeamCode("");
                        setFlowPick("");
                        if (window.innerWidth < 1024) {
                          window.setTimeout(
                            () =>
                              detailRef.current?.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              }),
                            50,
                          );
                        }
                      }}
                      className={cn(
                        "flex w-full items-stretch gap-3 overflow-hidden rounded-[var(--radius-sm)] border text-left transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none",
                        on ? "border-2 border-fg bg-elevated" : "border-border hover:bg-elevated",
                      )}
                    >
                      {mission.showImage && mission.image ? (
                        <img
                          src={mission.image}
                          alt=""
                          className="w-24 shrink-0 self-stretch object-cover"
                        />
                      ) : null}
                      <span className="min-w-0 flex-1 py-2.5 pr-3">
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          {mission.code ? (
                            <span className="text-xs tabular-nums text-muted">{mission.code}</span>
                          ) : null}
                          <span className="font-serif text-base leading-snug">
                            {mission.title || "未命名模組"}
                          </span>
                          {isCurrent ? (
                            <span className="rounded-full bg-fg px-2 py-0.5 text-[11px] text-bg">
                              當前模組
                            </span>
                          ) : null}
                          {running.length > 0 ? (
                            <span className="rounded-full border border-fg px-2 py-0.5 text-[11px]">
                              進行中：{running.map((team) => team.code).join("、")}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-1 block text-xs text-muted">
                          {[...mission.series, ...mission.natures].join(" · ") || "未分系列"}
                          {metaLine(mission) ? ` · ${metaLine(mission)}` : ""}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          已完成 {mission.done.length} 人
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <details className="panel mt-4 p-3">
            <summary className="cursor-pointer text-sm">新增模組</summary>
            <form
              className="mt-3 space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!title.trim()) return;
                add.mutate();
              }}
            >
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="模組名稱"
                className={inputCls}
              />
              <textarea
                value={detail}
                onChange={(event) => setDetail(event.target.value)}
                placeholder="模組說明"
                rows={2}
                className="w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 py-2 text-sm outline-none focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30"
              />
              <p className="kicker">系列</p>
              <ChipRow
                items={MISSION_SERIES}
                value={series}
                onToggle={(item) => setSeries((prev) => toggleTag(prev, item))}
              />
              <p className="kicker pt-1">性質</p>
              <ChipRow
                items={MISSION_NATURES}
                value={natures}
                onToggle={(item) => setNatures((prev) => toggleTag(prev, item))}
              />
              <Button type="submit" className="w-full" disabled={add.isPending || !title.trim()}>
                <Plus className="size-4" />
                {add.isPending ? "新增中…" : "新增模組"}
              </Button>
            </form>
          </details>
        </div>

        {/* ── 模組詳情 ── */}
        <div className="min-w-0" ref={detailRef}>
          {!selected ? (
            <p className="rounded-[var(--radius-sm)] border border-border p-4 text-sm text-muted">
              未揀模組
            </p>
          ) : (
            <section
              aria-label={`模組詳情：${selected.title || "未命名模組"}`}
              className="rounded-[var(--radius-md)] border border-border p-4"
            >
              {selected.showImage && selected.image ? (
                <img
                  src={selected.image}
                  alt=""
                  className="mb-2 aspect-video max-h-[28dvh] w-full rounded-[var(--radius-sm)] object-cover"
                />
              ) : null}
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {selected.code ? (
                  <span className="text-sm tabular-nums text-muted">{selected.code}</span>
                ) : null}
                <h3 className="font-serif text-2xl leading-tight">
                  {selected.title || "未命名模組"}
                </h3>
                {current.data?.id === selected.id ? (
                  <span className="rounded-full bg-fg px-2.5 py-0.5 text-xs text-bg">當前模組</span>
                ) : null}
                {runningTeams.length > 0 ? (
                  <span className="rounded-full border border-fg px-2.5 py-0.5 text-xs">
                    進行中隊伍：{runningTeams.map((team) => team.code).join("、")}
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-sm text-muted">
                {[...selected.series, ...selected.natures].join(" · ") || "未分系列"}
                {metaLine(selected) ? ` · ${metaLine(selected)}` : ""}
                {` · 已完成 ${selected.done.length} 人`}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={btnCls}
                  disabled={setCurrent.isPending || current.data?.id === selected.id}
                  onClick={() => setCurrent.mutate(selected.id)}
                >
                  {current.data?.id === selected.id ? "已是當前模組" : "設為當前模組"}
                </button>
                <select
                  aria-label="揀隊伍開始模組"
                  className={cn(inputCls, "w-auto min-w-44 flex-1")}
                  value={teamCode}
                  onChange={(event) => setTeamCode(event.target.value)}
                >
                  <option value="">揀隊伍開始…</option>
                  {(teams.data ?? []).map((team) => (
                    <option key={team.code} value={team.code}>
                      {team.code}
                      {team.name ? ` ${team.name}` : ""}（{team.memberTabIds.length} 人
                      {team.status === "進行中" ? `，進行中「${team.missionTitle}」` : ""}）
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={ghostCls}
                  disabled={!teamCode || startTeam.isPending}
                  onClick={() => {
                    const team = (teams.data ?? []).find((row) => row.code === teamCode);
                    if (
                      team?.status === "進行中" &&
                      !window.confirm(
                        `隊伍 ${team.code} 進行中「${team.missionTitle}」，改為開始「${selected.title}」並全隊休息？`,
                      )
                    ) {
                      return;
                    }
                    startTeam.mutate({ code: teamCode, missionId: selected.id });
                  }}
                >
                  開始模組
                </button>
                {onOpenDesk ? (
                  <>
                    <button type="button" className={ghostCls} onClick={() => onOpenDesk("teams")}>
                      去隊伍
                    </button>
                    <button
                      type="button"
                      className={ghostCls}
                      onClick={() => onOpenDesk("stage")}
                    >
                      <Monitor className="mr-1 inline size-4" />
                      去畫面排場景
                    </button>
                  </>
                ) : null}
              </div>

              <div
                className="mt-4 flex gap-1 rounded-[var(--radius-sm)] bg-elevated p-0.5"
                role="tablist"
                aria-label="模組詳情分頁"
              >
                {(
                  [
                    ["content", "內容"],
                    ["flow", "流程"],
                    ["edit", "編輯"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => setTab(id)}
                    className={cn(
                      "h-10 lg:h-9 flex-1 rounded-[var(--radius-xs)] text-sm transition-colors",
                      tab === id ? "bg-surface text-fg" : "text-muted hover:text-fg",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === "content" ? (
                <div className="mt-4 space-y-4">
                  <div>
                    <p className="kicker mb-1">模組內容</p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">
                      {selected.detail.trim() || "未填內容"}
                    </p>
                  </div>
                  {selected.ending.trim() ? (
                    <div>
                      <p className="kicker mb-1">結局大概</p>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted">
                        {selected.ending}
                      </p>
                    </div>
                  ) : null}
                  <div>
                    <p className="kicker mb-2">完成角色</p>
                    {cast.length === 0 ? (
                      <p className="text-xs text-muted">角色庫是空的。</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {cast.map((person) => {
                          const on = selected.done.some(
                            (id) => id.trim().toLowerCase() === person.tabId.trim().toLowerCase(),
                          );
                          return (
                            <button
                              key={person.tabId}
                              type="button"
                              aria-pressed={on}
                              onClick={() =>
                                check.mutate({
                                  missionId: selected.id,
                                  tabId: person.tabId,
                                  done: !on,
                                })
                              }
                              className={cn(
                                "rounded-[var(--radius-xs)] border px-2 py-1 text-xs transition-colors",
                                on
                                  ? "border-fg bg-elevated text-fg"
                                  : "border-border text-muted hover:text-fg",
                              )}
                            >
                              {person.name || person.tabId}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : tab === "flow" ? (
                flowLink.isLoading || flowBeats.isLoading ? (
                  <p className="mt-4 text-sm text-muted">載入流程中…</p>
                ) : effectiveFlow ? (
                  <div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>
                        流程對應：「{effectiveFlow}」
                        {linkedFlow ? "（已綁定）" : "（同名自動對應）"}
                      </span>
                      <select
                        aria-label="改綁其他流程"
                        value=""
                        onChange={(event) => {
                          if (event.target.value) bindFlow.mutate(event.target.value);
                        }}
                        className="h-9 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-xs"
                      >
                        <option value="">改綁其他流程…</option>
                        {flowModuleNames
                          .filter((name) => name !== effectiveFlow)
                          .map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <MissionFlow cast={cast} moduleName={effectiveFlow} />
                  </div>
                ) : (
                  <div className="mt-4 rounded-[var(--radius-sm)] border border-border p-4">
                    <p className="text-sm font-medium">呢個模組未對應流程</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <select
                        aria-label="揀現有流程"
                        value={flowPick}
                        onChange={(event) => setFlowPick(event.target.value)}
                        className="h-11 lg:h-9 min-w-44 rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm"
                      >
                        <option value="">揀現有流程…</option>
                        {flowModuleNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!flowPick || bindFlow.isPending}
                        onClick={() => bindFlow.mutate(flowPick)}
                        className={btnCls}
                      >
                        綁定呢份流程
                      </button>
                      <button
                        type="button"
                        disabled={!selected.title.trim() || bindFlow.isPending}
                        onClick={() => bindFlow.mutate(selected.title.trim())}
                        className={ghostCls}
                      >
                        用模組名開新流程
                      </button>
                    </div>
                    {flowModuleNames.length === 0 && !flowBeats.isLoading ? (
                      <p className="mt-2 text-xs text-muted">未有流程。</p>
                    ) : null}
                  </div>
                )
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <div className="flex shrink-0 flex-col">
                      <button
                        type="button"
                        aria-label="上移"
                        disabled={move.isPending}
                        onClick={() => move.mutate({ id: selected.id, dir: -1 })}
                        className="flex size-11 lg:size-9 items-center justify-center text-muted hover:text-fg disabled:opacity-30"
                      >
                        <ChevronUp className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="下移"
                        disabled={move.isPending}
                        onClick={() => move.mutate({ id: selected.id, dir: 1 })}
                        className="flex size-11 lg:size-9 items-center justify-center text-muted hover:text-fg disabled:opacity-30"
                      >
                        <ChevronDown className="size-4" />
                      </button>
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        key={`title-${selected.id}`}
                        defaultValue={selected.title}
                        aria-label="模組名稱"
                        onBlur={(event) => {
                          const next = event.target.value.trim();
                          if (next && next !== selected.title) {
                            patch.mutate({ id: selected.id, title: next });
                          }
                        }}
                        className="h-10 lg:h-9 w-full rounded-[var(--radius-sm)] border border-transparent bg-transparent px-1 font-serif text-lg outline-none focus:border-border focus:ring-1 focus:ring-accent"
                      />
                      <input
                        key={`code-${selected.id}`}
                        defaultValue={selected.code}
                        placeholder="編號"
                        aria-label="模組編號"
                        onBlur={(event) => {
                          const next = event.target.value.trim();
                          if (next !== selected.code) patch.mutate({ id: selected.id, code: next });
                        }}
                        className="h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label="刪除模組"
                      onClick={() => {
                        if (!window.confirm(`刪除「${selected.title.trim() || "未命名"}」？`)) return;
                        remove.mutate(selected.id);
                      }}
                      className="flex size-11 lg:size-9 shrink-0 items-center justify-center text-muted hover:text-hp"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <label className="block text-xs text-muted">
                    模組內容
                    <textarea
                      key={`detail-${selected.id}`}
                      defaultValue={selected.detail}
                      placeholder="模組說明"
                      rows={4}
                      onBlur={(event) => {
                        if (event.target.value !== selected.detail) {
                          patch.mutate({ id: selected.id, detail: event.target.value });
                        }
                      }}
                      className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-2 text-sm text-fg outline-none focus:border-fg focus:ring-2 focus:ring-fg/30"
                    />
                  </label>
                  <label className="block text-xs text-muted">
                    結局大概
                    <textarea
                      key={`ending-${selected.id}`}
                      defaultValue={selected.ending}
                      placeholder="結局大概"
                      rows={3}
                      onBlur={(event) => {
                        if (event.target.value !== selected.ending) {
                          patch.mutate({ id: selected.id, ending: event.target.value });
                        }
                      }}
                      className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-2 text-sm text-fg outline-none focus:border-fg focus:ring-2 focus:ring-fg/30"
                    />
                  </label>
                  <p className="kicker">系列</p>
                  <ChipRow
                    items={MISSION_SERIES}
                    value={selected.series}
                    onToggle={(item) =>
                      patch.mutate({ id: selected.id, series: toggleTag(selected.series, item) })
                    }
                  />
                  <p className="kicker">性質</p>
                  <ChipRow
                    items={MISSION_NATURES}
                    value={selected.natures}
                    onToggle={(item) =>
                      patch.mutate({ id: selected.id, natures: toggleTag(selected.natures, item) })
                    }
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        ["missionType", "showType", "模組類型"],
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
                              checked={Boolean(selected[flag])}
                              onChange={(event) =>
                                patch.mutate({
                                  id: selected.id,
                                  card: { [flag]: event.target.checked },
                                })
                              }
                            />
                          </span>
                        </span>
                        <input
                          key={`${key}-${selected.id}`}
                          defaultValue={selected[key]}
                          onBlur={(event) => {
                            if (event.target.value !== selected[key]) {
                              patch.mutate({
                                id: selected.id,
                                card: { [key]: event.target.value },
                              });
                            }
                          }}
                          className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg"
                        />
                      </label>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={selected.showImage}
                      onChange={(event) =>
                        patch.mutate({
                          id: selected.id,
                          card: { showImage: event.target.checked },
                        })
                      }
                    />
                    顯示配圖
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="模組配圖"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file) return;
                      void shrinkMissionImage(file)
                        .then((image) =>
                          patch.mutate({ id: selected.id, card: { image, showImage: true } }),
                        )
                        .catch(() => toast.error("配圖沒有放上去"));
                    }}
                    className="text-xs"
                  />
                  {selected.image ? (
                    <img
                      src={selected.image}
                      alt=""
                      className="max-h-40 w-full rounded-[var(--radius-sm)] object-cover"
                    />
                  ) : null}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </FoldSection>
  );
}
