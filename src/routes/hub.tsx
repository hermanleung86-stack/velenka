import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive, ArrowLeft, Award, BookOpen, Briefcase, CalendarDays, ChevronDown, ChevronRight,
  CircleUserRound, DatabaseBackup, Ghost, Gift, Hammer, Heart, Home, Image,
  Layers, LayoutDashboard, Leaf, Lock, LockOpen, Map, MessagesSquare, Monitor, Palette, Play, ScrollText, Search, SquareArrowOutUpRight, Trash2,
  Settings, Shirt, ShoppingBag, Sparkles, TrendingUp, Users, VenetianMask,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { JobBar, useJobProgress } from "@/components/job-bar";
import { SheetLoading } from "@/components/sheet-loading";
import {
  getHubFn,
  refreshHubFromSheetFn,
  refreshHubPortraitsFn,
  setStoryUnlockFn,
  wipeHubLibraryFn,
  deleteHubCharacterFn,
} from "@/lib/sheet/server";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { writeHubDataToSheet, writeHubPortraitsToSheet } from "@/lib/sheet/hub-push";
import { clearImportedLocalState } from "@/lib/sheet/overlay";
import { searchHubPages } from "@/lib/hub-search";
import type { HubView } from "@/lib/sheet/hub";
import { StickyPortrait } from "@/components/sticky-portrait";
import { AdminScreen } from "@/components/admin-lock";
import { SettingsPanel } from "@/components/settings-panel";
import { MissionBoard } from "@/components/mission-board";
import { PartyDesk } from "@/components/party-desk";
import { IntelBoard } from "@/components/intel-board";
import { JumpScareDesk } from "@/components/jump-scare";
import { PortraitDesk } from "@/components/portrait-desk";
import { BackdropDesk } from "@/components/backdrop-desk";
import { NpcBoard } from "@/components/npc-board";
import { RelationDesk } from "@/components/relation-desk";
import { StartDesk } from "@/components/start-desk";
import { CharacterDraftDesk } from "@/components/character-draft-desk";
import { GraveDesk } from "@/components/grave-desk";
import { StageDesk } from "@/components/stage-desk";
import { JobsDesk } from "@/components/jobs-desk";
import { CatalogDesk } from "@/components/catalog-desk";
import { WardrobeDesk } from "@/components/wardrobe-desk";
import { GmCharacterDetail } from "@/components/gm-character-detail";
import { AccountDesk, PlayerDesk } from "@/components/player-desk";
import { SpellDesk } from "@/components/spell-desk";
import { ColorDesk } from "@/components/color-desk";
import { TitleDesk } from "@/components/title-desk";
import { GachaDesk } from "@/components/gacha-desk";
import { HpDesk } from "@/components/hp-desk";
import { StressDesk } from "@/components/stress-desk";
import { StratumDesk } from "@/components/stratum-desk";
import { TraitDesk } from "@/components/trait-desk";
import { MapDesk } from "@/components/map-desk";
import { FoldSection, GraveBin, SectionGraveProvider } from "@/components/fold-section";
import { BackupDesk } from "@/components/backup-desk";
import { AuditDesk, KaidanDesk, SessionsDesk, TeamDesk } from "@/components/admin-desks";
import { adminOverviewFn } from "@/lib/sheet/admin-desks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hub")({
  loader: () => getHubFn(),
  pendingMs: 0,
  pendingComponent: () => (
    <SheetLoading title="正在開啟中繼站" />
  ),
  component: HubPage,
});

type Desk = "home" | "teams" | "sessions" | "kaidan" | "audit" | "backup" | "stage" | "portraits" | "backdrops" | "wardrobe" | "jobs" | "crafting" | "shopping" | "players" | "accounts" | "library" | "grave" | "draft" | "party" | "start" | "intel" | "missions" | "flow" | "scare" | "npcs" | "bonds" | "spells" | "colors" | "titles" | "strata" | "traits" | "hp" | "stress" | "gacha" | "map";

type DeskEntry = { id: Desk; label: string; desc: string };
type DeskGroup = { id: string; label: string; desks: DeskEntry[] };

const GROUPS: DeskGroup[] = [
  {
    id: "session",
    label: "開局", // 只放隊伍／場景；組隊／驚嚇／模組／開始遊戲／血量／壓力已移除入口（code 同後端保留）
    desks: [
      { id: "teams", label: "隊伍", desc: "輸入號碼睇隊伍、開始模組" },
      // 驚嚇／組隊已移除入口（GM 指示）：JumpScareDesk／PartyDesk code 同後端保留，要恢復加返呢度同 HUB_DESKS。
      // 戰場暫時移除（GM 指示）：IntelBoard code 同資料保留，要恢復加返呢行同 HUB_DESKS 嘅 "intel"。
      { id: "stage", label: "場景", desc: "電視畫面同地點圖" },
    ],
  },
  {
    id: "characters",
    label: "角色",
    desks: [
      { id: "library", label: "角色庫", desc: "全部角色、角色圖" },
      { id: "grave", label: "墓園", desc: "已故市民名單" },
      // 角色圖已合併入角色庫同一頁（GM 指示）：PortraitDesk 喺 library 頁下面，冇獨立入口。
      { id: "backdrops", label: "背景", desc: "角色卡背景圖" },
      { id: "wardrobe", label: "更衣室", desc: "上架／下架、背景地區" },
      // 角色創作已移除（GM 指示）：CharacterDraftDesk code 同資料保留，冇入口。
      { id: "accounts", label: "帳號", desc: "玩家帳號、開舊玩家、重設密碼" },
      { id: "npcs", label: "NPC", desc: "分類、搜尋、名冊同禮物" },
      // 關係已移除入口（GM 指示 2026-12-30）：RelationDesk code 同後端保留，要恢復加返呢行同 HUB_DESKS 嘅 "bonds"。
    ],
  },
  // 世界／系統大類已移除入口（GM 指示 2026-12-30）：地圖／術法／階層／特性／稱號／抽獎／怪談審批
  // 同場次報名／升級（工作／製作／購物）／顏色／備份／操作紀錄，導航、搜尋、上次開啟還原全部冇入口；
  // 各 desk code、render 分支同後端資料保留，要恢復加返呢兩個 group 同 HUB_DESKS 嘅 id。
  // 注意：帳號喺「角色」大類，唔受影響；場次報名、備份、怪談審批而家後臺冇入口。
];

// 後臺導覽 icon + 文字標籤（GM 指示「容易看一點」）：大字、高對比、行距緊湊，唔使估 icon。
const DESK_ICONS: Partial<Record<Desk, LucideIcon>> = {
  home: LayoutDashboard, teams: Users, stage: Monitor, library: BookOpen, grave: Ghost,
  backdrops: Image, wardrobe: Shirt, accounts: CircleUserRound, npcs: VenetianMask,
  bonds: Heart, map: Map, spells: Sparkles, strata: Layers, traits: Leaf, titles: Award,
  gacha: Gift, kaidan: MessagesSquare, sessions: CalendarDays, players: TrendingUp,
  colors: Palette, backup: DatabaseBackup, audit: ScrollText,
  jobs: Briefcase, crafting: Hammer, shopping: ShoppingBag,
};
const GROUP_ICONS: Record<string, LucideIcon> = {
  session: Play, characters: Users,
};

// 升級分頁（工作／製作／購物／升級）屬已移除嘅「系統」大類，code 保留但冇入口。
const UPGRADE_DESKS = new Set<Desk>(["jobs", "crafting", "shopping", "players"]);

function groupOfDesk(desk: Desk): DeskGroup {
  return GROUPS.find((group) => group.desks.some((entry) => entry.id === desk)) ?? GROUPS[0]!;
}

function deskLabel(desk: Desk): string {
  if (desk === "home") return "總覽";
  if (desk === "missions") return "模組";
  for (const group of GROUPS) {
    const hit = group.desks.find((entry) => entry.id === desk);
    if (hit) return hit.label;
  }
  return "升級";
}

function HubPage() {
  const initial = Route.useLoaderData();
  return (
    <AdminScreen title="GM 房間">
      <HubDesk initial={initial} />
    </AdminScreen>
  );
}

const HUB_DESK_KEY = "velenka-hub-desk";
const HUB_GROUPS_KEY = "velenka-hub-groups-collapsed";
// 只列有入口嘅櫃檯：搜尋結果同上次開啟還原都靠呢個 set 過濾，
// 世界／系統／關係嘅 desk id 唔喺度，搜唔到、還原唔到（舊 localStorage 存住都會跌返總覽）。
const HUB_DESKS = new Set<Desk>([
  "home", "teams", "stage",
  "library", "grave", "backdrops", "wardrobe", "accounts", "npcs",
]);

function HubDesk({ initial }: { initial: HubView }) {
  const queryClient = useQueryClient();
  const [desk, setDesk] = useState<Desk>("teams"); // 後臺一入直接隊伍房間（GM 指示）
  const [detailTabId, setDetailTabId] = useState<string | null>(null);
  const [libraryFind, setLibraryFind] = useState("");
  const deskHistory = useRef<Desk[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const goDesk = (next: Desk, reveal = false) => {
    if (reveal && next !== "home") {
      const owner = groupOfDesk(next);
      setCollapsedGroups((prev) => (prev[owner.id] ? { ...prev, [owner.id]: false } : prev));
    }
    setDesk((prev) => {
      if (prev !== next) deskHistory.current = [...deskHistory.current.slice(-19), prev];
      return next;
    });
  };
  const toggleGroup = (id: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  const goBackDesk = () => {
    const prev = deskHistory.current.pop();
    if (prev) setDesk(prev);
    else if (desk !== "teams") setDesk("teams");
    else window.history.back();
  };
  const skipDeskWrite = useRef(true);
  const [settings, setSettings] = useState(false);
  const [find, setFind] = useState("");
  const findRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        findRef.current?.focus();
        findRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // 唔還原上次櫃檯：每次入後臺都直接隊伍房間。
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(HUB_GROUPS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        setCollapsedGroups({
          session: parsed.session === true,
          characters: parsed.characters === true,
        });
      }
    } catch { /* keep defaults: 全部展開 */ }
  }, []);
  const skipGroupsWrite = useRef(true);
  useEffect(() => {
    if (skipGroupsWrite.current) { skipGroupsWrite.current = false; return; }
    window.localStorage.setItem(HUB_GROUPS_KEY, JSON.stringify(collapsedGroups));
  }, [collapsedGroups]);
  useEffect(() => {
    if (skipDeskWrite.current) {
      skipDeskWrite.current = false;
      return;
    }
    if (HUB_DESKS.has(desk)) window.localStorage.setItem(HUB_DESK_KEY, desk);
  }, [desk]);
  const hub = useQuery({
    queryKey: ["hub"],
    queryFn: () => getHubFn(),
    initialData: initial,
    placeholderData: (prev) => prev ?? initial,
    refetchInterval: 8_000,
  });
  const overview = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => adminOverviewFn({ data: { clerkPin: ADMIN_PIN } }),
    refetchInterval: 15_000,
  });
  const data = hub.data ?? initial;
  const group = groupOfDesk(desk);
  const deskHits = useMemo(() => {
    const needle = find.trim().toLowerCase();
    if (!needle) return [];
    return GROUPS.flatMap((item) =>
      item.desks
        .filter((entry) => entry.label.includes(needle) || entry.desc.includes(needle))
        .map((entry) => ({ group: item.label, ...entry })),
    );
  }, [find]);
  const cast = data.cards.map((card) => ({ tabId: card.tabId, name: card.name }));
  const found = useMemo(
    () =>
      searchHubPages(find, [
        { id: "library", text: data.cards.map((card) => `${card.name} ${card.tabId}`).join("\n") },
      ]),
    [data.cards, find],
  );
  // 已移除入口嘅櫃檯（世界／系統／關係等）唔出搜尋結果，連「找不到」判斷都用過濾後清單。
  const visibleFound = found.filter(
    (hit) => (HUB_DESKS.has(hit.id as Desk) || hit.id === "portraits") && !deskHits.some((deskHit) => deskHit.id === hit.id),
  );

  const refresh = useMutation({
    mutationFn: () => refreshHubFromSheetFn(),
    onSuccess: (next) => {
      clearImportedLocalState(next.imported);
      queryClient.setQueryData(["hub"], next);
      queryClient.removeQueries({ queryKey: ["character"] });
      queryClient.removeQueries({ queryKey: ["party-live"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      if (next.scriptStale) {
        toast.error("隱藏分頁還沒灌入");
      }
      toast.success(
        next.hidden
          ? `已灌入角色資料，包含 ${next.hidden} 個隱藏分頁。頭像未改`
          : "已灌入角色資料，頭像未改",
      );
    },
    onError: () => toast.error("灌入資料失敗"),
  });

  const refreshPortraits = useMutation({
    mutationFn: () => refreshHubPortraitsFn(),
    onSuccess: (next) => {
      queryClient.setQueryData(["hub"], next);
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      if (next.saved === 0) toast.error("沒抓到頭像");
      else toast.success(`已把 ${next.saved} 張頭像寫進角色卡`);
    },
    onError: () => toast.error("灌入頭像失敗"),
  });

  const wipe = useMutation({
    mutationFn: () => wipeHubLibraryFn(),
    onSuccess: (next) => {
      queryClient.setQueryData(["hub"], next);
      queryClient.removeQueries({ queryKey: ["character"] });
      queryClient.removeQueries({ queryKey: ["party-live"] });
      queryClient.removeQueries({ queryKey: ["roster"] });
      toast.success("已清理全部角色檔");
    },
    onError: () => toast.error("清理失敗"),
  });

  const dropCard = useMutation({
    mutationFn: (id: string) => deleteHubCharacterFn({ data: { id, clerkPin: ADMIN_PIN } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["hub"], next);
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      toast.success("已刪除角色");
    },
    onError: () => toast.error("沒有刪除"),
  });

  const story = useMutation({
    mutationFn: (input: { id: string; unlocked: boolean }) => setStoryUnlockFn({ data: input }),
    onSuccess: (result, input) => {
      queryClient.setQueryData(["hub"], (current: HubView | undefined) =>
        current
          ? {
              ...current,
              cards: current.cards.map((card) =>
                card.tabId === input.id ? { ...card, storyUnlocked: result.unlocked } : card,
              ),
            }
          : current,
      );
      void queryClient.invalidateQueries({ queryKey: ["character", input.id] });
      toast.success(result.unlocked ? "已解鎖故事發展" : "已鎖上故事發展");
    },
    onError: () => toast.error("沒有改到"),
  });

  const push = useMutation({
    mutationFn: () => writeHubDataToSheet(),
    onSuccess: (result) => {
      if (result.skipped) {
        toast.success("資料已與 Sheet 一致");
        return;
      }
      if (result.wrote === 0) toast.error(
        result.error === "LOGIN"
          ? "寫回失敗"
          : "寫回資料失敗",
      );
      else if (result.wrote < result.total) {
        toast.success(`已寫回 ${result.wrote} / ${result.total} 份角色資料`);
      } else {
        toast.success(`已寫回 ${result.wrote} 份角色資料到 Sheet`);
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error && err.message === "MISSING"
        ? "還沒接通 Apps Script"
        : "寫回資料失敗");
    },
  });

  const pushPortraits = useMutation({
    mutationFn: () => writeHubPortraitsToSheet(),
    onSuccess: (result) => {
      if (result.skipped) {
        toast.success("沒有可寫回的頭像");
        return;
      }
      if (result.wrote === 0) toast.error("寫回頭像失敗");
      else if (result.wrote < result.total) {
        toast.success(`已寫回 ${result.wrote} / ${result.total} 張頭像`);
      } else {
        toast.success(`已寫回 ${result.wrote} 張頭像到 Sheet`);
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error && err.message === "MISSING"
        ? "還沒接通 Apps Script"
        : "寫回頭像失敗");
    },
  });

  const syncLabel = refresh.isPending
    ? "灌入資料"
    : refreshPortraits.isPending
      ? "灌入頭像"
      : push.isPending
        ? "寫回資料"
        : pushPortraits.isPending
          ? "寫回頭像"
          : wipe.isPending
            ? "清理檔案"
            : "";
  const syncProgress = useJobProgress(Boolean(syncLabel));

  const nightArchive = {
    "--app-bg": "#0d1512",
    "--app-surface": "#14201b",
    "--app-elevated": "#1d2c25",
    "--app-fg": "#ece3cf",
    "--app-muted": "#b3a888",
    "--app-subtle": "#8a8065",
    "--app-accent": "#7a2230",
    "--app-accent-fg": "#f3e9d2",
    "--app-hp": "#d46a5e",
    "--app-energy": "#5fbfa8",
    "--app-stress": "#d9a84e",
    background: "linear-gradient(180deg,#0a120f 0%,#101c17 55%,#0d1512 100%)",
    color: "#ece3cf",
    minHeight: "100dvh",
  } as CSSProperties;

  const navButton = (active: boolean) =>
    cn(
      "relative flex min-h-11 items-center justify-start gap-2.5 rounded-[var(--radius-sm)] px-3 text-[15px] font-medium leading-none transition-colors focus-visible:ring-2 focus-visible:ring-fg/60 focus-visible:outline-none",
      active
        ? "bg-accent text-white shadow-[inset_3px_0_0_#f0d9a0]"
        : "text-fg hover:bg-elevated",
    );

  return (
    <div style={nightArchive}>
    <main className="gm-admin min-h-dvh bg-[linear-gradient(160deg,#06231a,#03120d)] mx-auto w-full max-w-[1760px] px-2 pb-20 pt-1 sm:px-3 lg:px-3 lg:pb-3 lg:pt-1.5">
      <header className="flex items-start gap-2">
        <button
          type="button"
          onClick={goBackDesk}
          aria-label="返回上一頁"
          title="返回上一頁"
          className="flex size-11 lg:size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-border text-fg transition-colors hover:bg-elevated focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </button>
        <div className="flex min-w-0 flex-1 items-baseline gap-2 overflow-hidden">
          <h1 className="shrink-0 font-serif text-lg leading-tight tracking-tight">GM 房間</h1>
          <p className="min-w-0 truncate text-[13px] leading-snug text-muted">
            {desk === "home" ? "總覽" : `${group.label} · ${deskLabel(desk)}`}
          </p>
        </div>
        <a
          href="/hall/index.html"
          aria-label="返回大堂"
          title="返回大堂"
          className="flex size-11 lg:size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-border text-fg transition-colors hover:bg-elevated focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
        >
          <Home className="size-4" aria-hidden />
        </a>
        <button
          type="button"
          aria-label="設定"
          title="設定"
          onClick={() => setSettings(true)}
          className="flex size-11 lg:size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-fg hover:bg-elevated"
        >
          <Settings className="size-5" aria-hidden />
        </button>
      </header>

      <label className="sticky top-0 z-20 mt-0.5 block bg-[var(--app-bg,#171310)]/95 py-0 backdrop-blur lg:max-w-xl">
        <span className="sr-only">搜尋櫃檯</span>
        <input
          ref={findRef}
          value={find}
          onChange={(event) => setFind(event.target.value)}
          placeholder="搜尋櫃檯"
          className="h-11 lg:h-8 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-3 text-sm outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30 lg:text-sm"
        />
      </label>
      {find.trim() ? (
        <ul className="mt-2 overflow-hidden rounded-[var(--radius-sm)] border border-border bg-surface lg:max-w-2xl">
          {deskHits.length === 0 && visibleFound.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted">找不到這個櫃檯。</li>
          ) : null}
          {deskHits.map((hit) => (
            <li key={hit.id} className="border-t border-border first:border-t-0">
              <button
                type="button"
                onClick={() => {
                  goDesk(hit.id, true);
                  setFind("");
                }}
                className="flex min-h-11 lg:min-h-9 lg:h-9 w-full items-baseline gap-3 px-3 py-2 text-left transition-colors hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
              >
                <span className="shrink-0 font-serif text-sm">{hit.group} · {hit.label}</span>
                <span className="min-w-0 flex-1" />
                <span className="shrink-0 text-xs text-subtle">打開 ›</span>
              </button>
            </li>
          ))}
          {visibleFound.map((hit) => (
            <li key={hit.id} className="border-t border-border first:border-t-0">
              <button
                type="button"
                onClick={() => {
                  goDesk(hit.id === "portraits" ? "library" : (hit.id as Desk), true);
                  setFind("");
                }}
                className="flex min-h-11 lg:min-h-9 lg:h-9 w-full items-baseline gap-3 px-3 py-2 text-left transition-colors hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
              >
                <span className="shrink-0 font-serif text-sm">{hit.group ? `${hit.group} · ${hit.label}` : hit.label}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted">{hit.snippet}</span>
                <span className="shrink-0 text-xs text-subtle">打開 ›</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-1 lg:grid lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-3">
        <aside className="hidden lg:block">
          <nav aria-label="後臺分組" className="sticky top-11 max-h-[calc(100dvh-3rem)] space-y-1 overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-surface/70 p-1.5">
            <button type="button" onClick={() => goDesk("home")} aria-label="總覽" title="總覽" aria-current={desk === "home" ? "page" : undefined} className={cn(navButton(desk === "home"), "w-full")}>
              <LayoutDashboard className="size-5 shrink-0" aria-hidden />
              <span>總覽</span>
            </button>
            {GROUPS.map((item) => (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => toggleGroup(item.id)}
                  aria-expanded={!collapsedGroups[item.id]}
                  aria-label={`${item.label}${collapsedGroups[item.id] ? "展開" : "收起"}`}
                  title={`${item.label}${collapsedGroups[item.id] ? "展開" : "收起"}`}
                  className="relative mt-2 flex h-10 w-full items-center gap-2 rounded-[var(--radius-sm)] bg-elevated px-3 text-[15px] font-bold tracking-wide text-[#f0d9a0] transition-colors hover:brightness-125 focus-visible:ring-2 focus-visible:ring-fg/60 focus-visible:outline-none"
                >
                  {(() => { const GroupIcon = GROUP_ICONS[item.id] ?? Archive; return <GroupIcon className="size-5 shrink-0" aria-hidden />; })()}
                  <span className="flex-1 text-left">{item.label}</span>
                  <span className="text-xs font-medium text-fg/70">{item.desks.length}</span>
                  {collapsedGroups[item.id] ? <ChevronRight className="size-4 shrink-0" aria-hidden /> : <ChevronDown className="size-4 shrink-0" aria-hidden />}
                </button>
                {!collapsedGroups[item.id] ? (
                <div className="mt-1 space-y-1">
                  {item.desks.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => goDesk(entry.id)}
                      aria-label={entry.label}
                      title={entry.label}
                      aria-current={desk === entry.id ? "page" : undefined}
                      className={cn(navButton(desk === entry.id || (entry.id === "players" && UPGRADE_DESKS.has(desk))), "w-full")}
                    >
                      {(() => { const DeskIcon = DESK_ICONS[entry.id] ?? Archive; return <DeskIcon className="size-5 shrink-0" aria-hidden />; })()}
                      <span>{entry.label}</span>
                    </button>
                  ))}
                </div>
                ) : null}
              </div>
            ))}
          </nav>
        </aside>

        <div className="min-w-0">
          {desk !== "home" ? (
            <div className="-mx-4 overflow-x-auto px-4 lg:hidden">
              <div className="flex min-w-max gap-1">
                {group.desks.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => goDesk(entry.id)}
                    aria-label={entry.label}
                    title={entry.label}
                    aria-current={desk === entry.id ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-border px-3.5 text-[15px] font-medium",
                      desk === entry.id || (entry.id === "players" && UPGRADE_DESKS.has(desk))
                        ? "bg-accent text-white"
                        : "bg-elevated text-fg",
                    )}
                  >
                    {(() => { const DeskIcon = DESK_ICONS[entry.id] ?? Archive; return <DeskIcon className="size-5 shrink-0" aria-hidden />; })()}
                    <span>{entry.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {syncLabel ? (
            <div className="mt-4">
              <JobBar label={syncLabel} value={syncProgress} />
            </div>
          ) : null}

      <SectionGraveProvider>
      {UPGRADE_DESKS.has(desk) ? (
        <div className="mt-1 flex gap-1 overflow-x-auto">
          {(
            [
              ["jobs", "工作"],
              ["crafting", "製作"],
              ["shopping", "購物"],
              ["players", "升級"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => goDesk(id)}
              aria-label={label}
              title={label}
              aria-current={desk === id ? "page" : undefined}
              className={cn(
                "flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3.5 text-[15px] font-medium",
                desk === id ? "bg-accent text-white" : "bg-elevated text-fg",
              )}
            >
              {(() => { const DeskIcon = DESK_ICONS[id] ?? Archive; return <DeskIcon className="size-5 shrink-0" aria-hidden />; })()}
              <span>{label}</span>
            </button>
          ))}
        </div>
      ) : null}
      {desk === "home" ? (
        <div className="mt-1 space-y-3">
          <section className="rounded-[var(--radius-sm)] border border-border bg-surface p-3">
            <h2 className="font-serif text-lg">今場 session</h2>
            {overview.isError ? (
              <p className="mt-2 text-sm text-muted">
                狀態載入失敗。
                <button type="button" onClick={() => void overview.refetch()} className="ml-2 underline underline-offset-2 hover:text-fg">
                  再試一次
                </button>
              </p>
            ) : null}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => goDesk("teams")}
                className="min-w-0 rounded-[var(--radius-sm)] border border-border p-3 text-left transition-colors hover:border-fg/50 hover:bg-elevated focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
              >
                <span className="flex items-center justify-between gap-2 text-xs tracking-widest text-subtle">
                  當前模組 <span aria-hidden>›</span>
                </span>
                <span className="mt-1 block break-words font-serif text-xl">
                  {overview.data ? (overview.data.currentModule || "未設定") : "…"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => goDesk("teams")}
                className="min-w-0 rounded-[var(--radius-sm)] border border-border p-3 text-left transition-colors hover:border-fg/50 hover:bg-elevated focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
              >
                <span className="flex items-center justify-between gap-2 text-xs tracking-widest text-subtle">
                  進行中隊伍 <span aria-hidden>›</span>
                </span>
                <span className="mt-1 block text-sm leading-relaxed">
                  {!overview.data ? (
                    "…"
                  ) : overview.data.activeTeams.length === 0 ? (
                    <span className="text-muted">未有隊伍進行中</span>
                  ) : (
                    overview.data.activeTeams.map((team) => (
                      <span key={team.code} className="block break-words">
                        <span className="font-serif text-base">{team.code}</span>
                        {team.name ? ` ${team.name}` : ""}
                        <span className="text-muted">
                          {" "}· {team.members} 人{team.missionTitle ? ` · ${team.missionTitle}` : ""}
                        </span>
                      </span>
                    ))
                  )}
                </span>
              </button>
            </div>
          </section>
        </div>
      ) : desk === "teams" ? (
        <TeamDesk cards={data.cards} />
      ) : desk === "sessions" ? (
        <SessionsDesk />
      ) : desk === "kaidan" ? (
        <KaidanDesk />
      ) : desk === "audit" ? (
        <AuditDesk />
      ) : desk === "backup" ? (
        <BackupDesk />
      ) : desk === "draft" ? (
        <CharacterDraftDesk />
      ) : desk === "grave" ? (
        <GraveDesk cards={data.cards} />
      ) : desk === "party" ? (
        <PartyDesk />
      ) : desk === "start" ? (
        <StartDesk onOpenDesk={(desk) => goDesk(desk)} />
      ) : desk === "intel" ? (
        <div className="mt-2">
          <IntelBoard />
        </div>
      ) : desk === "missions" ? (
        <MissionBoard cast={cast} onOpenDesk={(desk) => goDesk(desk)} />
      ) : desk === "scare" ? (
        <JumpScareDesk cards={data.cards} onOpenDesk={(desk) => goDesk(desk)} />
      ) : desk === "npcs" ? (
        <NpcBoard />
      ) : desk === "bonds" ? (
        <RelationDesk />
      ) : desk === "backdrops" ? (
        <BackdropDesk />
      ) : desk === "wardrobe" ? (
        <WardrobeDesk />
      ) : desk === "jobs" ? (
        <JobsDesk />
      ) : desk === "crafting" ? (
        <CatalogDesk kind="craft" />
      ) : desk === "shopping" ? (
        <CatalogDesk kind="shop" />
      ) : desk === "players" ? (
        <PlayerDesk />
      ) : desk === "accounts" ? (
        <AccountDesk />
      ) : desk === "spells" ? (
        <SpellDesk />
      ) : desk === "colors" ? (
        <ColorDesk />
      ) : desk === "titles" ? (
        <TitleDesk />
      ) : desk === "gacha" ? (
        <GachaDesk />
      ) : desk === "strata" ? (
        <StratumDesk />
      ) : desk === "traits" ? (
        <TraitDesk />
      ) : desk === "hp" ? (
        <HpDesk />
      ) : desk === "stress" ? (
        <StressDesk />
      ) : desk === "stage" ? (
        <StageDesk cards={data.cards} />
      ) : desk === "map" ? (
        <MapDesk />
      ) : desk === "library" && detailTabId ? (
        <div className="mt-1">
          <button type="button" onClick={() => setDetailTabId(null)} className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm hover:opacity-85">← 返回角色庫</button>
          <GmCharacterDetail key={`detail-${detailTabId}`} tabId={detailTabId} onClose={() => setDetailTabId(null)} />
        </div>
      ) : desk === "library" ? (
        <div className="mt-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-lg leading-none">角色庫</h2>
            <span className="text-xs tabular-nums text-muted">{data.count} 份{data.playAt ? ` · ${formatClock(data.playAt)} 更新` : ""}</span>
            <label className="relative ml-auto w-full min-w-44 sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <input value={libraryFind} onChange={(e) => setLibraryFind(e.target.value)} placeholder="搜尋角色" aria-label="搜尋角色" className="h-9 w-full rounded-[var(--radius-sm)] border border-border bg-surface pr-3 pl-8 text-sm outline-none placeholder:text-subtle focus:border-fg/50" />
            </label>
          </div>
          {data.cards.length === 0 ? (
            <div className="mt-2 rounded-[var(--radius-sm)] border border-dashed border-border p-4">
              <p className="text-sm text-muted">角色庫是空的。</p>
              <a href="/hall/index.html" className="mt-3 inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-accent px-4 text-sm text-accent-fg hover:opacity-85">去大堂建立角色 ›</a>
            </div>
          ) : (
            <div className="mt-2">
              <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-7 xl:grid-cols-8">
                {data.cards.filter((card) => !libraryFind.trim() || `${card.name} ${card.tabId}`.toLowerCase().includes(libraryFind.trim().toLowerCase())).map((card) => (
                  <li key={card.tabId} className={`group relative overflow-hidden rounded-[var(--radius-sm)] border bg-surface ${detailTabId === card.tabId ? "border-fg ring-2 ring-fg/60" : "border-border"}`}>
                    <button type="button" aria-pressed={detailTabId === card.tabId} title={card.name} onClick={() => setDetailTabId(card.tabId)} className="block w-full text-left focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none">
                      <span className="relative block aspect-[3/4] overflow-hidden bg-elevated">
                        <StickyPortrait id={card.tabId} src={card.portrait} alt="" fallback={card.name} className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.03]" />
                        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2 pt-7 pb-1.5 text-white">
                          <span className="block truncate font-serif text-sm leading-tight">{card.name}</span>
                          <span className="mt-0.5 block truncate text-[11px] tabular-nums text-white/80">命 {card.hp.current}/{card.hp.max} · 能 {card.energy.current}/{card.energy.max} · 壓 {card.stress.current}/{card.stress.max}</span>
                        </span>
                      </span>
                    </button>
                    <span className="absolute top-1 right-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 max-lg:opacity-100">
                      <Link to="/c/$id" params={{ id: card.tabId }} title="角色卡" aria-label={`${card.name} 角色卡`} className="flex size-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur hover:bg-black/85"><SquareArrowOutUpRight className="size-4" aria-hidden /></Link>
                      <button type="button" title={card.storyUnlocked ? "鎖定故事" : "解鎖故事"} aria-label={`${card.name} ${card.storyUnlocked ? "鎖定故事" : "解鎖故事"}`} onClick={() => story.mutate({ id: card.tabId, unlocked: !card.storyUnlocked })} className="flex size-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur hover:bg-black/85">{card.storyUnlocked ? <LockOpen className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}</button>
                      <button type="button" title="刪除" aria-label={`刪除 ${card.name}`} onClick={() => { if (window.confirm(`刪除 ${card.name || card.tabId}？刪了不能復原。`)) dropCard.mutate(card.tabId); }} className="flex size-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur hover:bg-red-900/90"><Trash2 className="size-4" aria-hidden /></button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <PortraitDesk cards={data.cards} />
        </div>
      ) : null}
      {desk !== "home" ? <GraveBin /> : null}
      </SectionGraveProvider>
        </div>
      </div>

      <nav
        aria-label="後臺分組"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-3">
          <button
            type="button"
            onClick={() => goDesk("home")}
            aria-label="總覽"
            title="總覽"
            aria-current={desk === "home" ? "page" : undefined}
            className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-[13px] font-semibold", desk === "home" ? "bg-elevated text-[#f0d9a0] shadow-[inset_0_3px_0_#f0d9a0]" : "text-fg")}
          >
            <LayoutDashboard className="size-6" aria-hidden />
            <span>總覽</span>
          </button>
          {GROUPS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (group.id !== item.id || desk === "home") goDesk(item.desks[0]!.id);
              }}
              aria-label={item.label}
              title={item.label}
              className={cn(
                "relative flex min-h-16 flex-col items-center justify-center gap-1 text-[13px] font-semibold",
                desk !== "home" && group.id === item.id ? "bg-elevated text-[#f0d9a0] shadow-[inset_0_3px_0_#f0d9a0]" : "text-fg",
              )}
            >
              {(() => { const GroupIcon = GROUP_ICONS[item.id] ?? Archive; return <GroupIcon className="size-6" aria-hidden />; })()}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
      {settings ? <SettingsPanel onClose={() => setSettings(false)} /> : null}
    </main>
    </div>
  );
}

function formatClock(at: number) {
  if (!at) return "";
  try {
    return new Date(at).toLocaleTimeString("zh-HK", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}
