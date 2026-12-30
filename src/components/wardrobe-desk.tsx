import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { useSceneLibrary } from "@/components/scene-picker";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { cardBackgroundDefaultFolder, folderPathName, wardrobeSceneKey } from "@/lib/scene-folders";
import { assignSceneFolderFn } from "@/lib/sheet/scene-folders";
import {
  bulkWardrobeFn,
  listWardrobeFn,
  setWardrobeListedFn,
  unlockKind,
  wardrobePath,
  type WardrobeCard,
} from "@/lib/sheet/wardrobe";
import { cn } from "@/lib/utils";
import { couponPriceFor, type GachaRarity } from "@/lib/gacha-coupon";
import { STARTER_ORIGINS } from "@/lib/starter-suit";

// 後臺更衣室：只管上架／下架（GM 定明唔使生成圖功能）。
// 上架先會喺玩家更衣室出現；下架只留喺後臺。背景項目另外可以揀地區資料夾，
// 同角色卡背景分組、電視場景、隊伍強制背景共用同一套分類。

const KINDS = ["全部", "表情", "髮型", "帽子", "衣服", "外套", "套裝", "鞋子", "飾物", "背景", "動作", "動態"] as const;
const STATUSES = ["全部", "上架", "下架"] as const;
const GENDERS = ["全部", "男", "女", "通用"] as const;
const RARITIES = ["全部", "N", "R", "SR", "SSR"] as const;
const HIERARCHIES = ["全部", ...STARTER_ORIGINS, "無階層"] as const;

function hierarchyOf(row: WardrobeCard): string {
  const text = `${row.name} ${row.note} ${row.unlock}`;
  return STARTER_ORIGINS.find((origin) => text.includes(origin)) ?? "無階層";
}

function unlockLabel(row: WardrobeCard) {
  const kind = unlockKind(row.unlock);
  if (kind === "basic") return "基礎";
  if (kind === "locked") return "未解鎖";
  if (kind === "gacha") return "扭蛋";
  if (kind === "ending") return "結局";
  if (kind === "mission") return "模組後解鎖";
  return row.unlock;
}

export function WardrobeDesk() {
  const queryClient = useQueryClient();
  const rows = useQuery({ queryKey: ["wardrobe"], queryFn: () => listWardrobeFn() });
  const sceneLibrary = useSceneLibrary();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("全部");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("全部");
  const [gender, setGender] = useState<(typeof GENDERS)[number]>("全部");
  const [rarity, setRarity] = useState<(typeof RARITIES)[number]>("全部");
  const [hierarchy, setHierarchy] = useState<(typeof HIERARCHIES)[number]>("全部");
  const [zoom, setZoom] = useState<WardrobeCard | null>(null);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });

  const setListed = useMutation({
    mutationFn: (input: { id: string; listed: boolean }) =>
      setWardrobeListedFn({ data: input }),
    onSuccess: (_result, input) => {
      refresh();
      toast.success(input.listed ? "已上架" : "已下架");
    },
    onError: () => toast.error("改不到上架狀態"),
  });

  const bulk = useMutation({
    mutationFn: (input: { ids: string[]; listed: boolean }) =>
      bulkWardrobeFn({ data: input }),
    onSuccess: (_result, input) => {
      refresh();
      toast.success(input.listed ? `已上架 ${input.ids.length} 件` : `已下架 ${input.ids.length} 件`);
    },
    onError: () => toast.error("批量改不到"),
  });

  const assignFolder = useMutation({
    mutationFn: (input: { id: string; folderId: string }) =>
      assignSceneFolderFn({
        data: { clerkPin: ADMIN_PIN, sceneKey: wardrobeSceneKey(input.id), folderId: input.folderId },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["scene-library"] });
      void queryClient.invalidateQueries({ queryKey: ["scene-folders-public"] });
      toast.success("已搬去嗰個地區");
    },
    onError: () => toast.error("搬不到資料夾"),
  });

  const all = rows.data ?? [];
  const listedCount = all.filter((row) => row.listed).length;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((row) => {
      if (kind !== "全部" && row.kind !== kind) return false;
      if (status === "上架" && !row.listed) return false;
      if (status === "下架" && row.listed) return false;
      if (gender !== "全部" && row.gender !== gender) return false;
      if (rarity !== "全部" && couponPriceFor(row.id).rarity !== (rarity as GachaRarity)) return false;
      if (hierarchy !== "全部" && hierarchyOf(row) !== hierarchy) return false;
      if (q && !`${row.name} ${row.kind} ${row.gender} ${row.unlock} ${row.note} ${couponPriceFor(row.id).rarity} ${hierarchyOf(row)}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [all, search, kind, status, gender, rarity, hierarchy]);

  const kindCounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = all.filter((row) => {
      if (status === "上架" && !row.listed) return false;
      if (status === "下架" && row.listed) return false;
      if (gender !== "全部" && row.gender !== gender) return false;
      if (rarity !== "全部" && couponPriceFor(row.id).rarity !== (rarity as GachaRarity)) return false;
      if (hierarchy !== "全部" && hierarchyOf(row) !== hierarchy) return false;
      if (q && !`${row.name} ${row.kind} ${row.gender} ${row.unlock} ${row.note} ${couponPriceFor(row.id).rarity} ${hierarchyOf(row)}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const counts = new Map<string, number>([["全部", base.length]]);
    for (const row of base) counts.set(row.kind || "衣服", (counts.get(row.kind || "衣服") ?? 0) + 1);
    return counts;
  }, [all, search, status, gender, rarity, hierarchy]);

  const folderOptions = sceneLibrary.folders;
  const folderOfRow = (row: WardrobeCard) => {
    const assigned = sceneLibrary.assignments[wardrobeSceneKey(row.id)];
    if (assigned && folderOptions.some((folder) => folder.id === assigned)) return assigned;
    const fallback = cardBackgroundDefaultFolder(row.name);
    if (folderOptions.some((folder) => folder.id === fallback)) return fallback;
    const top = fallback.split("-")[0];
    return folderOptions.some((folder) => folder.id === top) ? top : "main";
  };

  const chip = (on: boolean) =>
    cn(
      "h-9 shrink-0 rounded-full border px-3 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none",
      on ? "border-fg bg-fg text-bg" : "border-border text-muted hover:text-fg",
    );

  return (
    <FoldSection title="更衣室上架" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        上架 {listedCount} 件 · 下架 {all.length - listedCount} 件
      </p>

      <label className="relative mt-4 block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="搜尋名稱／類別／稀有度／階層"
          className="h-11 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg pr-3 pl-9 text-sm outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30"
        />
      </label>

      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" aria-label="類別">
        {KINDS.map((item) => (
          <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)} className={chip(kind === item)}>
            {item === "背景" ? "背景（場景）" : item} {kindCounts.get(item) ?? 0}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {STATUSES.map((item) => (
          <button key={item} type="button" aria-pressed={status === item} onClick={() => setStatus(item)} className={chip(status === item)}>
            {item === "全部" ? "全部狀態" : item}
          </button>
        ))}
        <span className="mx-1 self-center text-border">|</span>
        {GENDERS.map((item) => (
          <button key={item} type="button" aria-pressed={gender === item} onClick={() => setGender(item)} className={chip(gender === item)}>
            {item === "全部" ? "全部性別" : item}
          </button>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5" aria-label="稀有度">
        {RARITIES.map((item) => (
          <button key={item} type="button" aria-pressed={rarity === item} onClick={() => setRarity(item)} className={chip(rarity === item)}>
            {item === "全部" ? "全部稀有度" : item}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1" aria-label="階層">
        {HIERARCHIES.map((item) => (
          <button key={item} type="button" aria-pressed={hierarchy === item} onClick={() => setHierarchy(item)} className={chip(hierarchy === item)}>
            {item === "全部" ? "全部階層" : item}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <p className="text-sm text-muted">而家顯示 {filtered.length} 件</p>
        <button
          type="button"
          disabled={bulk.isPending || filtered.length === 0}
          onClick={() => bulk.mutate({ ids: filtered.map((row) => row.id), listed: true })}
          className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg px-4 text-sm text-bg transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          顯示緊嘅全部上架
        </button>
        <button
          type="button"
          disabled={bulk.isPending || filtered.length === 0}
          onClick={() => bulk.mutate({ ids: filtered.map((row) => row.id), listed: false })}
          className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm transition-colors hover:bg-border/60 disabled:opacity-40"
        >
          顯示緊嘅全部下架
        </button>
      </div>

      {rows.isLoading ? (
        <p className="mt-4 text-sm text-muted">載入緊…</p>
      ) : filtered.length === 0 ? (
        <div className="mt-4 rounded-[var(--radius-sm)] border border-dashed border-border p-4">
          <p className="text-sm text-muted">冇符合嘅項目。</p>
          <button
            type="button"
            className="mt-3 min-h-11 lg:min-h-9 lg:h-9 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm transition-colors hover:bg-border/60"
            onClick={() => { setSearch(""); setStatus("全部"); setKind("全部"); setGender("全部"); setRarity("全部"); setHierarchy("全部"); }}
          >
            清走搜尋同篩選
          </button>
        </div>
      ) : (
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-10">
          {(kind === "全部" ? [...filtered].sort((a, b) => KINDS.indexOf((a.kind || "衣服") as (typeof KINDS)[number]) - KINDS.indexOf((b.kind || "衣服") as (typeof KINDS)[number])) : filtered).map((row, index, list) => (
            <Fragment key={row.id}>
            {kind === "全部" && (index === 0 || (list[index - 1].kind || "衣服") !== (row.kind || "衣服")) ? (
              <li className="col-span-full mt-3 flex items-baseline gap-2 border-b border-border pb-1 first:mt-0">
                <span className="text-sm font-medium">{row.kind === "背景" ? "背景（場景）" : row.kind || "衣服"}</span>
                <span className="text-xs text-muted">{kindCounts.get(row.kind || "衣服") ?? 0} 件</span>
              </li>
            ) : null}
            <li
              className={cn(
                "overflow-hidden rounded-[var(--radius-sm)] border",
                row.listed ? "border-border" : "border-dashed border-border opacity-75",
              )}
            >
              <button
                type="button"
                onClick={() => setZoom(row)}
                aria-label={`放大睇 ${row.name}`}
                className="block w-full focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
              >
                {row.src || row.ready ? (
                  <img src={row.src || wardrobePath(row.id, true, row.updatedAt)} alt={row.name} loading="lazy" className="aspect-[3/4] w-full object-cover" />
                ) : (
                  <span className="flex aspect-[3/4] w-full items-center justify-center bg-elevated text-xs text-muted">未有圖</span>
                )}
              </button>
              <div className="p-2 lg:p-1.5">
                <p className="truncate text-sm font-medium lg:text-xs" title={row.name}>{row.name || "未命名"}</p>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {row.kind} · {row.gender} · {couponPriceFor(row.id).rarity} · {hierarchyOf(row)} · {unlockLabel(row)}
                </p>
                {row.kind === "背景" ? (
                  <select
                    aria-label={`${row.name} 嘅地區資料夾`}
                    value={folderOfRow(row)}
                    disabled={assignFolder.isPending}
                    onChange={(event) => assignFolder.mutate({ id: row.id, folderId: event.target.value })}
                    className="mt-1.5 h-9 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-xs"
                  >
                    {folderOptions.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folderPathName(folderOptions, folder.id)}
                      </option>
                    ))}
                  </select>
                ) : null}
                <button
                  type="button"
                  role="switch"
                  aria-checked={row.listed}
                  aria-label={`${row.name} ${row.listed ? "下架" : "上架"}`}
                  disabled={setListed.isPending}
                  onClick={() => setListed.mutate({ id: row.id, listed: !row.listed })}
                  className={cn(
                    "mt-2 h-10 lg:h-9 w-full rounded-full px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40",
                    row.listed ? "bg-fg text-bg" : "bg-elevated text-muted hover:text-fg",
                  )}
                >
                  {row.listed ? "上架中" : "已下架"}
                </button>
              </div>
            </li>
            </Fragment>
          ))}
        </ul>
      )}

      {zoom ? (
        <div
          role="dialog"
          aria-label={zoom.name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setZoom(null)}
        >
          <button type="button" aria-label="關閉" className="absolute top-4 right-4 flex size-11 lg:size-9 items-center justify-center rounded-full bg-elevated text-fg">
            <X className="size-5" />
          </button>
          <figure className="max-h-full text-center">
            {zoom.src || zoom.ready ? (
              <img src={zoom.src || wardrobePath(zoom.id, false, zoom.updatedAt)} alt={zoom.name} className="max-h-[80vh] rounded-[var(--radius-md)] object-contain" />
            ) : (
              <p className="rounded-[var(--radius-md)] bg-elevated p-8 text-sm text-muted">未有圖</p>
            )}
            <figcaption className="mt-2 text-sm text-white">
              {zoom.name} · {zoom.listed ? "上架中" : "已下架"}
            </figcaption>
          </figure>
        </div>
      ) : null}
    </FoldSection>
  );
}
