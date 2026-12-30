import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderPlus, Pencil, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { DISTRICT_SCENES, isPresetSceneSrc } from "@/lib/scenes";
import {
  SEED_SCENE_FOLDERS,
  cardBackgroundDefaultFolder,
  districtSceneKey,
  folderPathName,
  uploadSceneKey,
  wardrobeSceneKey,
  type SceneFolder,
  type SceneItem,
} from "@/lib/scene-folders";
import { listWardrobeFn, wardrobePath } from "@/lib/sheet/wardrobe";
import { listPartyBackdropsFn } from "@/lib/sheet/backdrop";
import {
  assignSceneFolderFn,
  createSceneFolderFn,
  deleteSceneFolderFn,
  listSceneLibraryFn,
  renameSceneFolderFn,
  touchSceneRecentFn,
} from "@/lib/sheet/scene-folders";
import { cn } from "@/lib/utils";

// 共用場景圖揀選器：左邊資料夾樹（主城區九區／舊城區地區／學院／城郊），
// 右邊圖 grid。畫面（電視）、隊伍強制背景、背景櫃檯共用同一套分類。

const inputCls =
  "h-10 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30";

export function useSceneLibrary() {
  const library = useQuery({
    queryKey: ["scene-library"],
    queryFn: () => listSceneLibraryFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  const backdrops = useQuery({
    queryKey: ["party-backdrops"],
    queryFn: () => listPartyBackdropsFn(),
  });
  // 角色卡背景（更衣室「背景」上架項目）同電視／強制背景共用同一套資料夾。
  const wardrobe = useQuery({
    queryKey: ["wardrobe"],
    queryFn: () => listWardrobeFn(),
  });
  const folders: SceneFolder[] = library.data?.folders?.length
    ? library.data.folders
    : SEED_SCENE_FOLDERS;
  const assignments = library.data?.assignments ?? {};
  const folderOf = (key: string, fallback: string) => {
    const assigned = assignments[key];
    if (assigned && folders.some((row) => row.id === assigned)) return assigned;
    if (folders.some((row) => row.id === fallback)) return fallback;
    // 預設資料夾被 GM 刪咗：退回佢嘅頂層，唔好變孤兒。
    const top = fallback.split("-")[0];
    return folders.some((row) => row.id === top) ? top : "main";
  };
  // 地區圖庫（40 張）＋ GM 上載；舊預設圖唔入 picker。圖格預設仍然全空，要 GM 自己揀入格。
  const items: SceneItem[] = [
    ...DISTRICT_SCENES.map((row) => ({
      key: districtSceneKey(row.id),
      src: row.src,
      label: row.label,
      folderId: folderOf(districtSceneKey(row.id), row.folderId),
      kind: "district" as const,
    })),
    ...(backdrops.data ?? [])
      .filter((row) => row.url)
      .map((row) => ({
        key: uploadSceneKey(row.slot),
        src: row.url!,
        label: `上載背景 ${row.slot}`,
        folderId: folderOf(uploadSceneKey(row.slot), "main"),
        kind: "upload" as const,
        slot: row.slot,
      })),
    ...(wardrobe.data ?? [])
      .filter((row) => row.kind === "背景" && row.listed !== false && (row.src || row.ready) && !isPresetSceneSrc(row.src))
      .map((row) => ({
        key: wardrobeSceneKey(row.id),
        src: row.src || wardrobePath(row.id, false, row.updatedAt),
        label: row.name || "角色卡背景",
        folderId: folderOf(wardrobeSceneKey(row.id), cardBackgroundDefaultFolder(row.name)),
        kind: "card" as const,
      })),
  ];
  const recentItems = (library.data?.recent ?? [])
    .map((key) => items.find((item) => item.key === key))
    .filter((item): item is SceneItem => Boolean(item));
  return { folders, items, recentItems, assignments, folderOf, isLoading: library.isLoading || backdrops.isLoading || wardrobe.isLoading,
    isError: library.isError || backdrops.isError || wardrobe.isError };
}

/** 用過一張場景就記低（最近使用），即刻刷新。失敗唔擋主流程。 */
export function touchSceneRecent(
  item: SceneItem,
  queryClient?: { invalidateQueries: (input: { queryKey: string[] }) => unknown },
) {
  void touchSceneRecentFn({ data: { clerkPin: ADMIN_PIN, sceneKey: item.key } })
    .then(() => queryClient?.invalidateQueries({ queryKey: ["scene-library"] }))
    .catch(() => {});
}

export function SceneFolderPicker({
  selectedSrc,
  onPick,
  extraAction,
  pickVerb = "揀",
  compact = false,
}: {
  selectedSrc?: string | null;
  onPick: (item: SceneItem) => void;
  extraAction?: (item: SceneItem) => ReactNode;
  pickVerb?: string;
  /** 密實版（隊伍頁右欄）：細搜尋列、窄資料夾欄、細圖 grid，填滿父容器高度自己捲。 */
  compact?: boolean;
}) {
  const queryClient = useQueryClient();
  const { folders, items, recentItems } = useSceneLibrary();
  const [active, setActive] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [manage, setManage] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [addingUnder, setAddingUnder] = useState<string | null>(null);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["scene-library"] });
  const fail = (fallback: string) => (error: unknown) =>
    toast.error(error instanceof Error ? error.message : fallback);

  const createFolder = useMutation({
    mutationFn: (input: { parentId: string; name: string }) =>
      createSceneFolderFn({ data: { clerkPin: ADMIN_PIN, ...input } }),
    onSuccess: (folder) => {
      refresh();
      setAddingUnder(null);
      setDraft("");
      setActive(folder.id);
      toast.success(`已加資料夾「${folder.name}」`);
    },
    onError: fail("加不到資料夾"),
  });
  const renameFolder = useMutation({
    mutationFn: (input: { id: string; name: string }) =>
      renameSceneFolderFn({ data: { clerkPin: ADMIN_PIN, ...input } }),
    onSuccess: () => {
      refresh();
      setEditingId(null);
      toast.success("已改名");
    },
    onError: fail("改不到名"),
  });
  const deleteFolder = useMutation({
    mutationFn: (id: string) => deleteSceneFolderFn({ data: { clerkPin: ADMIN_PIN, id } }),
    onSuccess: (result) => {
      refresh();
      if (active === result.id) setActive(result.movedTo);
      toast.success("已刪資料夾，入面嘅場景搬返頂層");
    },
    onError: fail("刪不到資料夾"),
  });
  const assign = useMutation({
    mutationFn: (input: { sceneKey: string; folderId: string }) =>
      assignSceneFolderFn({ data: { clerkPin: ADMIN_PIN, ...input } }),
    onSuccess: () => {
      refresh();
      toast.success("已搬去新資料夾");
    },
    onError: fail("搬不到"),
  });

  const tops = folders.filter((row) => !row.parentId).sort((a, b) => a.sort - b.sort);
  const subsOf = (parentId: string) =>
    folders.filter((row) => row.parentId === parentId).sort((a, b) => a.sort - b.sort);
  const countOf = (folderId: string) => {
    const folder = folders.find((row) => row.id === folderId);
    if (!folder) return 0;
    if (folder.parentId) return items.filter((item) => item.folderId === folderId).length;
    const ids = new Set([folderId, ...subsOf(folderId).map((row) => row.id)]);
    return items.filter((item) => ids.has(item.folderId)).length;
  };

  const needle = search.trim().toLowerCase();
  const visible = useMemo(() => {
    if (needle) {
      return items.filter(
        (item) =>
          item.label.toLowerCase().includes(needle) ||
          folderPathName(folders, item.folderId).toLowerCase().includes(needle),
      );
    }
    if (active === "all") return items;
    const folder = folders.find((row) => row.id === active);
    if (!folder) return items;
    if (folder.parentId) return items.filter((item) => item.folderId === active);
    const ids = new Set([active, ...subsOf(active).map((row) => row.id)]);
    return items.filter((item) => ids.has(item.folderId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, folders, active, needle]);

  function treeButton(folder: SceneFolder, depth: number) {
    const on = active === folder.id && !needle;
    return (
      <div key={folder.id} className="flex items-center gap-1" style={{ paddingLeft: depth * (compact ? 8 : 14) }}>
        <button
          type="button"
          aria-pressed={on}
          onClick={() => {
            setActive(folder.id);
            setSearch("");
          }}
          className={cn(
            compact ? "team-compact flex h-6 min-w-0 flex-1 items-center justify-between gap-1 rounded-[var(--radius-sm)] px-1.5 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none" : "flex h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none",
            on ? "bg-fg text-bg" : "hover:bg-elevated",
            depth === 0 && "font-serif",
          )}
        >
          <span className="truncate">{folder.name}</span>
          <span className={cn("shrink-0 text-xs tabular-nums", on ? "text-bg/70" : "text-muted")}>
            {countOf(folder.id)}
          </span>
        </button>
        {manage ? (
          <>
            <button
              type="button"
              aria-label={`改名：${folder.name}`}
              className={cn("flex shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-elevated hover:text-fg", compact ? "team-compact size-6" : "size-11 lg:size-10")}
              onClick={() => {
                setEditingId(folder.id);
                setDraft(folder.name);
                setAddingUnder(null);
              }}
            >
              <Pencil className="size-3.5" />
            </button>
            {folder.parentId && !folder.locked ? (
              <button
                type="button"
                aria-label={`刪除資料夾：${folder.name}`}
                className={cn("flex shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-elevated hover:text-hp", compact ? "team-compact size-6" : "size-11 lg:size-10")}
                onClick={() => {
                  if (window.confirm(`刪除資料夾「${folder.name}」？入面嘅場景會搬返${folderPathName(folders, folder.parentId)}。`)) {
                    deleteFolder.mutate(folder.id);
                  }
                }}
              >
                <Trash2 className="size-3.5" />
              </button>
            ) : null}
            {!folder.parentId ? (
              <button
                type="button"
                aria-label={`喺${folder.name}下面加子資料夾`}
                className={cn("flex shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-elevated hover:text-fg", compact ? "team-compact size-6" : "size-11 lg:size-10")}
                onClick={() => {
                  setAddingUnder(folder.id);
                  setDraft("");
                  setEditingId(null);
                }}
              >
                <FolderPlus className="size-4" />
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    );
  }

  const draftRow = (onSubmit: () => void, placeholder: string) => (
    <form
      className={cn("flex gap-1.5 py-1", compact ? "pl-2" : "pl-3.5")}
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim()) onSubmit();
      }}
    >
      <input
        autoFocus
        className={cn(inputCls, compact && "team-compact h-7 text-xs")}
        placeholder={placeholder}
        value={draft}
        maxLength={24}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button
        type="submit"
        className={cn("shrink-0 rounded-[var(--radius-sm)] bg-fg text-bg disabled:opacity-40", compact ? "team-compact h-7 px-2 text-xs" : "h-10 lg:h-9 px-3 text-sm")}
        disabled={!draft.trim()}
      >
        定
      </button>
      <button
        type="button"
        className={cn("shrink-0 rounded-[var(--radius-sm)] bg-elevated", compact ? "team-compact h-7 px-2 text-xs" : "h-10 lg:h-9 px-3 text-sm")}
        onClick={() => {
          setEditingId(null);
          setAddingUnder(null);
        }}
      >
        取消
      </button>
    </form>
  );

  return (
    <div className={compact ? "flex h-full min-h-0 flex-col gap-1.5 overflow-hidden text-[13px]" : "max-h-[420px] space-y-3 overflow-y-auto pr-1"}>
      {/* compact：搜尋列固定喺頂（sticky＋shrink-0），唔跟 thumbnail grid 一齊捲走 */}
      <div className={cn("flex flex-wrap items-center", compact ? "sticky top-0 z-10 shrink-0 gap-1.5" : "gap-2")}>
        <label className={cn("relative flex-1", compact ? "min-w-0" : "min-w-52")}>
          <Search className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted", compact ? "left-2 size-3.5" : "left-3 size-4")} />
          <input
            className={cn(inputCls, compact ? "team-compact h-7 pl-7 text-xs" : "pl-9")}
            placeholder="搜尋場景或地區"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <button
          type="button"
          aria-pressed={manage}
          onClick={() => setManage(!manage)}
          className={cn(
            compact ? "team-compact h-7 shrink-0 rounded-[var(--radius-sm)] px-2 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none" : "h-10 lg:h-9 shrink-0 rounded-[var(--radius-sm)] px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none",
            manage ? "bg-fg text-bg" : "bg-elevated hover:bg-border/60",
          )}
        >
          {manage ? "完成管理" : "管理資料夾"}
        </button>
      </div>

      {recentItems.length > 0 && !needle ? (
        <div className={compact ? "shrink-0" : undefined}>
          <p className={cn("kicker", compact ? "mb-1 text-[11px]" : "mb-1.5")}>最近使用</p>
          <div className={cn("flex overflow-x-auto pb-1", compact ? "gap-1" : "gap-2")}>
            {recentItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onPick(item)}
                aria-label={`${pickVerb}：${item.label}`}
                className={cn(
                  compact ? "team-compact w-20 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border text-left focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none" : "w-28 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border text-left focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none",
                  selectedSrc === item.src ? "border-2 border-fg" : "border-border",
                )}
              >
                <img src={item.src} alt="" className="aspect-video w-full object-cover" />
                <span className={cn("block truncate", compact ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-1 text-xs")}>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className={cn("flex flex-col lg:flex-row", compact ? "min-h-0 flex-1 gap-2 lg:items-stretch" : "gap-3 lg:items-start")}>
        {/* compact：資料夾欄固定（sticky），只有右邊 thumbnail grid 捲；欄本身太長先自己捲，唔郁 grid */}
        <nav aria-label="場景資料夾" className={cn("shrink-0", compact ? "visible-scroll max-h-32 space-y-0 overflow-y-auto lg:sticky lg:top-0 lg:max-h-full lg:w-[104px] lg:self-start" : "space-y-0.5 lg:sticky lg:top-14 lg:w-60")}>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-pressed={active === "all" && !needle}
              onClick={() => {
                setActive("all");
                setSearch("");
              }}
              className={cn(
                compact ? "team-compact flex h-6 min-w-0 flex-1 items-center justify-between gap-1 rounded-[var(--radius-sm)] px-1.5 text-left font-serif text-xs transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none" : "flex h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 text-left font-serif text-sm transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none",
                active === "all" && !needle ? "bg-fg text-bg" : "hover:bg-elevated",
              )}
            >
              <span className="truncate">全部場景</span>
              <span className="shrink-0 text-xs tabular-nums">{items.length}</span>
            </button>
          </div>
          {tops.map((top) => (
            <div key={top.id}>
              {treeButton(top, 0)}
              {editingId === top.id
                ? draftRow(() => renameFolder.mutate({ id: top.id, name: draft.trim() }), "新名")
                : null}
              {subsOf(top.id).map((sub) => (
                <div key={sub.id}>
                  {treeButton(sub, 1)}
                  {editingId === sub.id
                    ? draftRow(() => renameFolder.mutate({ id: sub.id, name: draft.trim() }), "新名")
                    : null}
                </div>
              ))}
              {addingUnder === top.id
                ? draftRow(
                    () => createFolder.mutate({ parentId: top.id, name: draft.trim() }),
                    `喺${top.name}下面加地區名`,
                  )
                : null}
            </div>
          ))}
        </nav>

        <div className={compact ? "visible-scroll min-h-0 min-w-0 flex-1 overflow-y-auto pr-1" : "min-w-0 flex-1"}>
          {visible.length === 0 ? (
            <p className={cn("rounded-[var(--radius-sm)] border border-border text-muted", compact ? "p-2 text-xs" : "p-4 text-sm")}>
              {needle
                ? `搵唔到「${search.trim()}」嘅場景。`
                : items.length === 0 ? "未有上載背景。" : "呢個資料夾仲係空嘅。"}
            </p>
          ) : (
            <div className={compact ? "grid gap-1 [grid-template-columns:repeat(auto-fill,minmax(86px,1fr))]" : "grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5"}>
              {visible.map((item) => (
                <div
                  key={item.key}
                  className={cn(
                    "overflow-hidden rounded-[var(--radius-sm)] border",
                    selectedSrc === item.src ? "border-2 border-fg" : "border-border",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onPick(item)}
                    aria-label={`${pickVerb}：${item.label}`}
                    title={compact ? `${item.label} · ${folderPathName(folders, item.folderId)}` : undefined}
                    className={cn("block w-full text-left focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none", compact && "team-compact")}
                  >
                    <img src={item.src} alt="" className="aspect-video w-full object-cover" />
                    <span className={cn("block truncate", compact ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-1 text-xs")}>
                      {item.label}
                      {selectedSrc === item.src ? " · 揀咗" : ""}
                    </span>
                    {compact ? null : (
                      <span className="block truncate px-2 pb-1 text-[11px] text-muted">
                        {folderPathName(folders, item.folderId)}
                      </span>
                    )}
                  </button>
                  {extraAction ? extraAction(item) : null}
                  {manage ? (
                    <select
                      aria-label={`搬「${item.label}」去資料夾`}
                      className={cn("w-full border-t border-border bg-bg px-1.5 text-fg", compact ? "team-compact h-7 text-[11px]" : "h-9 text-xs")}
                      value={item.folderId}
                      onChange={(event) =>
                        assign.mutate({ sceneKey: item.key, folderId: event.target.value })
                      }
                    >
                      {tops.map((top) => (
                        <optgroup key={top.id} label={top.name}>
                          <option value={top.id}>{top.name}（頂層）</option>
                          {subsOf(top.id).map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
