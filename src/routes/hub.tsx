import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Download, Image, Settings, Trash2, Upload, Workflow } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { writeHubDataToSheet, writeHubPortraitsToSheet } from "@/lib/sheet/hub-push";
import { clearImportedLocalState } from "@/lib/sheet/overlay";
import { searchHubPages } from "@/lib/hub-search";
import type { HubView } from "@/lib/sheet/hub";
import { StickyPortrait } from "@/components/sticky-portrait";
import { AdminScreen } from "@/components/admin-lock";
import { SettingsPanel } from "@/components/settings-panel";
import { MissionBoard } from "@/components/mission-board";
import { MissionFlow } from "@/components/mission-flow";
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
import { CutoutQueue } from "@/components/cutout-queue";
import { StageDesk } from "@/components/stage-desk";
import { JobsDesk } from "@/components/jobs-desk";
import { CatalogDesk } from "@/components/catalog-desk";
import { WardrobeDesk } from "@/components/wardrobe-desk";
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
import { DataDownload } from "@/components/data-download";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hub")({
  loader: () => getHubFn(),
  pendingMs: 0,
  pendingComponent: () => (
    <SheetLoading title="正在開啟中繼站" detail="讀取角色中繼資料。" />
  ),
  component: HubPage,
});

type Desk = "stage" | "portraits" | "backdrops" | "wardrobe" | "jobs" | "crafting" | "shopping" | "players" | "accounts" | "library" | "grave" | "draft" | "party" | "start" | "intel" | "missions" | "flow" | "scare" | "npcs" | "bonds" | "spells" | "colors" | "titles" | "strata" | "traits" | "hp" | "stress" | "gacha" | "map";

type HubTab = {
  id: string;
  label: string;
  desk?: Desk;
  pages?: { id: Desk; label: string }[];
};

const UPGRADE_DESKS = new Set<Desk>(["jobs", "crafting", "shopping", "players"]);

const TABS: HubTab[] = [
  { id: "stage", label: "畫面", desk: "stage" },
  {
    id: "figures",
    label: "角色圖",
    pages: [
      { id: "portraits", label: "角色圖" },
      { id: "backdrops", label: "背景" },
      { id: "wardrobe", label: "更衣室" },
    ],
  },
  { id: "library", label: "角色庫", desk: "library" },
  { id: "grave", label: "墓園", desk: "grave" },
  { id: "draft", label: "角色創作", desk: "draft" },
  { id: "accounts", label: "帳號", desk: "accounts" },
  {
    id: "settings",
    label: "設定",
    pages: [
      { id: "spells", label: "術法" },
      { id: "strata", label: "階層" },
      { id: "traits", label: "特性" },
      { id: "players", label: "升級" },
    ],
  },
  { id: "colors", label: "顏色", desk: "colors" },
  { id: "titles", label: "稱號", desk: "titles" },
  { id: "gacha", label: "抽獎", desk: "gacha" },
  { id: "map", label: "地圖", desk: "map" },
  { id: "hp", label: "血量 2.0", desk: "hp" },
  { id: "stress", label: "壓力", desk: "stress" },
  {
    id: "session",
    label: "新遊戲",
    pages: [
      { id: "start", label: "開始遊戲" },
      { id: "party", label: "組隊" },
      { id: "missions", label: "任務" },
      { id: "flow", label: "流程" },
      { id: "scare", label: "驚嚇" },
      { id: "intel", label: "戰場" },
    ],
  },
  { id: "npcs", label: "NPC", desk: "npcs" },
  { id: "bonds", label: "關係", desk: "bonds" },
];

function HubPage() {
  const initial = Route.useLoaderData();
  return (
    <AdminScreen title="GM 房間">
      <HubDesk initial={initial} />
    </AdminScreen>
  );
}

const HUB_DESK_KEY = "velenka-hub-desk";
const HUB_DESKS = new Set<Desk>([
  "stage", "portraits", "backdrops", "wardrobe", "jobs", "crafting", "shopping", "players", "accounts", "library", "grave", "draft", "party", "start", "intel", "missions", "flow", "scare", "npcs", "bonds", "spells", "colors", "titles", "strata", "traits", "hp", "stress", "gacha", "map",
]);

function HubDesk({ initial }: { initial: HubView }) {
  const queryClient = useQueryClient();
  const [desk, setDesk] = useState<Desk>("library");
  const skipDeskWrite = useRef(true);
  const [settings, setSettings] = useState(false);
  const [find, setFind] = useState("");
  useEffect(() => {
    const raw = window.localStorage.getItem(HUB_DESK_KEY);
    if (raw && HUB_DESKS.has(raw as Desk)) setDesk(raw as Desk);
  }, []);
  useEffect(() => {
    if (skipDeskWrite.current) {
      skipDeskWrite.current = false;
      return;
    }
    window.localStorage.setItem(HUB_DESK_KEY, desk);
  }, [desk]);
  const hub = useQuery({
    queryKey: ["hub"],
    queryFn: () => getHubFn(),
    initialData: initial,
    placeholderData: (prev) => prev ?? initial,
    refetchInterval: 8_000,
  });
  const data = hub.data ?? initial;
  const cast = data.cards.map((card) => ({ tabId: card.tabId, name: card.name }));
  const found = useMemo(
    () =>
      searchHubPages(find, [
        { id: "library", text: data.cards.map((card) => `${card.name} ${card.tabId}`).join("\n") },
      ]),
    [data.cards, find],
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
        toast.error("隱藏分頁還沒灌入。請把設定裡的腳本全部取代後新增部署，再灌一次");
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
      if (next.saved === 0) toast.error("沒抓到頭像。請把設定裡的腳本全部取代後新增部署，再試一次");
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
      toast.success("已清理全部角色檔，可再灌入資料");
    },
    onError: () => toast.error("清理失敗"),
  });

  const dropCard = useMutation({
    mutationFn: (id: string) => deleteHubCharacterFn({ data: { id, clerkPin: "" } }),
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
        toast.success("資料已與 Sheet 一致，不用寫回");
        return;
      }
      if (result.wrote === 0) toast.error(
        result.error === "LOGIN"
          ? "寫回失敗：請到設定把存取對象改成「任何人」後新增部署"
          : "寫回資料失敗，請先在設定測試寫入",
      );
      else if (result.wrote < result.total) {
        toast.success(`已寫回 ${result.wrote} / ${result.total} 份角色資料`);
      } else {
        toast.success(`已寫回 ${result.wrote} 份角色資料到 Sheet`);
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error && err.message === "MISSING"
        ? "還沒接通 Apps Script，請先到設定測試寫入"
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
      if (result.wrote === 0) toast.error("寫回頭像失敗，請把設定裡的腳本全部取代後新增部署");
      else if (result.wrote < result.total) {
        toast.success(`已寫回 ${result.wrote} / ${result.total} 張頭像`);
      } else {
        toast.success(`已寫回 ${result.wrote} 張頭像到 Sheet`);
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error && err.message === "MISSING"
        ? "還沒接通 Apps Script，請先到設定測試寫入"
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

  return (
    <main className="px-5 pb-16 pt-6">
      <header className="flex items-start gap-2">
        <Link
          to="/"
          aria-label="返回名冊"
          className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-fg hover:bg-elevated"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="kicker">GM DESK</p>
          <h1 className="mt-2 font-serif text-3xl leading-tight tracking-tight">
            GM 房間
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            角色庫、組隊、NPC 都在這裡。上載角色圖和背景、設定第二螢幕，用最上面三個。
          </p>
        </div>
        <button
          type="button"
          aria-label="設定"
          onClick={() => setSettings(true)}
          className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-fg hover:bg-elevated"
        >
          <Settings className="size-5" />
        </button>
      </header>

      <DataDownload />

      <label className="mt-4 block">
        <span className="sr-only">搜尋後台文字</span>
        <input
          value={find}
          onChange={(event) => setFind(event.target.value)}
          placeholder="搜尋後台文字"
          className="h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
        />
      </label>
      {find.trim() ? (
        <ul className="mt-2 overflow-hidden rounded-[var(--radius-sm)] border border-border">
          {found.length === 0 ? <li className="px-3 py-2 text-sm text-muted">沒有頁面有這句。</li> : null}
          {found.map((hit) => (
            <li key={hit.id} className="border-t border-border first:border-t-0">
              <button
                type="button"
                onClick={() => {
                  setDesk(hit.id as Desk);
                  setFind("");
                }}
                className="flex w-full items-baseline gap-3 px-3 py-2 text-left"
              >
                <span className="shrink-0 font-serif text-sm">{hit.group ? `${hit.group} · ${hit.label}` : hit.label}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted">{hit.snippet}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setDesk("portraits")}
          className="h-11 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg"
        >
          上載角色圖
        </button>
        <button
          type="button"
          onClick={() => setDesk("backdrops")}
          className="h-11 rounded-[var(--radius-sm)] bg-elevated text-sm"
        >
          上載背景
        </button>
        <button
          type="button"
          onClick={() => setDesk("stage")}
          className="h-11 rounded-[var(--radius-sm)] bg-elevated text-sm"
        >
          設定顯示
        </button>
      </div>
      <CutoutQueue cards={data.cards} />

      <div className="mt-6">
      <div className="-mx-5 overflow-x-auto px-5">
        <div className="flex min-w-max gap-1 rounded-[var(--radius-sm)] border border-border p-1">
          {TABS.map((tab) => {
            const active = tab.id === "settings"
              ? Boolean(tab.pages?.some((page) => page.id === desk) || UPGRADE_DESKS.has(desk))
              : tab.pages
                ? tab.pages.some((page) => page.id === desk)
                : tab.desk === desk;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === "settings") {
                    if (!(tab.pages?.some((page) => page.id === desk) || UPGRADE_DESKS.has(desk))) setDesk("spells");
                    return;
                  }
                  if (tab.pages) {
                    if (!tab.pages.some((page) => page.id === desk)) setDesk(tab.pages[0]!.id);
                    return;
                  }
                  if (tab.desk) setDesk(tab.desk);
                }}
                className={cn(
                  "h-10 shrink-0 px-3 font-serif text-sm",
                  active ? "bg-elevated text-fg" : "text-muted",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
      {TABS.filter((tab) =>
        tab.id === "settings"
          ? Boolean(tab.pages?.some((page) => page.id === desk) || UPGRADE_DESKS.has(desk))
          : tab.pages?.some((page) => page.id === desk),
      ).map((tab) => (
        <div key={tab.id} className="mt-2 flex gap-1 overflow-x-auto">
          {tab.pages!.map((page) => {
            const on = tab.id === "settings" && page.id === "players" ? UPGRADE_DESKS.has(desk) : desk === page.id;
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => setDesk(page.id === "players" && UPGRADE_DESKS.has(desk) ? desk : page.id)}
                className={cn(
                  "h-9 shrink-0 rounded-[var(--radius-sm)] px-3 text-sm",
                  on ? "bg-fg text-bg" : "bg-elevated text-muted",
                )}
              >
                {page.label}
              </button>
            );
          })}
        </div>
      ))}
      {UPGRADE_DESKS.has(desk) ? (
        <div className="mt-2 flex gap-1 overflow-x-auto">
          {(
            [
              ["jobs", "工作"],
              ["crafting", "Crafting"],
              ["shopping", "Shopping"],
              ["players", "升級"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDesk(id)}
              className={cn(
                "h-9 shrink-0 rounded-[var(--radius-sm)] px-3 text-sm",
                desk === id ? "bg-fg text-bg" : "bg-elevated text-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <SectionGraveProvider>
      {desk === "draft" ? (
        <CharacterDraftDesk />
      ) : desk === "grave" ? (
        <GraveDesk cards={data.cards} />
      ) : desk === "party" ? (
        <PartyDesk />
      ) : desk === "start" ? (
        <StartDesk />
      ) : desk === "intel" ? (
        <div className="mt-2">
          <IntelBoard />
        </div>
      ) : desk === "missions" ? (
        <MissionBoard cast={cast} />
      ) : desk === "flow" ? (
        <MissionFlow cast={cast} />
      ) : desk === "scare" ? (
        <JumpScareDesk cards={data.cards} />
      ) : desk === "npcs" ? (
        <NpcBoard />
      ) : desk === "bonds" ? (
        <RelationDesk />
      ) : desk === "portraits" ? (
        <PortraitDesk cards={data.cards} />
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
      ) : (
        <>
      <FoldSection title="網站內建角色庫" className="panel mt-8 p-4">
        <div className="flex items-start gap-3">
          <Workflow className="mt-0.5 size-5 shrink-0 text-energy" />
          <div className="min-w-0 flex-1">
            <p className="kicker">網站內建角色庫</p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {data.count} 份角色
              {data.playAt
                ? ` · 上次玩家更新 ${formatClock(data.playAt)}`
                : ""}
              {data.pulledAt
                ? ` · 上次灌入 ${formatClock(data.pulledAt)}`
                : ""}
              {" · 每天 08:00 自動寫回"}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={refresh.isPending}
            onClick={() => refresh.mutate()}
          >
            <Download className="size-4" />
            {refresh.isPending ? "灌入中…" : "灌入資料"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={refreshPortraits.isPending}
            onClick={() => refreshPortraits.mutate()}
          >
            <Image className="size-4" />
            {refreshPortraits.isPending ? "存頭像中…" : "灌入頭像"}
          </Button>
          <Button
            type="button"
            className="w-full"
            disabled={push.isPending || data.count === 0}
            onClick={() => push.mutate()}
          >
            <Upload className="size-4" />
            {push.isPending ? "寫回中…" : "寫回資料"}
          </Button>
          <Button
            type="button"
            className="w-full"
            disabled={pushPortraits.isPending || data.count === 0}
            onClick={() => pushPortraits.mutate()}
          >
            <Image className="size-4" />
            {pushPortraits.isPending ? "寫回中…" : "寫回頭像"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="col-span-2 w-full"
            disabled={wipe.isPending}
            onClick={() => {
              if (
                !window.confirm(
                  "會刪掉網站上全部角色檔與舊殘留，無法復原。確定清理後再從 Sheet 灌入？",
                )
              ) {
                return;
              }
              wipe.mutate();
            }}
          >
            <Trash2 className="size-4" />
            {wipe.isPending ? "清理中…" : "清理全部檔案"}
          </Button>
        </div>
        {syncLabel ? (
          <div className="mt-3">
            <JobBar label={syncLabel} value={syncProgress} />
          </div>
        ) : null}
      </FoldSection>

      <FoldSection title="角色卡副本" className="mt-8">
        {data.cards.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            角色庫是空的。管理員可按「從 Sheet 灌入」建立第一批副本。
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {data.cards.map((card) => (
              <li key={card.tabId} className="panel flex items-center gap-2 p-2.5">
                <Link
                  to="/c/$id"
                  params={{ id: card.tabId }}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="relative size-14 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-elevated">
                    <StickyPortrait
                      id={card.tabId}
                      src={card.portrait}
                      alt=""
                      fallback={card.name}
                      className="size-14 object-cover object-top"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="kicker block">
                      {card.source === "play" ? "角色卡寫入" : "Sheet"}
                    </span>
                    <span className="mt-0.5 block truncate font-serif text-lg leading-tight">
                      {card.name}
                    </span>
                    <span className="mt-1 flex gap-2 text-xs tabular-nums text-muted">
                      <span>命 {card.hp.current}/{card.hp.max}</span>
                      <span>能 {card.energy.current}/{card.energy.max}</span>
                      <span>壓 {card.stress.current}/{card.stress.max}</span>
                    </span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-subtle" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    if (!window.confirm(`刪除 ${card.name || card.tabId}？刪了不能復原。`)) return;
                    dropCard.mutate(card.tabId);
                  }}
                  className="h-9 shrink-0 rounded-[var(--radius-sm)] border border-border px-2 text-xs text-hp"
                >
                  刪除
                </button>
                <button
                  type="button"
                  onClick={() => story.mutate({ id: card.tabId, unlocked: !card.storyUnlocked })}
                  className="h-11 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-2 text-xs"
                >
                  {card.storyUnlocked ? "鎖定故事" : "解鎖故事"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </FoldSection>
        </>
      )}
      <GraveBin />
      </SectionGraveProvider>
      </div>
      {settings ? <SettingsPanel onClose={() => setSettings(false)} /> : null}
    </main>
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
