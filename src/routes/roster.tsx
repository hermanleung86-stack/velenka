import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, Settings, Workflow, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SettingsPanel } from "@/components/settings-panel";
import { CreateCharacter } from "@/components/create-character";
import { LoadingBanner } from "@/components/sheet-loading";
import { RosterFace } from "@/components/roster-face";
import { GmLine, useGmEdit } from "@/components/gm-line";
import { UpgradeOverlay } from "@/components/character/upgrade-overlay";
import { FigurePreview } from "@/components/character/body-hp";
import { GachaReveal, type GachaHandle } from "@/components/gacha-reveal";
import { useAdminGate } from "@/components/admin-lock";
import { ADMIN_PIN, isAdminUnlocked } from "@/lib/admin-gate";
import { linkGoogle, signOut } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { cn } from "@/lib/utils";
import { drawGachaFn, getAccountFn, listMailFn, readMailFn, saveLedgerFn, setAvatarFn, setDisplayFn, setGoodwillFn } from "@/lib/sheet/account";
import { listWardrobeFn, unlockKind, wardrobePath } from "@/lib/sheet/wardrobe";
import { gachaBackdropFn } from "@/lib/sheet/backdrop";
import { listCutoutsFn } from "@/lib/sheet/cutout";
import { characterCutoutPath } from "@/lib/sheet/portrait-url";
import { CAT_MISSION, emptyLedger, meowTone, pokeCat, readLedger, type PlayerLedger } from "@/lib/player-ledger";
import { listMissionsFn, loadPartyMissionFn, missionSuitable, MISSION_NATURES, MISSION_SERIES } from "@/lib/sheet/missions";
import type { Mission } from "@/lib/sheet/mission-db";
import { listUpgradeBoardFn, undoUpgradeFn } from "@/lib/sheet/progress";
import { deleteHubCharacterFn, loadRoster } from "@/lib/sheet/server";
import { needsCoreRebuild } from "@/lib/sheet/core-rebuild";
import type { RosterEntry } from "@/lib/sheet/types";

export const Route = createFileRoute("/roster")({
  validateSearch: (search): { create?: boolean } => ({ create: search.create === true ? true : undefined }),
  component: Home,
});

const ACCOUNT_OPEN_KEY = "velenka-account-open";
const ACCOUNT_TAB_KEY = "velenka-account-tab";
const ACCOUNT_TABS = ["roles", "mail", "looks", "draw", "titles", "quest", "name"] as const;
type AccountTab = (typeof ACCOUNT_TABS)[number];

function readAccountTab(): AccountTab {
  if (typeof window === "undefined") return "roles";
  const raw = window.localStorage.getItem(ACCOUNT_TAB_KEY);
  return ACCOUNT_TABS.includes(raw as AccountTab) ? (raw as AccountTab) : "roles";
}

const UNOWNED = "未分類";

function playerFolderKey(id: string) {
  const raw = id.trim();
  if (!raw) return UNOWNED;
  const match = raw.match(/^(.*?)[-_ ]+\d+$/);
  return (match?.[1] || raw).trim() || raw;
}

function folderLabel(key: string) {
  if (key === UNOWNED) return key;
  return key.charAt(0).toUpperCase() + key.slice(1);
}

type RosterView = "player" | "student" | "detective" | "enforcer" | "border" | "noble";

const ROSTER_TABS: { id: RosterView; label: string }[] = [
  { id: "player", label: "玩家" },
  { id: "student", label: "學生" },
  { id: "detective", label: "靈探" },
  { id: "enforcer", label: "執法隊" },
  { id: "border", label: "邊防軍" },
  { id: "noble", label: "貴族" },
];

function roleBlob(entry: RosterEntry) {
  return `${entry.occupation ?? ""} ${entry.affiliation ?? ""} ${(entry.tags ?? []).join(" ")}`;
}

function matchesRole(entry: RosterEntry, view: RosterView) {
  const blob = roleBlob(entry);
  if (view === "student") return /學生|術士學院/.test(blob);
  if (view === "detective") return /靈探|偵探/.test(blob);
  if (view === "enforcer") return /執法|快速應變/.test(blob);
  if (view === "border") return /邊防|小隊長/.test(blob);
  if (view === "noble") return /貴族/.test(blob);
  return true;
}

function groupRoster(entries: RosterEntry[]) {
  const map = new Map<string, RosterEntry[]>();
  for (const entry of entries) {
    const key = playerFolderKey(entry.id);
    const list = map.get(key) ?? [];
    list.push(entry);
    map.set(key, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true, sensitivity: "base" }));
  }
  return [...map.keys()]
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }))
    .map((key) => ({ key, label: folderLabel(key), entries: map.get(key) ?? [] }));
}

function Home() {
  const navigate = useNavigate();
  const { create } = Route.useSearch();
  async function gateCreate() {
    const code = window.prompt("請輸入開卡密碼（向 GM 索取）");
    if (!code) return;
    try {
      const r = await fetch("/api/create-code", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: code.trim().toUpperCase() }),
      });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!r.ok || !d.ok) { window.alert(d.error || "開卡密碼不正確"); return; }
      window.location.href = "/builder.html?v=67";
    } catch { window.alert("驗證不到，請再試"); }
  }
  const queryClient = useQueryClient();
  const [id, setId] = useState("");
  const [sideReady, setSideReady] = useState(false);
  const gm = useGmEdit();
  const fileHint = gm.rules?.surface?.["home.file.hint"] || "例如 mavis";
  const [settings, setSettings] = useState(false);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<RosterView>("player");
  const [homePane, setHomePane] = useState<"roster" | "missions">("roster");
  const [upgradeId, setUpgradeId] = useState<string | null>(null);
  const [seriesFilter, setSeriesFilter] = useState("全部");
  const [natureFilter, setNatureFilter] = useState("全部");
  const [meow, setMeow] = useState("");
  const [meowNote, setMeowNote] = useState("");
  const [dossier, setDossier] = useState(false);
  const [creating, setCreating] = useState(false);
  const [ledger, setLedger] = useState(emptyLedger);
  const skipAccountWrite = useRef(true);
  const { user, isPending } = useCurrentUserState();
  const { requireAdmin, dialog: adminDialog } = useAdminGate();
  const [clerk, setClerk] = useState(false);
  const roster = useQuery({
    queryKey: ["roster"],
    queryFn: async () => {
      const rows = await loadRoster();
      try { sessionStorage.setItem("velenka-roster", JSON.stringify(rows)); } catch { /* private mode */ }
      return rows;
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => getAccountFn(),
    enabled: !isPending,
  });
  const board = useQuery({
    queryKey: ["upgrade-board"],
    queryFn: () => listUpgradeBoardFn(),
    enabled: sideReady,
  });
  const cutouts = useQuery({
    queryKey: ["cutouts"],
    queryFn: () => listCutoutsFn(),
  });

  useEffect(() => {
    setSideReady(true);
    if (queryClient.getQueryData(["roster"])) return;
    try {
      const raw = sessionStorage.getItem("velenka-roster");
      if (raw) queryClient.setQueryData(["roster"], JSON.parse(raw) as RosterEntry[]);
    } catch { /* private mode */ }
  }, [queryClient]);

  useEffect(() => {
    if (!create) return;
    void gateCreate();
  }, [create]);

  useEffect(() => {
    setClerk(isAdminUnlocked());
  }, []);
  const dropCharacter = useMutation({
    mutationFn: (id: string) => deleteHubCharacterFn({ data: { id, clerkPin: ADMIN_PIN } }),
    onSuccess: (_result, id) => {
      queryClient.setQueryData(["roster"], (current: RosterEntry[] | undefined) =>
        current?.filter((row) => row.id.trim().toLowerCase() !== id.trim().toLowerCase()),
      );
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      toast.success("已刪除角色");
    },
    onError: () => toast.error("沒有刪除"),
  });

  useEffect(() => {
    if (window.localStorage.getItem(ACCOUNT_OPEN_KEY) === "1") setDossier(true);
    const place = window.sessionStorage.getItem("velenka-place") || "";
    if (place.startsWith("/c/") && window.location.pathname === "/") {
      const id = decodeURIComponent(place.slice(3));
      window.sessionStorage.setItem("velenka-place", "/");
      if (id) window.location.assign(`/card.html?v=66&id=${encodeURIComponent(id)}`);
    }
  }, [navigate]);

  useEffect(() => {
    if (skipAccountWrite.current) {
      skipAccountWrite.current = false;
      return;
    }
    window.localStorage.setItem(ACCOUNT_OPEN_KEY, dossier ? "1" : "0");
  }, [dossier]);

  useEffect(() => {
    const remote = account.data?.ledger;
    if (!user || !remote) return;
    const local = readLedger();
    if (remote.meows === 0 && local.meows > 0 && account.data?.handle) {
      void saveLedgerFn({ data: { meows: local.meows, titles: local.titles } });
      return;
    }
    if (remote.meows >= local.meows) setLedger(remote);
  }, [account.data, user]);

  const undo = useMutation({
    mutationFn: (tabId: string) => undoUpgradeFn({ data: { id: tabId } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["character", result.character.tabId], result.character);
      void queryClient.invalidateQueries({ queryKey: ["upgrade-board"] });
      toast.success("已退回上一級");
    },
    onError: () => toast.error("退不回去"),
  });
  const missions = useQuery({
    queryKey: ["missions"],
    queryFn: () => listMissionsFn(),
    enabled: sideReady,
  });
  const partyMission = useQuery({
    queryKey: ["party-mission"],
    queryFn: () => loadPartyMissionFn(),
    enabled: sideReady,
  });
  const groups = useMemo(() => groupRoster(roster.data ?? []), [roster.data]);
  const fileHits = useMemo(() => {
    const q = id.trim().toLowerCase();
    if (!q) return [];
    return (roster.data ?? [])
      .filter((entry) => {
        const folder = folderLabel(playerFolderKey(entry.id)).toLowerCase();
        return (
          entry.id.toLowerCase().includes(q) ||
          (entry.name || "").toLowerCase().includes(q) ||
          folder.includes(q)
        );
      })
      .slice(0, 8);
  }, [id, roster.data]);
  const roleList = useMemo(() => {
    if (view === "player") return [];
    return [...(roster.data ?? [])]
      .filter((entry) => matchesRole(entry, view))
      .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id, "zh-Hant"));
  }, [roster.data, view]);

  useEffect(() => {
    const open = () => setDossier(true);
    window.addEventListener("velenka-open-account", open);
    return () => window.removeEventListener("velenka-open-account", open);
  }, []);

  const latestLook = useMemo(() => {
    const owned = new Set((account.data?.owned ?? []).map((id) => id.trim().toLowerCase()));
    const people = (roster.data ?? []).filter((entry) => owned.has(entry.id.trim().toLowerCase()));
    if (people.length === 0) return null;
    const picked = account.data?.ledger.avatar
      ? people.find((entry) => entry.id.trim().toLowerCase() === account.data?.ledger.avatar)
      : null;
    const best = picked ?? [...people].sort((a, b) => sheetNumber(b.id) - sheetNumber(a.id) || b.id.localeCompare(a.id))[0]!;
    const meta = cutouts.data ?? {};
    const row = meta[best.id] ?? meta[best.id.trim().toLowerCase()];
    const src = row?.wornzoom
      ? characterCutoutPath(best.id, "wornzoom", String(row.wornzoom))
      : row?.zoom
        ? characterCutoutPath(best.id, "zoom", String(row.zoom))
        : best.portrait;
    return { id: best.id, name: best.name || best.id, src };
  }, [account.data?.owned, account.data?.ledger.avatar, cutouts.data, roster.data]);

  function openFile(tabId: string) {
    const next = tabId.trim();
    if (!next) return;
    window.location.assign(`/card.html?v=66&id=${encodeURIComponent(next)}`);
  }

  function tapCat() {
    const base = ledger.meows || ledger.titles.length ? ledger : readLedger();
    const result = pokeCat(base);
    setLedger(result.ledger);
    setMeow(result.line);
    setMeowNote("");
    meowTone(result.ledger.meows);
    if (user && account.data?.handle) {
      void saveLedgerFn({ data: { meows: result.ledger.meows, titles: result.ledger.titles } }).then(() => {
        queryClient.setQueryData(["account"], (prev: { ledger: PlayerLedger } | null | undefined) =>
          prev ? { ...prev, ledger: result.ledger } : prev,
        );
      });
    }
  }

  function cardFor(entry: RosterEntry) {
    const row = (board.data ?? []).find((item) => item.tabId.trim().toLowerCase() === entry.id.trim().toLowerCase());
    return (
      <RosterCard
        key={entry.id}
        entry={entry}
        charges={row?.charges ?? 0}
        level={row?.level ?? 0}
        onOpen={openFile}
        onUpgrade={setUpgradeId}
        onUndo={(tabId) => undo.mutate(tabId)}
        onDelete={
          clerk
            ? (tabId) => {
                if (!window.confirm("刪除這個角色？刪了不能復原。")) return;
                dropCharacter.mutate(tabId);
              }
            : undefined
        }
      />
    );
  }

  const shownMissions = (missions.data ?? []).filter((row) => {
    if (seriesFilter !== "全部" && !row.series.includes(seriesFilter as (typeof MISSION_SERIES)[number])) return false;
    if (natureFilter !== "全部" && !row.natures.includes(natureFilter as (typeof MISSION_NATURES)[number])) return false;
    return true;
  });

  return (
    <main className="px-4 pb-12 pt-3">
      <header className="stagger-in">
        <div className="flex items-start justify-between gap-2">
          <figure className="w-16 shrink-0">
            <button type="button" onClick={tapCat} aria-label="跟當值官員打招呼" className="block w-full rounded-[var(--radius-sm)]">
              <img src="https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/city/clerk.png" alt="當值官員，愚蠢人類投訴回收部主任" className="w-full rounded-[var(--radius-sm)]" />
            </button>
          </figure>
          <div className="min-w-0 flex-1 pt-0.5">
            <GmLine id="home.officer" fallback="當值官員" className="kicker" />
            <GmLine id="home.officer-name" fallback="愚蠢人類投訴回收部主任" as="p" className="mt-0.5 font-serif text-sm leading-tight" />
            <GmLine id="home.city" fallback="CITY OF VELENKA" as="p" className="kicker mt-2" />
            <GmLine id="home.title" fallback="瓦倫卡城的市民卷宗" as="h1" className="mt-1 font-serif text-xl leading-tight" />
          </div>
          <button
            type="button"
            aria-label="同步設定"
            onClick={() => requireAdmin(() => setSettings(true))}
            className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-elevated hover:text-fg"
          >
            <Settings className="size-4" />
          </button>
        </div>
        {meow ? (
          <div role="status" className="mt-2 max-w-xs rounded-2xl rounded-tl-sm border border-border bg-surface px-3 py-2 text-sm leading-snug">
            <p className="font-serif">{meow}</p>
            {meowNote ? <p className="mt-1 text-[11px] leading-snug text-muted">{meowNote}</p> : null}
          </div>
        ) : null}
      </header>

      <form
        className="relative mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          openFile(id);
        }}
      >
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="char-id">
            <GmLine id="home.file" fallback="檔案編號" className="kicker" />
          </label>
          {gm.on ? <GmLine id="home.file.hint" fallback="例如 mavis" className="text-xs text-muted" /> : null}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            id="char-id"
            value={id}
            onChange={(event) => setId(event.target.value)}
            placeholder={fileHint}
            autoCapitalize="none"
            autoCorrect="off"
            suppressHydrationWarning
            className="h-10 min-w-0 flex-1 rounded-[var(--radius-lg)] border border-border bg-surface px-3 text-sm outline-none ring-accent placeholder:text-subtle focus:ring-1"
          />
          <Button type="submit" className="h-10 px-3" disabled={!id.trim()}>
            <GmLine id="home.file.go" fallback="調閱" />
            <ArrowRight className="size-4" />
          </Button>
        </div>
        {id.trim() ? (
          <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-[var(--radius-sm)] border border-border bg-bg shadow-lg">
            {fileHits.length === 0 ? <li className="px-3 py-2 text-sm text-muted">沒有符合的檔案</li> : null}
            {fileHits.map((entry) => (
              <li key={entry.id}>
                <button type="button" onClick={() => openFile(entry.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-elevated">
                  <span className="min-w-0 flex-1 truncate font-serif text-sm">{entry.name || entry.id}</span>
                  <span className="shrink-0 text-xs text-muted">{entry.id}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </form>

      <div className="mt-5 grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] border border-border p-1 min-[768px]:hidden">
        <button type="button" onClick={() => setHomePane("roster")} className={cn("h-10 font-serif text-sm", homePane === "roster" ? "bg-elevated text-fg" : "text-muted")}>
          <GmLine id="home.pane.roster" fallback="玩家角色" />
        </button>
        <button type="button" onClick={() => setHomePane("missions")} className={cn("h-10 font-serif text-sm", homePane === "missions" ? "bg-elevated text-fg" : "text-muted")}>
          <GmLine id="home.pane.missions" fallback="任務列表" />
        </button>
      </div>

      <div className="mt-4 min-[768px]:grid min-[768px]:grid-cols-2 min-[768px]:items-start min-[768px]:gap-6">
        <section className={cn(homePane !== "roster" && "hidden", "min-[768px]:block")}>
          <div className="overflow-x-auto">
            <div className="flex w-max min-w-full items-center gap-1 rounded-[var(--radius-sm)] border border-border p-1">
              {ROSTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={cn(
                    "h-10 rounded-[var(--radius-sm)] px-3 font-serif text-sm",
                    view === tab.id ? "bg-fg text-bg" : "text-muted",
                  )}
                >
                  <GmLine id={`home.tab.${tab.id}`} fallback={tab.label} />
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void gateCreate()}
            className="mt-2 h-11 w-full rounded-[var(--radius-sm)] bg-fg font-serif text-base text-bg"
          >
            <GmLine id="home.create" fallback="創建角色" />
          </button>
          {roster.isLoading ? <LoadingBanner>正在更新名冊…</LoadingBanner> : null}
          {view === "player" ? (
            <div className="mt-2 space-y-3">
              {groups.map((group) => {
                const open = openFolders[group.key] === true;
                const face = groupFace(group.entries, cutouts.data);
                return (
                  <div key={group.key}>
                    <button
                      type="button"
                      onClick={() => setOpenFolders((prev) => ({ ...prev, [group.key]: !open }))}
                      className="flex w-full items-center gap-2 text-left"
                    >
                      {face.src ? (
                        <RosterFace id={face.id} src={face.src} className="h-12 w-9 shrink-0 rounded-[var(--radius-sm)]" />
                      ) : (
                        <span className="h-12 w-9 shrink-0 rounded-[var(--radius-sm)] bg-elevated" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-serif text-sm leading-tight">
                          {group.entries.length === 1 ? group.entries[0]?.name || group.label : group.label}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {group.entries.length === 1 ? group.entries[0]?.id : face.name}
                        </span>
                      </span>
                      <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
                    </button>
                    {open ? <div className="mt-2 space-y-2">{group.entries.map((entry) => cardFor(entry))}</div> : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {roleList.length === 0 ? <p className="text-sm text-muted">這個分類還沒有人。</p> : roleList.map((entry) => cardFor(entry))}
            </div>
          )}
        </section>
        <section className={cn("mt-4 min-[768px]:mt-0", homePane !== "missions" && "hidden", "min-[768px]:block")}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <GmLine id="home.missions-kicker" fallback="任務表" className="kicker" />
              <GmLine id="home.missions-title" fallback="現有任務" as="h2" className="mt-1 font-serif text-lg leading-tight" />
            </div>
            <p className="pb-0.5 text-xs tabular-nums text-subtle">{(missions.data ?? []).length} 份</p>
          </div>
          <div className="slip mt-3 space-y-3">
            <div>
              <p className="kicker">系列</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["全部", ...MISSION_SERIES].map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setSeriesFilter(item)}
                    className={cn("h-8 rounded-full border px-3 text-xs", seriesFilter === item ? "border-fg bg-fg text-bg" : "border-border text-muted")}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="kicker">性質</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["全部", ...MISSION_NATURES].map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setNatureFilter(item)}
                    className={cn("h-8 rounded-full border px-3 text-xs", natureFilter === item ? "border-fg bg-fg text-bg" : "border-border text-muted")}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {missions.isLoading ? (
            <p className="mt-3 text-sm text-subtle">讀取任務中…</p>
          ) : missions.isError ? (
            <p className="mt-3 text-sm text-hp">任務表讀取失敗。</p>
          ) : (
            <MissionList
              rows={shownMissions}
              liveId={partyMission.data?.id ?? ""}
              empty={(missions.data ?? []).length === 0 ? "後台還沒有任務。到 GM 房間的任務分頁新增，並勾選系列與性質。" : "這個篩選沒有任務。"}
            />
          )}
        </section>
      </div>

      <footer className="mt-10 pb-4">
        <div className="rule-double" />
        <button
          type="button"
          onClick={() => requireAdmin(() => void navigate({ to: "/hub" }))}
          className="panel mt-4 flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition-transform duration-150 active:scale-[0.98]"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-elevated text-fg">
            <Workflow className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <GmLine id="home.hub-kicker" fallback="中繼站" className="kicker block" />
            <GmLine id="home.hub-title" fallback="GM 房間" className="block font-serif text-base leading-tight" />
          </span>
          <ArrowRight className="size-3.5 shrink-0 text-subtle" />
        </button>
        <GmLine id="home.footer" fallback="瓦倫卡市政廳 · 市民檔案室" as="p" className="kicker mt-5 text-center" />
      </footer>
      {settings ? <SettingsPanel onClose={() => setSettings(false)} /> : null}
      {upgradeId ? <UpgradeOverlay id={upgradeId} onClose={() => setUpgradeId(null)} /> : null}
      {creating ? createPortal(
        <div className="fixed inset-0 z-40 flex flex-col bg-bg">
          <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-3 sm:px-6">
            <div className="flex shrink-0 items-center justify-end pt-[max(0.5rem,env(safe-area-inset-top))]">
              <button type="button" onClick={() => setCreating(false)} aria-label="返回" className="flex size-11 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-elevated hover:text-fg">
                <X className="size-5" />
              </button>
            </div>
            <CreateCharacter onDone={() => setCreating(false)} />
          </div>
        </div>,
        document.body,
      ) : null}
      {dossier ? (
        <PlayerDossier
          ledger={account.data?.ledger ?? ledger}
          roster={roster.data ?? []}
          missions={missions.data ?? []}
          owned={user ? (account.data?.owned ?? []) : null}
          handle={account.data?.display || account.data?.handle || ""}
          canonical={account.data?.handle || ""}
          face={latestLook}
          onClose={() => setDossier(false)}
          onSignOut={() => {
            void signOut()
              .catch(() => toast.error("沒有登出"))
              .then(() => {
                void queryClient.invalidateQueries({ queryKey: ["account"] });
              });
          }}
        />
      ) : null}
      {adminDialog}
    </main>
  );
}

function PlayerDossier({
  ledger,
  roster,
  missions,
  owned,
  handle,
  canonical,
  face,
  onClose,
  onSignOut,
}: {
  ledger: PlayerLedger;
  roster: RosterEntry[];
  missions: { id: string; title: string; series: string[]; done: string[] }[];
  owned: string[] | null;
  handle: string;
  canonical: string;
  face: { id: string; name: string; src: string | null } | null;
  onClose: () => void;
  onSignOut: () => void;
}) {
  const queryClient = useQueryClient();
  const mine = owned ? new Set(owned) : null;
  const people = [...roster]
    .filter((entry) => (mine ? mine.has(entry.id.trim().toLowerCase()) : false))
    .sort((a, b) => sheetNumber(b.id) - sheetNumber(a.id) || (a.name || a.id).localeCompare(b.name || b.id, "zh-Hant"));
  const unlocked = people.flatMap((entry) => entry.titles ?? []);
  const [caseName, setCaseName] = useState(handle);
  const [pageTab, setPageTab] = useState<AccountTab>(readAccountTab);
  const [avatarId, setAvatarId] = useState(ledger.avatar || "");
  const [collapsedLooks, setCollapsedLooks] = useState<Record<string, boolean>>({});
  const [won, setWon] = useState<{ kind: "look" | "figure"; id: string; name: string } | null>(null);
  const [spinning, setSpinning] = useState(false);
  const gachaRef = useRef<GachaHandle>(null);
  const gachaBg = useQuery({
    queryKey: ["gacha-backdrop"],
    queryFn: () => gachaBackdropFn(),
  });
  const mail = useQuery({
    queryKey: ["mail"],
    queryFn: () => listMailFn(),
    enabled: owned !== null,
  });
  const wardrobe = useQuery({
    queryKey: ["wardrobe"],
    queryFn: () => listWardrobeFn(),
    enabled: owned !== null,
  });
  const ownedLooks = (wardrobe.data ?? []).filter(
    (row) => row.listed && !ledger.blockedLooks.includes(row.id) && (unlockKind(row.unlock) === "basic" || ledger.looks.includes(row.id)),
  );
  const openMail = useMutation({
    mutationFn: (id: string) => readMailFn({ data: { id } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["mail"] }),
  });
  useEffect(() => {
    setCaseName(handle);
  }, [handle]);
  useEffect(() => {
    setAvatarId(ledger.avatar || "");
  }, [ledger.avatar]);
  useEffect(() => {
    window.localStorage.setItem(ACCOUNT_TAB_KEY, pageTab);
  }, [pageTab]);

  const rename = useMutation({
    mutationFn: () => setDisplayFn({ data: { display: caseName.trim() } }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["account"] });
      toast.success(`用戶ID現在寫成 ${result.display}`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "沒改成"),
  });
  const goodwill = useMutation({
    mutationFn: (next: number) => setGoodwillFn({ data: { goodwill: next } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["account"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "沒記上"),
  });
  const draw = useMutation({
    mutationFn: () => drawGachaFn(),
    onSuccess: async (result) => {
      const label = `${result.prize.rarity} · ${result.prize.kind === "figure" ? `人仔 · ${result.prize.name}` : result.prize.name}`;
      setWon({ kind: result.prize.kind, id: result.prize.id, name: label });
      await queryClient.invalidateQueries({ queryKey: ["account"] });
    },
    onError: (error) => {
      gachaRef.current?.stop();
      setSpinning(false);
      setWon(null);
      toast.error(error instanceof Error ? error.message : "扭不成");
    },
  });
  const avatar = useMutation({
    mutationFn: () => setAvatarFn({ data: { id: avatarId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["account"] });
      toast.success("頭像已改");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "頭像沒有改"),
  });

  const page = (
    <div className="account-room fixed inset-0 z-40 overflow-y-auto">
      <div className="mx-auto max-w-lg px-4 pb-20 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
          {face?.src ? (
            <RosterFace id={face.id} src={face.src} className="size-12 shrink-0 rounded-[var(--radius-sm)]" />
          ) : null}
          <div className="min-w-0">
            <GmLine id="account.title" fallback="瓦倫卡市民證" className="kicker" />
            <h2 className="mt-1 truncate font-serif text-2xl leading-tight">{handle || "尚未落名"}</h2>
          </div>
        </div>
          <button type="button" onClick={onClose} aria-label="返回" className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-elevated hover:text-fg">
            <X className="size-5" />
          </button>
        </div>
        {owned === null ? (
          <p className="mt-6 text-sm leading-relaxed text-muted">
            登入後才看自己的角色、扭蛋和任務。
            <Link to="/lobby" className="ml-2 underline">
              登入／註冊
            </Link>
          </p>
        ) : (
          <div className="mt-3 flex items-center justify-between text-sm text-muted">
            <p>{canonical ? "已登記" : "還沒選定用戶ID"}</p>
            {canonical ? (
              <div className="flex gap-3">
                <button type="button" className="underline" onClick={() => {
                  void linkGoogle().catch((error: Error) => toast.error(error.message));
                }}>
                  連結 Google 帳號
                </button>
                <button type="button" onClick={onSignOut} className="underline">
                  登出
                </button>
              </div>
            ) : (
              <Link to="/lobby" className="underline">
                去登記
              </Link>
            )}
          </div>
        )}
        {owned !== null ? (
          <div className="mt-4 flex gap-1 overflow-x-auto">
            {(
              [
                ["roles", "角色"],
                ["mail", "信息"],
                ["looks", "已解鎖"],
                ["draw", "扭蛋"],
                ["titles", "稱號"],
                ["quest", "任務"],
                ["name", "改名/改頭像"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPageTab(id)}
                className={cn(
                  "h-10 shrink-0 rounded-[var(--radius-sm)] px-3 font-serif text-sm",
                  pageTab === id ? "bg-fg text-bg" : "bg-elevated text-muted",
                )}
              >
                {id === "mail" && (mail.data ?? []).some((note) => !note.seen) ? `${label} · 新` : label}
              </button>
            ))}
          </div>
        ) : null}
        {owned !== null && pageTab === "mail" ? (
          <section className="mt-4 space-y-2">
            <p className="kicker">信息箱</p>
            {(mail.data ?? []).length === 0 ? <p className="text-sm text-muted">信息箱是空的。</p> : null}
            {(mail.data ?? []).map((note) => (
              <article key={note.id} className={cn("slip px-3 py-3", !note.seen && "border border-fg")}>
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => {
                    if (!note.seen) openMail.mutate(note.id);
                  }}
                >
                  <p className="font-serif text-base">{note.title}{note.seen ? "" : " · 新"}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted">{note.body}</p>
                </button>
              </article>
            ))}
          </section>
        ) : null}
        {owned !== null && pageTab === "looks" ? (
          <section className="mt-4 space-y-4">
            <p className="kicker">已解鎖</p>
            {ownedLooks.length === 0 ? <p className="text-sm text-muted">還沒有解鎖的更衣室項目。</p> : null}
            {(["表情", "髮型", "帽子", "衣服", "外套", "鞋子", "飾物", "背景", "動作", "動態", "套裝"] as const).map((kind) => {
              const rows = ownedLooks.filter((row) => row.kind === kind);
              if (rows.length === 0) return null;
              const collapsed = collapsedLooks[kind] === true;
              return (
                <div key={kind}>
                  <button type="button" aria-expanded={!collapsed} onClick={() => setCollapsedLooks((prev) => ({ ...prev, [kind]: !collapsed }))} className="flex h-10 w-full items-center justify-between rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">
                    <span>{kind === "背景" ? "場景" : kind} · {rows.length}</span>
                    <span aria-hidden>{collapsed ? "展開 ⌄" : "收起 ⌃"}</span>
                  </button>
                  {collapsed ? null : <ul className="mt-2 flex flex-wrap gap-2">
                    {rows.map((row) => (
                      <li key={row.id} className="w-16">
                        <img src={row.src || wardrobePath(row.id, true, row.updatedAt)} alt="" className="size-16 rounded-[var(--radius-sm)] bg-elevated object-cover" />
                        <span className="mt-1 block truncate text-center text-[10px]">{row.name}</span>
                        {unlockKind(row.unlock) === "basic" ? <span className="block text-center text-[10px] text-muted">基礎</span> : null}
                      </li>
                    ))}
                  </ul>}
                </div>
              );
            })}
          </section>
        ) : null}
        {pageTab === "draw" || owned === null ? (
        <section className="panel mt-6 overflow-hidden">
          <div className="flex items-end justify-between gap-4 px-4 py-5">
            <div>
              <p className="kicker">抽獎幣</p>
              <p className="mt-1 font-serif text-4xl tabular-nums leading-none">{ledger.tokens}</p>
              <p className="mt-2 text-sm text-muted">優惠券 ${ledger.coupons}</p>
            </div>
            <p className="max-w-40 pb-1 text-right text-sm leading-snug text-muted">一枚扭一次。抽到重複會變優惠券：N $10、R $20、SR $50、SSR $100。</p>
          </div>
          <div className="rule-double mx-4" />
          <div className="space-y-3 px-4 py-4">
            <button
              type="button"
              disabled={owned === null || ledger.tokens < 1 || draw.isPending}
              onClick={() => {
                setSpinning(true);
                setWon(null);
                gachaRef.current?.play();
                draw.mutate();
              }}
              className="h-11 w-full rounded-[var(--radius-lg)] bg-fg font-serif text-base text-bg disabled:opacity-40"
            >
              {draw.isPending ? "扭開中…" : "扭一次"}
            </button>
            {spinning ? null : <p className="text-center text-sm text-subtle">扭到什麼，會在動畫結束前彈出來。</p>}
          </div>
        </section>
        ) : null}
        {pageTab === "name" && canonical ? (
          <section className="mt-4 space-y-4">
            <div className="rounded-[var(--radius-lg)] border border-border p-4">
              <p className="kicker">用戶ID的大小寫</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">字母可以改成大寫或小寫，不能換成另一個用戶ID。</p>
              <div className="mt-3 flex gap-2">
                <input
                  value={caseName}
                  onChange={(event) => setCaseName(event.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-surface px-3 font-serif text-base"
                />
                <button type="button" disabled={rename.isPending} onClick={() => rename.mutate()} className="h-12 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm">
                  保存
                </button>
              </div>
            </div>
            <div className="rounded-[var(--radius-lg)] border border-border p-4">
              <p className="kicker">帳號頭像</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">選一個自己的角色，主頁右上角就用這張臉。</p>
              {people.length === 0 ? <p className="mt-3 text-sm text-muted">還沒有角色可以選。</p> : null}
              <ul className="mt-3 space-y-2">
                {people.map((entry) => {
                  const on = avatarId === entry.id.trim().toLowerCase();
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => setAvatarId(entry.id.trim().toLowerCase())}
                        className={cn("flex w-full items-center gap-3 rounded-[var(--radius-sm)] border p-2 text-left", on ? "border-fg" : "border-border")}
                      >
                        <FacePair id={entry.id} name={entry.name || entry.id} src={entry.portrait} />
                        <span className="min-w-0 flex-1 truncate font-serif">{entry.name || entry.id}</span>
                        <span className="text-xs text-muted">{on ? "使用中" : "選這個"}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button type="button" disabled={avatar.isPending || people.length === 0} onClick={() => avatar.mutate()} className="mt-3 h-11 w-full rounded-[var(--radius-sm)] bg-fg font-serif text-bg disabled:opacity-40">
                用這個當頭像
              </button>
            </div>
          </section>
        ) : null}
        {pageTab === "titles" ? (
        <section className="mt-4 rounded-[var(--radius-lg)] border border-border p-4">
          <p className="kicker">稱號</p>
          {ledger.titles.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {ledger.titles.map((title) => (
                <span key={title} className="stamp">
                  {title}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">還沒有玩家稱號。</p>
          )}
        </section>
        ) : null}
        {pageTab === "quest" ? (
        <section className="mt-4 space-y-3">
          <div className="space-y-2">
            <p className="kicker">角色任務</p>
            {people.length === 0 ? <p className="text-sm text-muted">還沒有角色。</p> : null}
            {people.map((entry) => {
              const key = entry.id.trim().toLowerCase();
              const suitable = missions.filter((mission) => missionSuitable(entry, mission.series));
              const done = suitable.filter((mission) => mission.done.some((row) => row.trim().toLowerCase() === key)).length;
              const total = suitable.length;
              const ratio = total === 0 ? 0 : Math.round((done / total) * 100);
              return (
                <article key={entry.id} className="slip flex items-center gap-3">
                  <FacePair id={entry.id} name={entry.name || entry.id} src={entry.portrait} />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-serif text-lg leading-tight">{entry.name || entry.id}</h3>
                    <div className="mt-2 flex items-baseline justify-between text-xs text-muted">
                      <span>任務</span>
                      <span className="tabular-nums">
                        {done}/{total}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-elevated">
                      <div className="h-full bg-fg" style={{ width: `${ratio}%` }} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="rounded-[var(--radius-lg)] border border-border p-4">
          {ledger.catUnlocked ? (
            <div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="kicker">玩家任務</p>
                  <p className="mt-1 font-serif text-2xl leading-tight">{CAT_MISSION}</p>
                </div>
                <p className="font-serif text-4xl tabular-nums leading-none">
                  {Math.min(5, ledger.goodwill)}
                  <span className="text-base text-muted">/5</span>
                </p>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  aria-label="減少"
                  disabled={goodwill.isPending || ledger.goodwill <= 0}
                  onClick={() => goodwill.mutate(Math.max(0, ledger.goodwill - 1))}
                  className="size-12 rounded-[var(--radius-sm)] bg-elevated font-serif text-2xl disabled:opacity-40"
                >
                  −
                </button>
                <div className="grid h-3 flex-1 grid-cols-5 gap-1.5">
                  {Array.from({ length: 5 }, (_, index) => (
                    <span key={index} className={index < ledger.goodwill ? "rounded-full bg-fg" : "rounded-full bg-elevated"} />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="增加"
                  disabled={goodwill.isPending || ledger.goodwill >= 5}
                  onClick={() => goodwill.mutate(Math.min(5, ledger.goodwill + 1))}
                  className="size-12 rounded-[var(--radius-sm)] bg-elevated font-serif text-2xl disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <p className="mt-2 text-sm text-muted">{ledger.catDone ? "GM 已記成完成。" : "自己加減數量。滿五只也不會自動完成。主頁那只貓只是打招呼。"}</p>
            </div>
          ) : (
            <p className="text-sm text-muted">還沒有玩家任務。主頁那只貓不會把它解開。</p>
          )}
          </div>
        </section>
        ) : null}
        {owned !== null && pageTab === "titles" ? (
          <>
            <section className="mt-4">
              <p className="kicker">角色稱號</p>
              {unlocked.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {unlocked.map((title) => (
                    <span key={title} className="stamp">
                      {title}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted">這些角色還沒有稱號。</p>
              )}
            </section>
          </>
        ) : null}
        {owned !== null && pageTab === "roles" ? (
            <section className="mt-6 space-y-2">
              <p className="kicker">自己的角色</p>
              {people.length === 0 ? <p className="text-sm text-muted">還沒對上角色。請 GM 在身份桌把角色分到這個用戶ID。</p> : null}
              {people.map((entry) => (
                  <article key={entry.id} className="slip flex items-center gap-3">
                    <FacePair id={entry.id} name={entry.name || entry.id} src={entry.portrait} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="min-w-0 truncate font-serif text-lg leading-tight">{entry.name || entry.id}</h3>
                        {handle ? <p className="shrink-0 text-xs text-muted">{handle}</p> : null}
                      </div>
                    </div>
                  </article>
              ))}
            </section>
        ) : null}
      </div>
      <GachaReveal
        ref={gachaRef}
        active={spinning}
        ready={Boolean(won)}
        name={won?.name ?? ""}
        photo={won?.kind === "look" && !won.id.includes(":") ? `/api/wardrobe/${encodeURIComponent(won.id)}` : undefined}
        background={gachaBg.data?.url}
        onClose={() => {
          gachaRef.current?.stop();
          setSpinning(false);
          setWon(null);
        }}
      >
        {won?.kind === "figure" ? <FigurePreview index={Number(won.id)} className="h-full text-[#f6efe2]" /> : null}
      </GachaReveal>
    </div>
  );
  if (typeof document === "undefined") return null;
  return createPortal(page, document.body);
}

function sheetNumber(id: string) {
  const match = /-(\d+)$/.exec(id.trim());
  return match ? Number(match[1]) : -1;
}

function groupFace(
  entries: RosterEntry[],
  meta: Record<string, { body?: number; zoom?: number; worn?: number; wornzoom?: number }> | undefined,
) {
  let best = entries[0]!;
  let bestAt = -1;
  for (const entry of entries) {
    const row = meta?.[entry.id] ?? meta?.[entry.id.trim().toLowerCase()];
    const at = Math.max(row?.wornzoom ?? 0, row?.worn ?? 0, row?.zoom ?? 0, row?.body ?? 0);
    if (at >= bestAt) {
      best = entry;
      bestAt = at;
    }
  }
  const row = meta?.[best.id] ?? meta?.[best.id.trim().toLowerCase()];
  const src = row?.wornzoom
    ? characterCutoutPath(best.id, "wornzoom", String(row.wornzoom))
    : row?.zoom
      ? characterCutoutPath(best.id, "zoom", String(row.zoom))
      : best.portrait;
  return { id: best.id, name: best.name || best.id, src };
}

function MissionBrief({ mission }: { mission: Mission }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="kicker">任務簡介</span>
        <span className="text-xs text-muted">{open ? "收起" : "展開"}</span>
      </button>
      {open ? (
        <div className="mt-1">
          <p data-gm-mission={mission.id} data-gm-field="detail" data-gm-value={mission.detail} className="text-sm leading-relaxed">{mission.detail.trim() || "—"}</p>
          {mission.ending.trim() ? <p className="mt-1 text-xs leading-relaxed text-subtle">結局　{mission.ending}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function withUnit(value: string, unit: string) {
  const text = value.trim();
  if (!text) return "—";
  return text.includes(unit) ? text : `${text}${unit}`;
}

function MissionList({ rows, liveId, empty }: { rows: Mission[]; liveId: string; empty: string }) {
  if (rows.length === 0) return <p className="slip mt-3 text-sm text-muted">{empty}</p>;
  return (
    <ul className="mt-3 space-y-2">
      {rows.map((mission) => {
        const live = liveId === mission.id;
        return (
          <li key={mission.id} className="rounded-[var(--radius-sm)] border border-border bg-surface p-2">
            <div className="flex gap-2">
              {mission.image ? <img src={mission.image} alt="" className="h-28 w-20 shrink-0 rounded-[var(--radius-sm)] object-cover" /> : null}
              <div className="min-w-0 flex-1 text-sm leading-snug">
                <div className="flex items-start justify-between gap-2">
                  <h3 data-gm-mission={mission.id} data-gm-field="title" data-gm-value={mission.title} className="font-serif text-base leading-tight">{mission.title.trim() || "未命名任務"}</h3>
                  {live ? <span className="shrink-0 text-[10px] text-accent">進行中</span> : null}
                </div>
                {mission.difficulty ? <p data-gm-mission={mission.id} data-gm-field="difficulty" data-gm-value={mission.difficulty} className="text-xs text-muted">難度：{mission.difficulty}</p> : null}
                <p data-gm-mission={mission.id} data-gm-field="missionType" data-gm-value={mission.missionType}>類型：{mission.missionType.trim() || "—"}</p>
                <p data-gm-mission={mission.id} data-gm-field="headcount" data-gm-value={mission.headcount}>人數：{withUnit(mission.headcount, "人")}</p>
                <p data-gm-mission={mission.id} data-gm-field="duration" data-gm-value={mission.duration}>時長：{withUnit(mission.duration, "小時")}</p>
                <p data-gm-mission={mission.id} data-gm-field="requirement" data-gm-value={mission.requirement}>要求：{mission.requirement.trim() || "—"}</p>
              </div>
            </div>
            <MissionBrief mission={mission} />
          </li>
        );
      })}
    </ul>
  );
}

function FacePair({ id, name, src }: { id: string; name: string; src: string | null }) {
  return (
    <span className="relative block h-16 w-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated">
      <RosterFace id={id} src={src} alt={name} className="size-full" />
    </span>
  );
}

function RosterCard({
  entry,
  charges,
  level,
  onOpen,
  onUpgrade,
  onUndo,
  onDelete,
}: {
  entry: RosterEntry;
  charges: number;
  level: number;
  onOpen: (id: string) => void;
  onUpgrade: (id: string) => void;
  onUndo: (id: string) => void;
  onDelete?: (id: string) => void;
}) {
  const outdated = needsCoreRebuild({ tabId: entry.id, coreRebuild: entry.coreRebuild });
  return (
    <div className="panel flex w-full items-center gap-2 px-2 py-1.5">
      <button type="button" onClick={() => onOpen(entry.id)} className="shrink-0 text-left">
        <FacePair id={entry.id} name={entry.name || entry.id} src={entry.portrait} />
      </button>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => onOpen(entry.id)} className="block max-w-full text-left">
          <p className="kicker">檔案 {entry.id}</p>
        </button>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => onOpen(entry.id)} className="min-w-0 truncate text-left font-serif text-sm leading-tight">
            {entry.name}
          </button>
          {outdated ? (
            <button
              type="button"
              title="這個舊版本角色尚未更新"
              className="shrink-0 rounded-[var(--radius-sm)] border border-border px-1.5 py-0.5 text-[10px] leading-none text-muted"
            >
              未更新
            </button>
          ) : null}
        </div>
        {entry.occupation ? (
          <button type="button" onClick={() => onOpen(entry.id)} className="mt-0.5 block max-w-full truncate text-left text-[10px] text-subtle">
            {entry.occupation}
          </button>
        ) : null}
      </div>
      <button type="button" onClick={() => onOpen(entry.id)} aria-label="打開角色卡" className="shrink-0 text-subtle">
        <ArrowRight className="size-3.5" />
      </button>
      {level > 0 ? (
        <button type="button" onClick={() => onUndo(entry.id)} className="h-9 shrink-0 rounded-[var(--radius-sm)] border border-border px-2 text-xs">
          退回
        </button>
      ) : null}
      <button
        type="button"
        disabled={charges < 1}
        onClick={() => onUpgrade(entry.id)}
        className="h-9 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-2 text-xs disabled:opacity-40"
      >
        升級
      </button>
      {onDelete ? (
        <button type="button" onClick={() => onDelete(entry.id)} className="h-9 shrink-0 rounded-[var(--radius-sm)] border border-border px-2 text-xs text-hp">
          刪除
        </button>
      ) : null}
    </div>
  );
}
