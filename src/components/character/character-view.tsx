// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  Cog,
  Crown,
  Flame,
  Gauge,
  Mountain,
  RotateCcw,
  Sparkles,
  Swords,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAdminGate } from "@/components/admin-lock";
import { FileFrame, FolderInsert, INSERT_KIND, SectionLabel, Slip } from "@/components/chrome";
import { useControl } from "@/components/control-claim";
import { DressFx } from "@/components/dress-fx";
import { IdCardExport } from "@/components/id-card-export";
import { NpcBondList } from "@/components/npc-public";
import { PartyPhotoExport } from "@/components/party-photo-export";
import { PortraitPick } from "@/components/portrait-upload";
import { StickyPortrait } from "@/components/sticky-portrait";
import { ADMIN_PIN, isAdminUnlocked } from "@/lib/admin-gate";
import { useRankTheme } from "@/lib/rank-theme";
import { DISTRICT_SCENES, defaultBackgroundFor, isSeriesBaseSrc, isPresetSceneSrc, sceneSrc } from "@/lib/scenes";
import { stablePortraitUrl } from "@/lib/sheet/portrait-url";
import { cn } from "@/lib/utils";
import { getAccountFn } from "@/lib/sheet/account";
import { getBgUnlocksFn, getForcedLookFn } from "@/lib/sheet/admin-desks";
import { listWardrobeFn, unlockKind, wardrobePath } from "@/lib/sheet/wardrobe";
import { armorPenalty, formatPenalty } from "@/lib/sheet/catalog";
import { baseBodyValue, partMaxFromBody } from "@/lib/sheet/hp-rules";
import { SHIELDS, starterGear } from "@/lib/sheet/gear";
import { applySheetAction, cardInitiative, cardJump, cardMovement, partApOf, shieldSizeLabel, type SheetAction } from "@/lib/sheet/sheet-play";
import { activeElements, applyElement, elementSkill, findElement, installSpellBook } from "@/lib/sheet/elements";
import { HP_FIGURES, figureForGroup } from "@/lib/sheet/figures";
import { listMissionsFn, missionSuitable, setMissionDoneFn } from "@/lib/sheet/missions";
import { isRested, useSheetConnected } from "@/lib/sheet/overlay";
import {
  applyResource,
  applyRest,
  applyStressBreak,
  formatFollowersLine,
  knowledgePointMax,
  parseFollowersLine,
  sheetRestBaseline,
  stressUntilCollapse,
} from "@/lib/sheet/parse";
import { useGameRules, GmLine } from "@/components/gm-line";
import { useViewAs } from "@/lib/view-as";
import { SkillLedger } from "./skill-ledger";
import { SpellFacts, SpellBoost, SpellCard } from "./spell-facts";
import { RestFold, SpecialPools } from "./special-pools";
import { MissionQuickEdit } from "./mission-quick-edit";
import { ACTION_GUIDE } from "@/lib/sheet/action-guide";
import { formatMod, packWeakness, skillLabel, skillTone, skillTotal, weaknessNames } from "@/lib/sheet/skills";
import { listSpellBookFn } from "@/lib/sheet/spell-book";
import { breakPenaltyFor, hasBurstAdvantage, latestStressBreak, setStressTune } from "@/lib/sheet/stress-break";
import { downtimeOf, wearLook, wearTitles } from "@/lib/sheet/upgrade";
import {
  bodySkillValue,
  guardSkillValue,
  partCaps,
  partDebuff,
  partDebuffLines,
  partLocalNotes,
  resolvePartMarks,
  setPartBase,
  setPartFormula,
  setPartRates,
  setPartTune,
  sumParts,
  woundSkillDelta,
} from "@/lib/sheet/vitals";
import { BodyHp } from "./body-hp";
import { HarmPanel } from "./harm-panel";
import type { PartKey } from "@/lib/sheet/hp-rules";
import { ChipEditor, EditableArea, EditableNumber, EditableText } from "./editable";
import { cashBalance } from "@/lib/sheet/cash";
import { GearTab } from "./gear-tab";
import { GachaTab } from "./gacha-tab";
import { IntelTab } from "./intel-tab";
import { closeupStyle, LookBoard } from "./look-board";
import { ResourceMeter } from "./resource-meter";
import { StressBreakChooser, StressBreakPanel, StatusBoard, StressSnapBanner, firePartySnap, usePartyIds } from "./stress-break-panel";
import { BreakScareWatch } from "@/components/jump-scare";
import { getBreakScareFn } from "@/lib/sheet/scare";

const preloadedBodies = new Set();
function preloadBody(src) {
  if (!src || preloadedBodies.has(src) || typeof window === "undefined") return;
  preloadedBodies.add(src);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.fetchPriority = "high";
  img.src = src;
}
function RestNote() {
  return <p className="mt-2 flex items-start gap-1.5 px-1 text-sm leading-relaxed text-subtle"><RotateCcw className="mt-0.5 size-3 shrink-0" />壓力加滿後再按一次「爆」才爆發。休息會清掉全部壓力狀態，並把生命和能量補滿。</p>;
}

var TABS = [{
  id: "overview",
  label: "概況",
  icon: User
}, {
  id: "stats",
  label: "能力",
  icon: Gauge
}, {
  id: "gear",
  label: "裝備",
  icon: Swords
}, {
  id: "magic",
  label: "術式",
  icon: Sparkles
}, {
  id: "traits",
  label: "特性",
  icon: Award
}, {
  id: "bonds",
  label: "關係",
  icon: Users
}, {
  id: "journal",
  label: "經歷",
  icon: BookOpen
}, {
  id: "other",
  label: "其他",
  icon: Sparkles
}];
var FACT_FIELDS = [["職業", "occupation"], ["所屬", "affiliation"], ["年齡", "age"], ["性別", "gender"], ["體格", "physique"], ["身高", "height"]];
var IDENTITY_FIELDS = [["出身", "origin"], ["傾向", "alignment"], ["立場", "legality"], ["資產", "wealth"]];
function elementIcon(name) {
  if (name.includes("火")) return Flame;
  if (name.includes("機")) return Cog;
  if (name.includes("土")) return Mountain;
  return Sparkles;
}
export function CharacterView({
  character,
  sheetWritten,
  editing: rawEditing,
  saving,
  onStat,
  onPatch,
  onEdit,
  onCancel,
  onSave,
  onGear,
  onPackAdd,
  onPlayPatch,
  onPortrait,
  onBody,
  onZoom,
  onMotion,
  footer
}) {
  const sheet = character.vitalsFormula === 3 && character.gear ? character : { ...character, gear: character.gear ?? starterGear(), vitalsFormula: 3 as const };
  const [tab, setTab] = useState("overview");
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  const sideTab = tab === "overview" || tab === "stats" ? "gear" : tab;
  const {
    mine
  } = useControl();
  const {
    requireAdmin,
    dialog: adminDialog
  } = useAdminGate();
  const {
    setOrigin
  } = useRankTheme();
  const [clerk, setClerk] = useState(false);
  const [breakPick, setBreakPick] = useState(false);
  const ruleBook = useGameRules();
  const viewAs = useViewAs();
  const gmEdit = Boolean(clerk && ruleBook.data?.gmEdit) && viewAs === "off";
  const asMine = viewAs === "owner" || (viewAs === "off" && mine);
  const editing = rawEditing && viewAs === "off";
  const vitalsLocked = !asMine && !gmEdit;
  if (ruleBook.data?.partTune) setPartTune(ruleBook.data.partTune);
  if (ruleBook.data?.partBase) setPartBase(ruleBook.data.partBase);
  if (ruleBook.data?.partRates) setPartRates(ruleBook.data.partRates);
  setPartFormula(ruleBook.data?.hpMode === "parts");
  if (ruleBook.data?.stressTune) setStressTune(ruleBook.data.stressTune);
  const rest = sheetRestBaseline(character);
  const partyIds = usePartyIds();
  const sheetConnected = useSheetConnected();
  useEffect(() => {
    setClerk(isAdminUnlocked());
  }, []);
  useEffect(() => {
    setOrigin(character.origin || "");
    return () => setOrigin("");
  }, [character.origin, setOrigin]);
  const spellBook = useQuery({
    queryKey: ["spell-book"],
    queryFn: () => listSpellBookFn(),
    staleTime: 6e4
  });
  if (spellBook.data) installSpellBook(spellBook.data);
  const facts = useMemo(() => [character.occupation, character.affiliation, character.age ? `${character.age}歲` : "", character.gender, character.physique, character.height].filter(Boolean), [character]);
  function openLook() {
    if (!asMine && !gmEdit && viewAs !== "guest" && !clerk) {
      toast.error("只有自己的角色能進更衣室");
      return;
    }
    setLookOpen(true);
  }
  function requestClerk() {
    if (asMine || (viewAs === "off" && ruleBook.data?.gmEdit)) {
      if (!asMine) {
        requireAdmin(() => {
          setClerk(true);
          onEdit();
        });
        return;
      }
      onEdit();
      return;
    }
    requireAdmin(() => {
      setClerk(true);
      toast.error("先打開左下角的編輯");
    });
  }
  useEffect(() => {
    const onEditReq = () => requestClerk();
    window.addEventListener("velenka-edit-character", onEditReq);
    return () => window.removeEventListener("velenka-edit-character", onEditReq);
  });
  function setResource(field, current, max) {
    if (vitalsLocked) return;
    if (field === "knowledge" && max == null) {
      const cap = knowledgePointMax(character) ?? character.knowledge.max;
      const next = Math.max(0, Math.round(current));
      const used = cap > 0 ? Math.min(cap, next) : Math.min(99, next);
      if (editing) {
        onPatch(c => applyResource(c, field, {
          current: used,
          max: cap
        }));
        return;
      }
      onStat(field, used);
      return;
    }
    if (editing) {
      onPatch(c => applyResource(c, field, {
        current,
        max
      }));
      return;
    }
    if (field === "stress" && max == null && current > (character.stress?.max ?? 0) && (character.stress?.max ?? 0) > 0) {
      setBreakPick(true);
      if (tab !== "overview") setTab("overview");
      window.setTimeout(() => {
        document.getElementById("char-stress")?.scrollIntoView({
          behavior: "smooth",
          block: "center"
        });
      }, 40);
      return;
    }
    onStat(field, current);
  }
  function commitBreak(scene) {
    setBreakPick(false);
    onPlayPatch(c => {
      const next = applyStressBreak(c, scene);
      const ev = latestStressBreak(next);
      const spent = Math.max(0, Math.round(c.stressTemp || 0));
      if (ev?.kind === "snap") firePartySnap(next, partyIds);
      toast(ev?.title ?? "壓力爆發", {
        description: ev ? spent > 0 ? `臨時壓力 ${spent} 用完，上限再 −1，現在 ${next.stress.max}。能量上限 +1。${ev.detail}` : `壓力上限 −1，能量上限 +1。${ev.detail}` : "能量上限 +1，壓力上限 −1，壓力歸零。"
      });
      return next;
    });
  }
  function restNow() {
    if (vitalsLocked) return;
    setAskRest(true);
  }
  function confirmRest() {
    setAskRest(false);
    onPlayPatch(c => applyRest(c, sheetRestBaseline(c)));
    toast("已休息");
  }
  const strain = Math.max(0, Math.min(4, 4 - Math.round(character.stress.max)));
  const hpNow = Math.round(character.hp.current);
  const bleed = Math.max(0, Math.min(10, Math.round(character.hp.max) - hpNow));
  const hurt = hpNow <= 0 ? undefined : hpNow <= 2 ? "dying" : hpNow <= 4 ? "pain" : undefined;
  const worn = (character.energy?.max ?? 0) > 0 && Math.round(character.energy?.current ?? 0) <= 2 ? "tired" : undefined;
  const [shock, setShock] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const lookPushed = useRef(false);
  useEffect(() => {
    if (!lookOpen) return;
    window.history.pushState({ wardrobe: character.tabId }, "");
    lookPushed.current = true;
    const onPop = () => {
      lookPushed.current = false;
      setLookOpen(false);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (lookPushed.current) {
        lookPushed.current = false;
        window.history.back();
      }
    };
  }, [lookOpen, character.tabId]);
  const [askRest, setAskRest] = useState(false);
  const bodySrc = character.wornBody || character.bodyPortrait || "";
  if (bodySrc) preloadBody(bodySrc);
  const breakScare = useQuery({
    queryKey: ["break-scare"],
    queryFn: () => getBreakScareFn(),
    refetchInterval: 15_000,
  });
  const breakScareOn = Boolean(breakScare.data?.enabled && breakScare.data?.hasImage);
  const prevStressMax = useRef(null);
  const pendingShock = useRef(false);
  useEffect(() => {
    const next = character.stress.max;
    const prev = prevStressMax.current;
    prevStressMax.current = next;
    if (prev == null || next >= prev) return;
    pendingShock.current = true;
  }, [character.stress.max]);
  useEffect(() => {
    if (!pendingShock.current || !breakScare.data) return;
    pendingShock.current = false;
    if (breakScareOn) return;
    setShock(true);
    const timer = window.setTimeout(() => setShock(false), 420);
    return () => window.clearTimeout(timer);
  }, [breakScare.data, breakScareOn, character.stress.max]);
  function jumpTo(id) {
    const go = () => {
      document.getElementById(id)?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    };
    if (tab !== "overview") {
      setTab("overview");
      window.setTimeout(go, 50);
      return;
    }
    go();
  }
  return <div className={cn("char-page flex min-h-full min-w-0 flex-col", wide && "h-[calc(100dvh-var(--desk-rail-h))] min-h-0", shock && "is-shock")} data-strain={strain || undefined} data-bleed={bleed || undefined} data-hurt={hurt} data-wear={worn} style={{
    "--strain": strain,
    "--bleed": bleed
  }}><BreakScareWatch tabId={character.tabId} breakEvent={(() => { const ev = latestStressBreak(character); return ev ? { id: ev.id, at: ev.at } : null; })()} /><div className="chrome-bar sticky z-20 w-full min-w-0 bg-bg/88 backdrop-blur-md"><header className="flex items-center gap-2 px-3 py-2.5">{editing ? <button type="button" aria-label="取消編輯" onClick={onCancel} className="flex size-11 items-center justify-center rounded-[var(--radius-sm)] text-fg transition-colors hover:bg-elevated"><X className="size-5" /></button> : <Link to="/roster" aria-label="返回" className="flex size-11 items-center justify-center rounded-[var(--radius-sm)] text-fg transition-colors hover:bg-elevated"><ArrowLeft className="size-5" /></Link>}<MiniFace character={character} onOpen={openLook} /><MiniVitals character={character} onJump={jumpTo} /><Link to="/card-sketch" className="shrink-0 text-xs text-accent underline">示意圖</Link>{editing ? <button type="button" onClick={onSave} disabled={saving} className="flex h-11 items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3 text-sm text-accent-fg disabled:opacity-50"><Check className="size-4" />儲存</button> : <>{gmEdit ? <button type="button" onClick={onEdit} className="flex h-11 items-center rounded-[var(--radius-sm)] border border-border px-3 text-sm">改</button> : null}<IdCardExport character={character} /><PartyPhotoExport current={character} /></>}</header>{footer}</div><div className={cn("flex min-h-0 flex-1 flex-col", wide && "grid grid-cols-3")}>{wide ? <aside className="min-w-0 overflow-y-auto border-r border-border pb-8"><OverviewTab character={sheet} facts={facts} editing={editing} onPatch={onPatch} onPortrait={onPortrait} onBody={onBody} replacePortrait={gmEdit} setResource={setResource} restBaseline={rest} onRest={restNow} vitalsLocked={vitalsLocked} onPlayPatch={onPlayPatch} breakPick={breakPick} clerk={clerk} onBreakPick={commitBreak} onBreakCancel={() => setBreakPick(false)} onOpenLook={openLook} /></aside> : null}{wide ? <aside className="min-w-0 overflow-y-auto border-r border-border pb-8"><StatsTab character={character} editing={editing} onPatch={onPatch} /></aside> : null}<div className="flex min-h-0 min-w-0 flex-1 flex-col">{wide ? <div className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2">{TABS.filter(item => item.id !== "overview" && item.id !== "stats").map(item => {
            const active = sideTab === item.id;
            const Icon = item.icon;
            return <button key={item.id} type="button" onClick={() => setTab(item.id)} className={cn("flex h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] px-3 text-sm", active ? "bg-elevated text-fg" : "text-muted")}><Icon className="size-4" />{item.label}</button>;
          })}</div> : null}<div className={cn("min-h-0 flex-1 overflow-y-auto", wide ? "pb-8" : "pb-28")}><FolderInsert kind={INSERT_KIND[wide ? sideTab : tab]} en={INSERT_KIND[wide ? sideTab : tab] === "dossier" ? character.citizenId ? `公民號碼 - ${character.citizenId.toUpperCase()}` : "公民號碼" : undefined} zh={INSERT_KIND[wide ? sideTab : tab] === "dossier" ? "" : undefined}>{!sheetConnected ? <article className="slip mx-4 mt-4"><p className="slip-index">SYNC-00</p><p className="font-serif text-lg">尚未接通寫回 Sheet</p><p className="mt-1 text-sm leading-relaxed text-muted">管理員接通一次就好，之後所有裝置都會自動寫回。手機不會彈窗。</p><Link to="/hub" className="mt-3 flex h-11 w-full items-center justify-center rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg">去 GM 房間接通</Link></article> : null}{!wide && tab === "overview" && <OverviewTab character={sheet} facts={facts} editing={editing} onPatch={onPatch} onPortrait={onPortrait} onBody={onBody} replacePortrait={gmEdit} setResource={setResource} restBaseline={rest} onRest={restNow} vitalsLocked={vitalsLocked} onPlayPatch={onPlayPatch} breakPick={breakPick} clerk={clerk} onBreakPick={commitBreak} onBreakCancel={() => setBreakPick(false)} onOpenLook={openLook} />}{!wide && tab === "stats" && <StatsTab character={character} editing={editing} onPatch={onPatch} />}{(wide ? sideTab : tab) === "gear" && <GearTab character={sheet} editing={editing} locked={vitalsLocked} onPatch={onPatch} onGear={onGear} onPackAdd={onPackAdd} />}{(wide ? sideTab : tab) === "magic" && <MagicTab character={character} editing={editing} onPatch={onPatch} setResource={setResource} vitalsLocked={vitalsLocked} />}{(wide ? sideTab : tab) === "traits" && <TraitsTab character={character} editing={editing} onPatch={onPatch} />}{(wide ? sideTab : tab) === "bonds" && <BondsTab character={character} editing={editing} onPatch={onPatch} clerk={clerk || editing} />}{(wide ? sideTab : tab) === "journal" && <JournalTab character={character} editing={editing} locked={vitalsLocked} onPlayPatch={onPlayPatch} />}{(wide ? sideTab : tab) === "other" && <GachaTab character={character} />}</FolderInsert></div></div></div>{!wide ? <nav className="folder-tabstrip chrome-bar-top fixed bottom-0 left-1/2 z-20 w-full max-w-lg -translate-x-1/2 bg-bg/92 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md"><ul className="flex">{TABS.map(item => {
          const active = tab === item.id;
          const Icon = item.icon;
          return <li key={item.id}><button type="button" onClick={() => setTab(item.id)} className={cn("relative flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[10px] tracking-wide transition-colors", active ? "is-active text-fg" : "text-subtle")}><Icon className="size-4" strokeWidth={active ? 2.2 : 1.8} />{item.label}</button></li>;
        })}</ul></nav> : null}{lookOpen ? createPortal(<LookBoard character={character} manage={(gmEdit || clerk) && viewAs === "off"} onBody={onBody} onZoom={onZoom} onMotion={onMotion} onChange={next => onPlayPatch(() => next)} onClose={() => setLookOpen(false)} />, document.body) : null}{askRest ? <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 sm:items-center" role="dialog" aria-modal="true"><article className="w-full max-w-sm rounded-[var(--radius-sm)] bg-bg px-4 py-4 shadow-lg"><p className="font-serif text-lg">確定要休息？</p><div className="mt-4 grid grid-cols-2 gap-2"><button type="button" onClick={() => setAskRest(false)} className="h-11 rounded-[var(--radius-sm)] border border-border text-sm">取消</button><button type="button" onClick={confirmRest} className="h-11 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg">休息</button></div></article></div> : null}{adminDialog}</div>;
}
function MiniFace({
  character,
  onOpen
}) {
  const hp = Math.round(character.hp.current);
  const hpMax = Math.max(0, Math.round(character.hp.max));
  const hpRatio = hpMax > 0 ? hp / hpMax : 0;
  const hpLines = hp <= 0 || hpMax <= 0 ? [] : hpRatio <= 0.3 ? ["快不行了", "撐不住了", "救我"] : hpRatio <= 0.6 ? ["好痛", "好痛啊", "痛…"] : [];
  const stressCur = Math.round(character.stress.current);
  const stressMax = Math.round(character.stress.max);
  const stressLines = stressMax > 0 && stressCur >= stressMax ? ["誰…", "別回頭", "醒來"] : [];
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick(n => n + 1), 16800);
    return () => window.clearInterval(id);
  }, []);
  const lines = (() => {
    if (hpLines.length && stressLines.length) return [hpLines[tick % hpLines.length], stressLines[tick % stressLines.length]];
    const pool = hpLines.length ? hpLines : stressLines;
    if (pool.length <= 2) return pool;
    const a = tick % pool.length;
    return [pool[a], pool[(a + 1) % pool.length]];
  })();
  return <div className="mini-face"><button type="button" aria-label="進入更衣室" onClick={onOpen} className="char-photo-plate mini-face-plate"><span className="char-tear-rim" aria-hidden /><div className="char-photo-face mini-face-pic">{character.wornZoom || character.zoomPortrait || character.portrait || character.tabId ? <StickyPortrait id={character.tabId} src={character.wornZoom || character.zoomPortrait || character.portrait} alt={character.name} fallback={character.name} className="size-11 object-cover object-center" /> : <div className="flex size-11 items-center justify-center bg-elevated font-serif text-sm text-subtle">{character.name.slice(0, 1)}</div>}</div><span className="char-tear is-1" aria-hidden /><span className="char-tear is-2" aria-hidden /><span className="char-tear is-3" aria-hidden /><span className="char-tear is-4" aria-hidden /></button>{lines.length > 0 ? <span className="mini-talk" aria-hidden>{lines.map((line, index) => <b key={`${line}-${index}`}>{line}</b>)}</span> : null}</div>;
}
function MiniVitals({
  character,
  onJump
}) {
  const items = [{
    label: "生命",
    tone: "hp",
    res: character.hp,
    id: "char-hp"
  }, {
    label: "能量",
    tone: "energy",
    res: character.energy,
    id: "char-energy"
  }, {
    label: "壓力",
    tone: "stress",
    res: character.stress,
    id: "char-stress"
  }];
  return <div className="mini-vitals">{items.map(item => {
      const current = Math.round(item.res?.current ?? 0);
      const max = Math.round(item.res?.max ?? 0);
      const ratio = Math.min(1, Math.max(0, current / Math.max(max, 1)));
      return <button key={item.tone} type="button" className={`mini-vital is-${item.tone}`} onClick={() => onJump(item.id)} aria-label={`回到${item.label}`}><em>{item.label}</em><b>{current}<i>/{max}</i></b><span className="mini-vital-track"><span style={{
            width: `${ratio * 100}%`
          }} /></span></button>;
    })}</div>;
}
function OverviewTab({
  character,
  facts,
  editing,
  onPatch,
  setResource,
  restBaseline,
  onRest,
  vitalsLocked,
  onPlayPatch,
  breakPick = false,
  clerk = false,
  onPortrait,
  onBreakPick,
  onBreakCancel,
  onOpenLook
}) {
  const [sceneOpen, setSceneOpen] = useState(false);
  const [bgZoom, setBgZoom] = useState(false);
  const [bioOpen, setBioOpen] = useState(() => { try { return window.localStorage.getItem("velenka-card-bio-open") !== "0"; } catch { return true; } });
  const shield = character.gear?.shield;
  const shieldDurability = shield
    ? `${shieldSizeLabel(shield.size)}耐久 ${shield.durability}/${SHIELDS[shield.size].durability}${shield.equipped ? "" : " · 已卸下"}`
    : undefined;
  const [harmPart, setHarmPart] = useState<PartKey | null>(null);
  const selectedPart = character.vitalsFormula === 3 && !vitalsLocked ? harmPart : null;

  function commitHarm(action: SheetAction) {
    if (vitalsLocked) return { error: "只有角色主人或 GM 能扣血" };
    const preview = applySheetAction(character, action, {});
    if ("error" in preview) return preview;
    if (preview.character.hp.current === character.hp.current) {
      toast("這一下被護甲或盾牌擋住，生命沒有減少");
    }
    onPlayPatch((current: Character) => {
      const result = applySheetAction(current, action, {});
      return "error" in result ? current : result.character;
    });
  }
  const wardrobe = useQuery({
    queryKey: ["wardrobe"],
    queryFn: () => listWardrobeFn(),
    enabled: sceneOpen
  });
  const scene = character.downtime?.look?.scene || "";
  const forcedLook = useQuery({
    queryKey: ["forced-look", character.tabId],
    queryFn: () => getForcedLookFn({ data: { tabId: character.tabId } }),
    refetchInterval: 15000,
  });
  const gmScene = forcedLook.data ?? null;
  const defaultBg = defaultBackgroundFor(character);
  const bgUnlocks = useQuery({
    queryKey: ["bg-unlocks", character.tabId],
    queryFn: () => getBgUnlocksFn({ data: { tabId: character.tabId } }),
    refetchInterval: 15000,
  });
  const visitedSrcs = new Set((bgUnlocks.data ?? []).map((row) => row.src));
  const sceneShown = gmScene?.bgSrc ? sceneSrc(gmScene.bgSrc) : scene === "none" ? "" : sceneSrc(scene) || defaultBg?.src || "";
  const fxShown = gmScene?.fx ? gmScene.fx : character.downtime?.look?.fx;
  const framedFace = Boolean(character.wornZoom || character.zoomPortrait);
  const framedBody = Boolean(character.wornBody || character.bodyPortrait);
  const place = 50;
  const zoom = framedFace ? 1 : 1.5;
  const zoomX = 50;
  const zoomY = framedFace ? 50 : 30;
  const bodyScale = framedBody ? 1 : 1.5;
  const bodyY = 50;
  const edgeMode = character.downtime?.look?.edge === "white" ? "white" : character.downtime?.look?.edge ? "black" : "off";
  const edgeClass = edgeMode === "white" ? "figure-edge-white absolute inset-0" : edgeMode === "black" ? "figure-edge absolute inset-0" : "absolute inset-0";
  const rules = useGameRules();
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => getAccountFn()
  });
  const heldLooks = character.downtime?.look?.unlocked ?? [];
  const openScenes = (wardrobe.data ?? []).filter(row => {
    if (row.kind !== "背景") return false;
    if (isSeriesBaseSrc(row.src)) return false;
    if (row.src && row.src === scene) return true;
    if (isPresetSceneSrc(row.src)) return false;
    if ((character.downtime?.look?.blocked ?? []).includes(row.id) || (account.data?.ledger.blockedLooks ?? []).includes(row.id)) return false;
    if (row.src && visitedSrcs.has(row.src)) return true;
    if ((account.data?.ledger.looks ?? []).includes(row.id)) return true;
    return heldLooks.includes(row.id);
  });
  // 預設地點＋去過嘅地點（地區圖／GM 圖）唔喺更衣室清單入面，補入 picker；未去過只出暗影。
  const wardrobeSrcs = new Set(openScenes.map((row) => row.src).filter(Boolean));
  const extraScenes = [
    ...(bgUnlocks.data ?? [])
      .filter((row) => !isSeriesBaseSrc(row.src) && !wardrobeSrcs.has(row.src))
      .map((row) => ({ id: `visited-${row.src}`, name: DISTRICT_SCENES.find((item) => item.src === row.src)?.label || row.label || "去過的地點", src: row.src })),
  ];
  const lockedScenes = DISTRICT_SCENES.filter(
    (item) => !isSeriesBaseSrc(item.src) && !visitedSrcs.has(item.src) && item.src !== scene,
  );
  const openFigures = new Set(account.data?.ledger.figures ?? []);
  const stratumFig = figureForGroup("stratum", character.origin || "");
  const bySeries = rules.data?.hpBySeries !== false;
  const figureUnlocked = (index: number) => {
    if (HP_FIGURES[index]?.group !== "stratum") return false;
    if (bySeries && index === stratumFig) return true;
    return openFigures.has(index);
  };
  const savedFig = character.hpFigure ?? -1;
  const commonFig = HP_FIGURES.findIndex((fig) => fig.label === "平民");
  const figureNow = savedFig >= 0 && figureUnlocked(savedFig) ? savedFig : stratumFig >= 0 ? stratumFig : commonFig >= 0 ? commonFig : 0;
  const inkIndex = character.downtime?.look?.inkIndex ?? -1;
  const storedFont = character.downtime?.look?.fontIndex;
  const fontIndex = storedFont == null || storedFont < 0 ? 0 : storedFont;
  const ink = inkIndex >= 0 ? rules.data?.colors[inkIndex] : "";
  const font = rules.data?.fonts[fontIndex] || "\"Noto Serif TC\", serif";
  const partsMode = rules.data?.hpMode === "parts";
  const partCapsNow = partCaps(bodySkillValue(character), guardSkillValue(character));
  const wounds = partDebuff(resolvePartMarks(character.parts, character.hp.current, character.hp.max, character.partMarks, character));
  const newSkills = Boolean(character.gear) || character.vitalsFormula === 3;
  const penalty = newSkills ? 0 : armorPenalty(character.armors);
  const moveShown = cardMovement(character);
  const jumpShown = cardJump(character, wounds.jump, wounds.jumpZero);
  const initShown = cardInitiative(character, penalty, wounds.initiative);
  const energyBoost = restBaseline && (character.energy?.max ?? 0) > restBaseline.energyMax ? (character.energy?.max ?? 0) - restBaseline.energyMax : 0;
  return <section className="stagger-in px-4 pt-4">{bgZoom && sceneShown ? <button type="button" aria-label="關閉背景大圖" onClick={() => setBgZoom(false)} className="fixed inset-0 z-[90] flex items-center justify-center bg-black/90 p-3"><img src={sceneShown} alt="" className="max-h-full max-w-full object-contain" /></button> : null}<div id="char-portrait" className="char-anchor"><FileFrame tone="photo" className="char-photo overflow-hidden rounded-[var(--radius-xl)] bg-elevated shadow-[var(--shadow-card)]"><div className="char-photo-plate"><span className="char-tear-rim" aria-hidden /><button type="button" onClick={onOpenLook} className="char-photo-face grid aspect-square w-full grid-cols-2"><span className="relative block h-full overflow-hidden">{sceneShown ? <img src={sceneShown} alt="" className="absolute inset-0 size-full object-cover object-center" /> : null}{character.wornBody || character.bodyPortrait || character.portrait ? <span className={edgeClass}><StickyPortrait priority="high" id={character.tabId} src={character.wornBody || character.bodyPortrait || character.portrait} alt="" fallback={character.name} className="absolute inset-0 size-full origin-center object-contain object-center" style={{
                  transform: `translate(${(place - 50) * .7}%, ${bodyY - 50}%) scale(${bodyScale})`
                }} /></span> : <span className="flex h-full items-center justify-center font-serif text-4xl text-subtle">{character.name.slice(0, 1)}</span>}<DressFx id={fxShown} /></span><span className="relative block h-full overflow-hidden border-l border-white/20">{sceneShown ? <img src={sceneShown} alt="" className="absolute inset-0 size-full object-cover object-center" /> : null}{character.wornZoom || character.zoomPortrait || character.portrait ? <span className={edgeClass}><StickyPortrait id={`${character.tabId}:zoom`} src={character.wornZoom || character.zoomPortrait || character.portrait} alt={character.name} fallback={character.name} className="absolute inset-0 size-full origin-center object-cover object-center" style={closeupStyle(zoom, zoomX, zoomY)} /></span> : <span className="flex h-full items-center justify-center text-xs text-subtle">沒有特寫</span>}<DressFx id={fxShown} /></span></button><span className="char-tear is-1" aria-hidden /><span className="char-tear is-2" aria-hidden /><span className="char-tear is-3" aria-hidden /><span className="char-tear is-4" aria-hidden /></div><span className="char-talk is-pain" aria-hidden><b>好痛</b><b>好痛啊</b><b>痛…</b></span><span className="char-talk is-dying" aria-hidden><b>快不行了</b><b>撐不住了</b><b>救我</b></span><span className="char-hallucination" aria-hidden><i>他在看你</i><i>醒來</i><i>不是這裡</i><i>聽</i><i>別回頭</i><i>出去</i><i>檔案是假的</i><i>你還記得嗎</i><i>開門</i><i>誰</i><i>冷</i><i>名字</i></span><div className="portrait-shade pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-5 pt-16" style={{
          ["--photo-ink"]: ink || undefined,
          ["--photo-font"]: font || undefined
        }}><h1 className={cn("photo-ink font-serif text-4xl leading-none tracking-tight", character.nameBlood && "name-blood")}>{character.name}</h1>{!editing && (character.occupation || character.affiliation) ? <p className="photo-ink mt-2 text-sm leading-snug">{[character.occupation, character.affiliation].filter(Boolean).join(" · ")}</p> : null}{!editing && (character.age || character.gender || character.height || character.physique) ? <p className="photo-ink mt-0.5 text-sm leading-snug">{[character.age ? `${character.age}歲` : "", character.gender, character.height, character.physique].filter(Boolean).join(" · ")}</p> : null}</div>{sceneShown ? <button type="button" aria-label="放大背景" onClick={() => setBgZoom(true)} className="absolute right-[4.5rem] top-3 z-20 rounded-[var(--radius-sm)] bg-bg/75 px-2 py-1 text-[11px]">⛶</button> : null}<button type="button" onClick={() => setSceneOpen(open => !open)} className="absolute right-3 top-3 z-20 rounded-[var(--radius-sm)] bg-bg/75 px-2 py-1 text-[11px]">{gmScene ? "GM 場景中" : "背景"}</button>{clerk && onPortrait ? <PortraitPick onPick={onPortrait} className="left-3 right-auto top-3" /> : null}</FileFrame>{sceneOpen ? <div className="mt-2">{gmScene ? <p className="mb-1 rounded-[var(--radius-sm)] bg-elevated px-2 py-1.5 text-[11px] text-muted">GM 場景中{gmScene.bgLabel ? `：${gmScene.bgLabel}` : ""}，暫時取代你嘅背景／特效；你自己嘅設定冇改，GM 停咗就還原。</p> : null}<p className="mb-1 text-[11px] text-muted">已解鎖的背景</p>{openScenes.length === 0 && extraScenes.length === 0 ? <p className="text-xs text-muted">還沒有解鎖的背景，去過的地點會在這裏出現。</p> : null}<div className="grid grid-cols-4 gap-2"><button type="button" onClick={() => onPlayPatch(current => wearLook(current, {
              scene: "none"
            }))} className="h-14 rounded-[var(--radius-sm)] border border-border text-[11px] text-muted">無</button>{openScenes.map(item => {
              const src = item.src || wardrobePath(item.id, false, item.updatedAt);
              const on = scene === src || sceneShown === src;
              return <button key={item.id} type="button" onClick={() => onPlayPatch(current => wearLook(current, {
                scene: src
              }))} className={on ? "overflow-hidden rounded-[var(--radius-sm)] border-2 border-fg" : "overflow-hidden rounded-[var(--radius-sm)] border border-border"}><img src={src} alt="" className="h-10 w-full object-cover" /><span className="block truncate px-1 py-0.5 text-center text-[10px]">{item.name}</span></button>;
            })}{extraScenes.map(item => {
              const on = scene === item.src || (!scene && sceneShown === item.src);
              return <button key={item.id} type="button" onClick={() => onPlayPatch(current => wearLook(current, {
                scene: item.src
              }))} className={on ? "overflow-hidden rounded-[var(--radius-sm)] border-2 border-fg" : "overflow-hidden rounded-[var(--radius-sm)] border border-border"}><img src={item.src} alt="" className="h-10 w-full object-cover" /><span className="block truncate px-1 py-0.5 text-center text-[10px]">{item.name}</span></button>;
            })}{lockedScenes.map(item => <div key={item.id} aria-disabled="true" className="overflow-hidden rounded-[var(--radius-sm)] border border-border opacity-70"><img src={item.src} alt="" className="h-10 w-full object-cover brightness-[0.12] saturate-0" /><span className="block truncate px-1 py-0.5 text-center text-[10px] text-muted">{item.label} · 未解鎖</span></div>)}</div></div> : null}</div>{editing && <div className="mt-4"><label className="kicker">姓名</label><EditableText editing value={character.name} aria-label="姓名" onChange={name => onPatch(c => ({
        ...c,
        name
      }))} className="mt-1 font-serif text-xl" /><div className="mt-3 grid grid-cols-2 gap-2">{FACT_FIELDS.map(([label, key]) => <label key={key} className="block text-xs text-subtle">{label}<EditableText editing value={character[key]} onChange={v => onPatch(c => ({
            ...c,
            [key]: v
          }))} className="mt-1" /></label>)}</div></div>}{(character.downtime?.titleUnlocked ?? []).length > 0 ? <div className="mt-3 flex flex-wrap gap-1.5">{(character.downtime?.titleUnlocked ?? []).map(title => {
        const worn = character.downtime?.titleWorn ?? [];
        const on = worn.includes(title);
        return <button key={title} type="button" disabled={!on && worn.length >= 3} onClick={() => onPlayPatch(current => wearTitles(current, on ? worn.filter(row => row !== title) : [...worn, title]))} className={on ? "stamp" : "stamp opacity-45"}>{title}</button>;
      })}</div> : null}<div className="mt-5 space-y-2"><div id="char-hp" className="char-anchor">{character.vitalsFormula === 3 || partsMode ? <BodyHp hp={character.hp} parts={character.parts} armor={character.armor} idles={rules.data?.hpIdles} dances={rules.data?.hpDances} dance={character.dollDance} onDance={vitalsLocked ? undefined : dollDance => onPlayPatch(current => ({ ...current, dollDance }))} joints={rules.data?.hpJoints} lookOn={rules.data?.dollFaceOn !== false} dollStyle={character.dollLook ?? ""} onDollStyle={vitalsLocked ? undefined : dollLook => onPlayPatch(current => ({ ...current, dollLook }))} portrait={stablePortraitUrl(character.tabId, character.wornZoom || character.zoomPortrait || character.portrait) || character.wornZoom || character.zoomPortrait || character.portrait || ""} ownedLooks={[...(account.data?.ledger.looks ?? []), ...(character.downtime?.look?.unlocked ?? [])].filter((id) => !(character.downtime?.look?.blocked ?? []).includes(id) && !(account.data?.ledger.blockedLooks ?? []).includes(id))} blockedLooks={[...(character.downtime?.look?.blocked ?? []), ...(account.data?.ledger.blockedLooks ?? [])]} figure={figureNow} face={character.figureFace} hurtNote={rules.data?.hurtDebuff} crippleNote={rules.data?.crippleDebuff} locked={vitalsLocked} editing={editing} canEdit={!vitalsLocked} name={character.name} rank={character.origin || character.occupation || ""} lines={character.dollTalk} onLines={vitalsLocked ? undefined : dollTalk => onPlayPatch(current => ({ ...current, dollTalk }))} onFigure={vitalsLocked ? undefined : hpFigure => onPlayPatch(current => ({
          ...current,
          hpFigure
        }))} onFace={figureFace => onPlayPatch(current => ({
          ...current,
          figureFace
        }))} figureAllow={figureUnlocked} figureOpen={figureUnlocked} caps={character.vitalsFormula === 3 ? partMaxFromBody(baseBodyValue(character)) : partCapsNow} parallelTotal={character.vitalsFormula === 3 ? { current: character.hp.current, max: character.hp.max } : undefined} shieldDurability={shieldDurability} partAp={character.vitalsFormula === 3 ? partApOf(character) : undefined} selectedPart={selectedPart} damagePanel={selectedPart && <HarmPanel key={selectedPart} character={character} part={selectedPart} onClose={() => setHarmPart(null)} onCommit={commitHarm} />} onMinus={character.vitalsFormula === 3 && !vitalsLocked ? setHarmPart : undefined} onPlus={character.vitalsFormula === 3 && !vitalsLocked ? (id) => { const action = { kind: "restore", id: `restore-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, part: id }; onPlayPatch((current) => { const result = applySheetAction(current, action, {}); return "error" in result ? current : result.character; }); } : undefined} stress={character.stress} traits={character.traits} fxHp={rules.data?.fxHp !== false} fxStress={rules.data?.fxStress !== false} onChange={(parts, current, marks) => onPlayPatch(currentCharacter => ({
          ...currentCharacter,
          parts,
          partMarks: marks,
          hp: {
            ...currentCharacter.hp,
            current,
            max: sumParts(partCapsNow)
          }
        }))} onMaxChange={max => setResource("hp", character.hp.current, max)} /> : <ResourceMeter resource={character.hp} tone="hp" editing={editing} locked={vitalsLocked} onChange={v => setResource("hp", v)} onMaxChange={max => setResource("hp", character.hp.current, max)} />}</div><div className="grid grid-cols-3 gap-2"><div id="char-energy" className="char-anchor min-w-0"><ResourceMeter resource={character.energy} tone="energy" editing={editing} boost={energyBoost} locked={vitalsLocked} dense onChange={v => setResource("energy", v)} onMaxChange={max => setResource("energy", character.energy.current, max)} /></div><div id="char-stress" className="char-anchor min-w-0"><ResourceMeter resource={character.stress} tone="stress" editing={editing} breakOnMax={!editing} temp={character.stressTemp ?? 0} locked={vitalsLocked} dense onChange={v => setResource("stress", v)} onMaxChange={max => setResource("stress", character.stress.current, max)} /></div><div className="min-w-0"><ResourceMeter resource={{
            ...character.knowledge,
            label: "知識點",
            max: knowledgePointMax(character) || character.knowledge.max || 99
          }} tone="knowledge" editing={editing} locked={vitalsLocked} dense fullText="已用完" onChange={v => setResource("knowledge", v)} /></div></div></div>{breakPick && onBreakPick ? <StressBreakChooser onPick={onBreakPick} onCancel={onBreakCancel ?? (() => {})} /> : null}<SpecialPools character={character} locked={vitalsLocked} onPlayPatch={onPlayPatch} />{!editing ? <StressSnapBanner tabId={character.tabId} locked={vitalsLocked} onFail={() => setResource("stress", character.stress.current + 1)} /> : null}{!editing ? <StressBreakPanel character={character} locked={vitalsLocked} onPlayPatch={onPlayPatch} /> : null}{!editing ? <StatusBoard character={character} hurtNote={rules.data?.hurtDebuff} crippleNote={rules.data?.crippleDebuff} /> : null}<div className="mt-3 grid grid-cols-2 gap-2 text-sm text-fg"><label className="slip flex items-center justify-between px-3 py-2.5"><span className="whitespace-nowrap text-sm"><GmLine id="stat.move" fallback="移動力" />{moveShown.zone ? <span className="mt-0.5 block text-xs text-subtle">1 Zone</span> : null}</span><EditableNumber editing={editing && !moveShown.zone} value={moveShown.value} onChange={move => onPatch(c => ({
          ...c,
          move
        }))} displayClassName="text-fg" /></label><label className="slip flex items-center justify-between px-3 py-2.5"><span className="whitespace-nowrap text-sm"><GmLine id="stat.jump" fallback="跳躍" />{!editing && !newSkills && (wounds.jumpZero || wounds.jump !== 0) ? <span className="mt-0.5 block text-xs text-weak-fg">{wounds.jumpZero ? "雙腳重傷" : `部位 ${formatPenalty(wounds.jump)}`}</span> : null}</span><EditableNumber editing={editing} value={editing ? character.jump : jumpShown} onChange={jump => onPatch(c => ({
          ...c,
          jump
        }))} displayClassName="text-fg" /></label><label className="slip col-span-2 flex items-center justify-between px-3 py-2.5"><span className="whitespace-nowrap text-sm">Morale 士氣</span>{editing ? <EditableNumber editing value={Math.max(0, Math.min(99, Math.round(Number(character.morale) || 0)))} aria-label="Morale 士氣" onChange={morale => onPatch(c => ({ ...c, morale: Math.max(0, Math.min(99, Math.round(Number(morale) || 0))) }))} className="w-14" displayClassName="text-fg" /> : <span className="font-serif text-base tabular-nums text-fg">{Math.max(0, Math.min(99, Math.round(Number(character.morale) || 0)))}</span>}</label><label className="slip flex items-center justify-between px-3 py-2.5"><span className="whitespace-nowrap text-sm"><GmLine id="stat.lead" fallback="領導" /></span>{editing ? <span className="flex items-center gap-1 text-fg"><EditableNumber editing value={character.leadership.current} aria-label="現在領導" onChange={current => onPatch(c => applyResource(c, "leadership", {
            current
          }))} className="w-14" displayClassName="text-fg" /><span className="text-subtle">/</span><EditableNumber editing value={character.leadership.max} aria-label="最大領導" onChange={max => onPatch(c => applyResource(c, "leadership", {
            max
          }))} className="w-14" displayClassName="text-fg" /></span> : <span className="font-serif text-base tabular-nums text-fg">{character.leadership.current}<span className="text-sm text-subtle">/{character.leadership.max}</span></span>}</label><label className="slip flex items-center justify-between px-3 py-2.5"><span className="whitespace-nowrap text-sm"><GmLine id="stat.init" fallback="先攻" />{initShown.source === "dodge" ? <span className="mt-0.5 block text-xs text-subtle">閃避／反應</span> : (penalty !== 0 || wounds.initiative !== 0) && <span className="mt-0.5 block text-xs text-weak-fg">{penalty !== 0 ? `靈巧 ${formatPenalty(penalty)}` : ""}{wounds.initiative !== 0 ? ` 部位 ${formatPenalty(wounds.initiative)}` : ""}</span>}</span>{editing && initShown.source !== "dodge" ? <EditableNumber editing value={character.initiative} onChange={initiative => onPatch(c => ({
          ...c,
          initiative
        }))} displayClassName="text-fg" /> : <span className="font-serif text-base tabular-nums text-fg">{initShown.value}{initShown.source !== "dodge" && (penalty !== 0 || wounds.initiative !== 0) ? <span className="ml-1 text-xs text-subtle">{character.initiative}{penalty !== 0 ? formatPenalty(penalty) : ""}{wounds.initiative !== 0 ? formatPenalty(wounds.initiative) : ""}</span> : null}</span>}</label></div>{(character.traits.length > 0 || editing) && <div id="identity-traits" className="mt-5"><SectionLabel>性格</SectionLabel>{!editing && character.traits.length > 0 && <div className="mt-2 grid grid-cols-2 gap-2">{character.traits.map((t, i) => <article key={t} className={cn("slip", character.traits.length === 1 && "col-span-2")}><p className="font-serif text-base leading-snug text-fg">{t}</p></article>)}</div>}<ChipEditor items={character.traits} editing={editing} placeholder="新增性格" onChange={traits => onPatch(c => ({
        ...c,
        traits
      }))} /></div>}{(character.bio || editing) && <div id="identity-bio" className="mt-5"><button type="button" aria-expanded={bioOpen} onClick={() => { const next = !bioOpen; setBioOpen(next); try { window.localStorage.setItem("velenka-card-bio-open", next ? "1" : "0"); } catch {} }} className="flex h-9 w-full items-center justify-between text-left"><SectionLabel>背景</SectionLabel><span aria-hidden="true">{bioOpen ? "⌃" : "⌄"}</span></button>{bioOpen ? <article className="slip mt-2"><div className="border-l border-border-strong pl-3"><EditableArea editing={editing} value={character.bio} aria-label="背景" displayClassName="font-serif text-base text-fg" onChange={bio => onPatch(c => ({
            ...c,
            bio
          }))} /></div></article> : null}</div>}<div className="mt-5 grid grid-cols-2 gap-2 text-sm">{IDENTITY_FIELDS.filter(([, key]) => editing || character[key]).map(([k, key]) => <article key={k} className="slip"><GmLine id={"field." + k} fallback={k} className="kicker" /><p className="mt-1 text-fg"><EditableText editing={editing} value={character[key]} onChange={v => onPatch(c => ({
            ...c,
            [key]: v
          }))} /></p></article>)}<article className="slip"><p className="kicker">現金</p><p className="mt-1 tabular-nums">{cashBalance(character)}</p></article></div><div className="mt-5"><SectionLabel>專長／強項 · +3</SectionLabel><div className="mt-2 flex flex-wrap gap-1.5">{character.specialties.map(s => <SkillChip key={s.label + s.value} label={skillLabel(s.value)} tone="strong" />)}{character.specialties.length === 0 && <p className="text-sm text-subtle">無</p>}</div>{editing && <ChipEditor items={character.specialties.map(s => s.value)} editing placeholder="新增專長" onChange={values => onPatch(c => ({
        ...c,
        specialties: values.filter(Boolean).map((value, i) => ({
          label: `專長${i + 1}`,
          value
        }))
      }))} />}</div><div className="mt-4"><SectionLabel>弱點 · −3</SectionLabel><div className="mt-2 flex flex-wrap gap-1.5">{weaknessNames(character).length === 0 && <p className="text-sm text-subtle">無</p>}{weaknessNames(character).map(name => <SkillChip key={name} label={skillLabel(name)} tone="weak" />)}</div>{editing && <ChipEditor items={weaknessNames(character)} editing placeholder="新增弱點" onChange={names => onPatch(c => ({
            ...c,
            ...packWeakness(names)
          }))} />}</div>{!editing && restBaseline ? <RestFold character={character} locked={vitalsLocked} rested={isRested(character, restBaseline)} onRest={onRest} /> : null}</section>;
}
function StatsTab({
  character,
  editing,
  onPatch
}) {
  const penalty = character.gear || character.vitalsFormula === 3 ? 0 : armorPenalty(character.armors);
  const marks = resolvePartMarks(character.parts, character.hp.current, character.hp.max, character.partMarks, character);
  const woundLines = partDebuffLines(marks);
  const localNotes = partLocalNotes(marks);
  const [ledger, setLedger] = useState(true);
  const showLedger = ledger;
  return <section className="stagger-in space-y-3 px-4 pt-4"><div className="grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] bg-elevated p-1"><button type="button" aria-pressed={showLedger} onClick={() => setLedger(true)} className={cn("h-11 rounded-[var(--radius-xs)] font-serif text-sm transition-colors", showLedger ? "bg-surface text-fg shadow-[var(--shadow-border)]" : "text-muted")}>技能總表</button><button type="button" aria-pressed={!showLedger} onClick={() => setLedger(false)} className={cn("h-11 rounded-[var(--radius-xs)] font-serif text-sm transition-colors", !showLedger ? "bg-surface text-fg shadow-[var(--shadow-border)]" : "text-muted")}>行動分類</button></div>{penalty !== 0 && !character.gear && character.vitalsFormula !== 3 && <p className="rounded-[var(--radius-md)] bg-weak px-3 py-2 text-xs leading-relaxed text-weak-fg">防具令體術、靈巧 {formatPenalty(penalty)}</p>}{localNotes.yellow.length > 0 ? <p className="rounded-[var(--radius-md)] bg-elevated px-3 py-2 text-xs leading-relaxed text-[#a88420]">部位：{localNotes.yellow.join("、")}</p> : null}{localNotes.red.length > 0 || woundLines.length > 0 ? <p className="rounded-[var(--radius-md)] bg-elevated px-3 py-2 text-xs leading-relaxed text-[#b4232a]">{[...localNotes.red, ...woundLines].join("、")}</p> : null}{editing && showLedger && <p className="text-xs leading-relaxed text-muted">點技能可切換：平常 → 專長 +3 → 弱點 −3。編輯的是基礎值，防具懲罰另外加算。</p>}{showLedger ? <SkillLedger character={character} penalty={penalty} editing={editing} onPatch={onPatch} /> : <ActionGuide />}</section>;
}
function ActionGuide() {
  return <div className="space-y-4"><p className="text-sm leading-relaxed text-muted">這裡是全部行動。六種能力，每種下面四項。檢定時用對上的那一項。</p>{ACTION_GUIDE.map(group => <section key={group.attr}><p className="font-serif text-lg">{group.attr}</p><p className="mt-1 text-sm leading-relaxed text-muted">{group.about}</p><ul className="mt-2 space-y-2">{group.actions.map(action => <li key={action.name} className="slip"><p className="font-serif text-base">{action.name}</p><p className="mt-1 text-sm leading-relaxed text-muted">{action.about}</p></li>)}</ul></section>)}</div>;
}
function MagicTab({
  character,
  editing,
  onPatch,
  setResource,
  vitalsLocked
}) {
  const Icon = elementIcon(character.elementName);
  const school = findElement(character.elementName);
  return <section className="stagger-in space-y-3 px-4 pt-4"><Slip index=""><div className="flex items-center justify-between gap-3"><div className="flex min-w-0 flex-1 items-center gap-2"><Icon className="size-4 shrink-0 text-accent" /><div className="min-w-0 flex-1"><p className="kicker">元素熟練</p>{editing ? <select aria-label="術式元素" value={school?.name ?? ""} onChange={event => {
              const name = event.target.value;
              if (!name) return;
              onPatch(c => applyElement(c, name));
            }} className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-base outline-none ring-accent focus:ring-1"><option value="" disabled>{character.elementName || "選擇元素"}</option>{activeElements().map(row => <option key={row.name} value={row.name}>{row.icon} {row.name}</option>)}</select> : <p className="font-serif text-lg">{[character.elementIcon, character.elementName].filter((part, index, all) => part && all.indexOf(part) === index).join(" ") || "—"}</p>}</div></div><p className="font-serif text-2xl tabular-nums"><EditableNumber editing={editing} value={character.elementProficiency} onChange={elementProficiency => onPatch(c => ({
            ...c,
            elementProficiency
          }))} /></p></div>{editing && school?.hint ? <p className="mt-2 text-xs leading-relaxed text-muted">換成這個元素後，0 級、1 級術式和性格會一起換上。{school.hint}</p> : null}</Slip><h2 className="flex items-baseline justify-between gap-3 pt-2"><span className="kicker">0 等級</span></h2>{character.cantrips.map((s, i) => <SpellCard key={`${s.name}-${i}`} rank="戲法" name={<EditableText editing={editing} value={s.name} onChange={name => onPatch(c => {
          const cantrips = c.cantrips.slice();
          cantrips[i] = { ...cantrips[i], name };
          return { ...c, cantrips };
        })} />} facts={<SpellFacts name={s.name} proficiency={character.elementProficiency} editing={editing} />} desc={<EditableArea editing={editing} value={!editing && elementSkill(s.name)?.desc ? elementSkill(s.name).desc : s.desc} rows={2} onChange={desc => onPatch(c => {
        const cantrips = c.cantrips.slice();
        cantrips[i] = { ...cantrips[i], desc };
        return { ...c, cantrips };
      })} />} />)}<h2 className="flex items-baseline justify-between gap-3 pt-2"><span className="kicker">1 等級</span></h2>{character.spells.map((s, i) => <SpellCard key={`${s.name}-${i}`} rank="術式" name={<EditableText editing={editing} value={s.name} onChange={name => onPatch(c => {
          const spells = c.spells.slice();
          spells[i] = { ...spells[i], name };
          return { ...c, spells };
        })} />} facts={<SpellFacts name={s.name} proficiency={character.elementProficiency} editing={editing} />} desc={<EditableArea editing={editing} value={!editing && elementSkill(s.name)?.desc ? elementSkill(s.name).desc : s.desc} rows={2} onChange={desc => onPatch(c => {
        const spells = c.spells.slice();
        spells[i] = { ...spells[i], desc };
        return { ...c, spells };
      })} />} extra={<div className="grid grid-cols-2 gap-2 text-xs text-muted"><SpellBoost title="專家" unlocked={Boolean(s.quick)} editing={editing} text={!editing && elementSkill(s.name)?.quick ? elementSkill(s.name).quick : s.quickEffect} onToggle={() => onPatch(c => { const spells = c.spells.slice(); spells[i] = { ...spells[i], quick: !spells[i].quick }; return { ...c, spells }; })} onText={quickEffect => onPatch(c => { const spells = c.spells.slice(); spells[i] = { ...spells[i], quickEffect }; return { ...c, spells }; })} /><SpellBoost title="大師" unlocked={Boolean(s.expert)} editing={editing} text={!editing && elementSkill(s.name)?.expert ? elementSkill(s.name).expert : s.expertEffect} onToggle={() => onPatch(c => { const spells = c.spells.slice(); spells[i] = { ...spells[i], expert: !spells[i].expert }; return { ...c, spells }; })} onText={expertEffect => onPatch(c => { const spells = c.spells.slice(); spells[i] = { ...spells[i], expertEffect }; return { ...c, spells }; })} /></div>} />)}</section>;
}

function ActionGroups({
  character,
  editing,
  onPatch
}) {
  return <div className="space-y-5"><ActionGroup title="快速行動" prefix="AC" items={character.quickActions} editing={editing} onChange={quickActions => onPatch(c => ({
      ...c,
      quickActions
    }))} /><ActionGroup title="快速反應" prefix="RX" items={character.reactions} editing={editing} onChange={reactions => onPatch(c => ({
      ...c,
      reactions
    }))} /><ActionGroup title="社交行動" prefix="SC" items={character.socialActions} editing={editing} onChange={socialActions => onPatch(c => ({
      ...c,
      socialActions
    }))} /></div>;
}
function MissionBits({
  missionId,
  character,
  onPlayPatch
}) {
  const bits = character.downtime?.missionBits?.[missionId] ?? {
    relation: "",
    intel: "",
    clue: "",
    item: ""
  };
  const summary = [bits.relation && `關係 ${bits.relation}`, bits.item && `道具 ${bits.item}`, bits.intel && `情報 ${bits.intel}`, bits.clue && `線索 ${bits.clue}`].filter(Boolean).join(" · ");
  function save(key, value) {
    onPlayPatch(current => {
      const downtime = downtimeOf(current);
      const next = {
        ...(downtime.missionBits[missionId] ?? {
          relation: "",
          intel: "",
          clue: "",
          item: ""
        }),
        [key]: value.slice(0, 80)
      };
      const bank = {
        ...downtime.missionBits
      };
      if (next.relation || next.intel || next.clue || next.item) bank[missionId] = next;else delete bank[missionId];
      return {
        ...current,
        downtime: {
          ...downtime,
          missionBits: bank
        }
      };
    });
  }
  const line = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";
  return <details><summary className="cursor-pointer text-xs text-muted">{summary || "關係、道具、情報、線索"}</summary><div className="mt-2 space-y-1">{[["relation", "關係改變"], ["item", "道具"], ["intel", "情報"], ["clue", "線索"]].map(([key, label]) => <input key={key} aria-label={label} defaultValue={bits[key]} placeholder={label} onBlur={event => save(key, event.target.value)} className={line} />)}</div></details>;
}
function JournalTab({
  character,
  editing,
  locked = false,
  onPlayPatch: playPatch
}) {
  function onPlayPatch(fn) {
    if (locked) return;
    playPatch(fn);
  }
  const queryClient = useQueryClient();
  const missions = useQuery({
    queryKey: ["missions"],
    queryFn: () => listMissionsFn()
  });
  const mark = useMutation({
    mutationFn: input => setMissionDoneFn({
      data: {
        missionId: input.missionId,
        tabId: character.tabId,
        done: input.done,
        clerkPin: isAdminUnlocked() ? ADMIN_PIN : ""
      }
    }),
    onSuccess: next => {
      queryClient.setQueryData(["missions"], next);
    },
    onError: () => toast.error("只有這個角色的主人或 GM 能改")
  });
  const key = character.tabId.trim().toLowerCase();
  const rows = missions.data ?? [];
  const journals = character.downtime?.journals ?? {};
  const played = rows.filter(mission => missionSuitable(character, mission.series) && mission.done.some(id => id.trim().toLowerCase() === key));
  const open = rows.filter(mission => missionSuitable(character, mission.series) && !mission.done.some(id => id.trim().toLowerCase() === key));
  const unfit = rows.filter(mission => !missionSuitable(character, mission.series));
  function MissionIntro({
    mission
  }) {
    const unit = (value, name) => {
      const text = value.trim();
      if (!text) return "—";
      return text.includes(name) ? text : `${text}${name}`;
    };
    return <div className="mt-2"><div className="flex gap-2">{mission.image ? <img src={mission.image} alt="" className="h-28 w-20 shrink-0 rounded-[var(--radius-sm)] object-cover" /> : null}<div className="min-w-0 flex-1 text-sm leading-snug">{mission.difficulty ? <p className="text-xs text-muted">難度：{mission.difficulty}</p> : null}<p>類型：{mission.missionType.trim() || "—"}</p><p>人數：{unit(mission.headcount, "人")}</p><p>時長：{unit(mission.duration, "小時")}</p><p>要求：{mission.requirement.trim() || "—"}</p></div></div><p className="kicker mt-2">任務簡介</p><p className="mt-1 text-sm leading-relaxed">{mission.detail.trim() || "—"}</p>{mission.ending.trim() ? <p className="mt-1 text-xs leading-relaxed text-subtle">結局　{mission.ending}</p> : null}</div>;
  }
  function MissionCard({
    mission,
    done
  }) {
    return <article className="rounded-[var(--radius-sm)] border border-border p-3">{editing ? <MissionQuickEdit mission={mission} /> : null}<label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4" checked={done} disabled={locked} onChange={() => {
          if (locked) return;
          mark.mutate({
          missionId: mission.id,
          done: !done
        });
        }} /><span className="min-w-0 flex-1"><span className="block font-serif text-lg leading-tight">{mission.code ? `${mission.code} · ` : ""}{mission.title || "未命名任務"}</span><span className="text-[11px] text-subtle">{done ? "已經歷" : "未經歷"}</span></span></label>{done ? <div className="mt-2"><MissionBits missionId={mission.id} character={character} onPlayPatch={onPlayPatch} /></div> : null}<details open={!done}><summary className="cursor-pointer text-xs text-muted">任務簡介</summary><MissionIntro mission={mission} /></details>{done ? <details><summary className="cursor-pointer text-xs text-muted">日記</summary><textarea defaultValue={journals[mission.id] ?? ""} rows={8} placeholder="這次任務的日記" onBlur={event => {
          const value = event.target.value.slice(0, 4e3);
          onPlayPatch(current => {
            const downtime = downtimeOf(current);
            const next = {
              ...downtime.journals
            };
            if (value.trim()) next[mission.id] = value;else delete next[mission.id];
            return {
              ...current,
              downtime: {
                ...downtime,
                journals: next
              }
            };
          });
        }} className="mt-2 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-2 text-sm leading-relaxed" /></details> : null}</article>;
  }
  return <section className="stagger-in space-y-3 px-4 pt-4">{missions.isLoading ? <p className="text-sm text-subtle">讀取任務中…</p> : rows.length === 0 ? <p className="text-sm text-subtle">還沒有任務。</p> : <><details open className="space-y-2"><summary className="cursor-pointer font-serif text-lg">已經歷 {played.length}</summary><div className="mt-2 space-y-2">{played.length === 0 ? <p className="text-xs text-subtle">還沒勾過。</p> : null}{played.map(mission => <MissionCard key={mission.id} mission={mission} done />)}</div></details><details open className="space-y-2"><summary className="cursor-pointer font-serif text-lg">未經歷 {open.length}</summary><div className="mt-2 space-y-2">{open.length === 0 ? <p className="text-xs text-subtle">沒有待玩的任務。</p> : null}{open.map(mission => <MissionCard key={mission.id} mission={mission} done={false} />)}</div></details><details><summary className="cursor-pointer font-serif text-lg text-muted">不合適 {unfit.length}</summary><div className="mt-2 space-y-2">{unfit.map(mission => <article key={mission.id} className="rounded-[var(--radius-sm)] border border-border p-3 opacity-70"><p className="font-serif text-base leading-tight">{mission.code ? `${mission.code} · ` : ""}{mission.title || "未命名任務"}</p><p className="mt-1 text-xs text-subtle">{mission.series.join("、") || "這個系列"}不適合這位角色。</p><MissionIntro mission={mission} /></article>)}</div></details></>}<div className="mt-6"><IntelTab /></div></section>;
}
function nextTone(tone) {
  const order = ["背景", "正", "半", "負"];
  const i = order.indexOf(tone);
  return order[(i < 0 ? 0 : i + 1) % order.length];
}
function toneClass(tone) {
  if (tone === "正") return "bg-strong text-strong-fg";
  if (tone === "負") return "bg-weak text-weak-fg";
  if (tone === "半") return "bg-elevated text-stress";
  return "bg-elevated text-muted";
}
function TraitsTab({
  character,
  editing,
  onPatch
}) {
  const traits = character.classTraits;
  return <section className="stagger-in space-y-3 px-4 pt-4"><SectionLabel icon={Award}>階級特性</SectionLabel>{traits.length === 0 && !editing && <p className="slip px-4 py-6 text-sm leading-relaxed text-muted">Sheet 還沒填階級特性。在角色分頁加上「階級特性 CLASS TRAITS」區塊後會顯示在這裡。</p>}{traits.map((t, i) => <article key={`${t.name}-${i}`} className="slip"><div className="flex items-start justify-between gap-3"><h3 className="min-w-0 flex-1 font-serif text-lg"><EditableText editing={editing} value={t.name} onChange={name => onPatch(c => {
            const classTraits = c.classTraits.slice();
            classTraits[i] = {
              ...classTraits[i],
              name
            };
            return {
              ...c,
              classTraits
            };
          })} /></h3>{(t.tone || editing) && <button type="button" disabled={!editing} onClick={() => onPatch(c => {
          const classTraits = c.classTraits.slice();
          classTraits[i] = {
            ...classTraits[i],
            tone: nextTone(classTraits[i].tone)
          };
          return {
            ...c,
            classTraits
          };
        })} className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs", toneClass(t.tone), editing && "h-11 px-3")}>{t.tone || "極性"}</button>}</div><EditableArea editing={editing} value={t.desc} rows={3} className="mt-2" onChange={desc => onPatch(c => {
        const classTraits = c.classTraits.slice();
        classTraits[i] = {
          ...classTraits[i],
          desc
        };
        return {
          ...c,
          classTraits
        };
      })} /></article>)}{editing && <button type="button" onClick={() => onPatch(c => ({
      ...c,
      classTraits: [...c.classTraits, {
        name: "",
        desc: "",
        tone: "正"
      }]
    }))} className="h-11 w-full rounded-[var(--radius-md)] border border-dashed border-border text-sm text-muted">新增特性</button>}</section>;
}
function BondsTab({
  character,
  editing,
  onPatch,
  clerk
}) {
  const fromLine = parseFollowersLine(character.followers);
  const table = character.subordinates ?? [];
  const hasHands = fromLine.length > 0 || table.length > 0;
  function patchLine(name, desc) {
    onPatch(c => ({
      ...c,
      followers: formatFollowersLine(name, desc)
    }));
  }
  function patchTable(i, patch) {
    onPatch(c => {
      const subordinates = c.subordinates.slice();
      subordinates[i] = {
        ...subordinates[i],
        ...patch
      };
      return {
        ...c,
        subordinates
      };
    });
  }
  return <section className="stagger-in space-y-3 px-4 pt-4"><SectionLabel icon={Crown}>手下</SectionLabel>{fromLine.map((s, i) => <HandCard key={`line-${s.name}-${i}`} index={`HN-${String(i + 1).padStart(2, "0")}`} name={s.name} desc={s.desc} editing={editing} onName={name => patchLine(name, s.desc)} onDesc={desc => patchLine(s.name, desc)} />)}{table.map((s, i) => <HandCard key={`table-${s.name}-${i}`} index={`HN-${String(fromLine.length + i + 1).padStart(2, "0")}`} name={s.name} desc={s.desc} editing={editing} onName={name => patchTable(i, {
      name
    })} onDesc={desc => patchTable(i, {
      desc
    })} />)}{editing && <button type="button" onClick={() => {
      if (fromLine.length === 0) {
        onPatch(c => ({
          ...c,
          followers: "新手下"
        }));
        return;
      }
      onPatch(c => ({
        ...c,
        subordinates: [...c.subordinates, {
          name: "新手下",
          desc: ""
        }]
      }));
    }} className="h-11 w-full rounded-[var(--radius-md)] border border-dashed border-border text-sm text-muted">新增手下</button>}{!hasHands && !editing && <p className="text-sm text-subtle">沒有手下</p>}<SectionLabel icon={Users}>NPC</SectionLabel><NpcBondList tabId={character.tabId} clerk={clerk} /></section>;
}
function HandCard({
  name,
  desc,
  editing,
  index,
  onName,
  onDesc
}) {
  return <article className="slip"><p className="slip-index">{index}</p><div className="flex items-baseline justify-between gap-3"><h3 className="min-w-0 flex-1 font-serif text-lg"><EditableText editing={editing} value={name} placeholder="名字" onChange={onName} /></h3><p className="shrink-0 text-sm text-accent">手下</p></div>{(desc || editing) && <EditableArea editing={editing} value={desc} rows={2} className="mt-2" placeholder="描述" onChange={onDesc} />}</article>;
}
function SkillChip({
  label,
  tone,
  editing,
  onClick
}) {
  const mod = formatMod(tone);
  const className = cn("inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2.5 py-1 text-xs", tone === "strong" && "bg-strong text-strong-fg", tone === "weak" && "bg-weak text-weak-fg", tone === "neutral" && "bg-elevated text-muted", editing && "min-h-11 px-3");
  const body = <>{label}{mod ? <span className="tabular-nums">{mod}</span> : null}</>;
  if (editing && onClick) return <button type="button" onClick={onClick} className={className}>{body}</button>;
  return <span className={className}>{body}</span>;
}
function ActionGroup({
  title,
  prefix,
  items,
  editing,
  onChange
}) {
  return <div><SectionLabel>{title}</SectionLabel><div className="mt-2 space-y-2">{items.length === 0 && !editing && <p className="text-sm text-subtle">—</p>}{!editing && items.map((item, i) => <article key={item} className="slip"><p className="slip-index">{prefix}-{String(i + 1).padStart(2, "0")}</p><p className="font-serif text-base leading-snug">{item}</p></article>)}</div><ChipEditor items={items} editing={editing} onChange={onChange} /></div>;
}