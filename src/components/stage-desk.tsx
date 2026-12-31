import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Monitor, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { folderPathName } from "@/lib/scene-folders";
import { listPartyBackdropsFn, uploadPartyBackdropFn } from "@/lib/sheet/backdrop";
import { listMissionsFn } from "@/lib/sheet/missions";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { applyTeamForcedLookFn, clearTeamForcedLookFn, listTeamsFn } from "@/lib/sheet/admin-desks";
import { FoldSection } from "@/components/fold-section";
import { TeamForcedLookPanel } from "@/components/admin-desks";
import { SceneFolderPicker, touchSceneRecent, useSceneLibrary } from "@/components/scene-picker";
import { listCutoutsFn } from "@/lib/sheet/cutout";
import { lineupPortrait } from "@/lib/stage-lineup";
import { listNpcsFn } from "@/lib/sheet/npcs";
import { loadAdventureFn } from "@/lib/sheet/server";
import { characterCutoutPath, portraitFileKey } from "@/lib/sheet/portrait-url";
import type { HubCard } from "@/lib/sheet/hub";
import { EMPTY_STAGE, NAME_STYLES, openStageOnSecondScreen, readPlaylist, readStage, STAGE_HITS, STAGE_LOOPS, writePlaylist, writeStage, readStageBoxes, writeStageBoxes, readStageModule, writeStageModule, STAGE_BOX_COUNT, isVideoSrc, SFX_PRESETS, MUSIC_PRESETS, MUSIC_CATEGORIES, EMPTY_FX, type StageBox, type StageAudio, type StageHitKey, type StagePlaylistItem, type StageScene } from "@/lib/stage-scene";
import { useEffect, useRef, useState } from "react";

const SLOT_LABELS = {
  1: ["中央"],
  2: ["左", "右"],
  3: ["左", "中", "右"],
  4: ["左 1", "左 2", "右 2", "右 1"],
} as const;

function figureSrc(
  card: HubCard,
  cutouts: Record<string, { body?: number; zoom?: number }>,
  kind: "zoom" | "body",
) {
  const meta = cutouts[portraitFileKey(card.tabId)] ?? cutouts[card.tabId];
  const preferred = kind === "body" ? meta?.body : meta?.zoom;
  const other = kind === "body" ? meta?.zoom : meta?.body;
  const use = preferred ? kind : other ? (kind === "body" ? "zoom" : "body") : null;
  if (!use) return null;
  const stamp = use === "body" ? meta?.body : meta?.zoom;
  return characterCutoutPath(card.tabId, use, stamp ? String(stamp) : undefined);
}

function retargetFigure(
  src: string | null,
  kind: "zoom" | "body",
  cutouts: Record<string, { body?: number; zoom?: number }>,
) {
  if (!src) return null;
  const match = src.match(/\/api\/character-cutout\/([^?]+)/);
  if (!match) return src;
  const id = decodeURIComponent(match[1] ?? "");
  const meta = cutouts[portraitFileKey(id)] ?? cutouts[id];
  const stamp = kind === "body" ? meta?.body : meta?.zoom;
  if (!stamp) return src;
  return characterCutoutPath(id, kind, String(stamp));
}

function compressMapImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1400;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) { reject(new Error("無法讀圖")); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("無法讀圖")); };
    img.src = url;
  });
}

function PreviewFigure({ src }: { src: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => { let stop = false; void lineupPortrait(src).then((next) => { if (!stop) setUrl(next); }); return () => { stop = true; }; }, [src]);
  return url ? <img src={url} alt="" className="max-h-full max-w-full object-contain object-bottom" /> : null;
}

export function StageDesk({ cards }: { cards: HubCard[] }) {
  const queryClient = useQueryClient();
  const [scene, setScene] = useState<StageScene>(EMPTY_STAGE);
  const [playlist, setPlaylist] = useState<StagePlaylistItem[]>([]);
  const [moduleId, setModuleId] = useState("");
  const moduleRef = useRef("");
  const missions = useQuery({ queryKey: ["missions"], queryFn: () => listMissionsFn() });
  const followTeams = useQuery({ queryKey: ["gm-teams"], queryFn: () => listTeamsFn({ data: { clerkPin: ADMIN_PIN } }), refetchInterval: 30000 });
  const [followCode, setFollowCode] = useState("");
  const [followOn, setFollowOn] = useState(false);
  const followRef = useRef({ code: "", on: false });
  const followBusy = useRef(false);
  const followPending = useRef<StageScene | null>(null);
  const followGen = useRef(0);
  const [followError, setFollowError] = useState("");
  const [followBusyUi, setFollowBusyUi] = useState(false);
  const [boxes, setBoxes] = useState<StageBox[] | null>(null);
  const [boxesLoaded, setBoxesLoaded] = useState(false);
  const [editBox, setEditBox] = useState<number | null>(null);
  const [pickBox, setPickBox] = useState<number | null>(null);
  const [draftLabel, setDraftLabel] = useState("");
  const [musicUrl, setMusicUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [avatarPick, setAvatarPick] = useState("");
  const [avatarSearch, setAvatarSearch] = useState("");
  const [musicCat, setMusicCat] = useState<string>("");
  const [fxPopup, setFxPopup] = useState(false);
  const [sfxUrl, setSfxUrl] = useState("");
  const [draftPlace, setDraftPlace] = useState("");
  const [uploadingBox, setUploadingBox] = useState<number | null>(null);
  const boxFileRef = useRef<HTMLInputElement>(null);
  const editPanelRef = useRef<HTMLDivElement>(null);
  const uploadBoxRef = useRef(0);
  const boxesRef = useRef<StageBox[] | null>(null);
  boxesRef.current = boxes;
  const previewRef = useRef<HTMLDivElement>(null);
  const adminAudioRef = useRef<HTMLAudioElement[]>([]);
  const controlTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function stopAdminAudio() { adminAudioRef.current.forEach((el) => { el.pause(); el.src = ""; }); adminAudioRef.current = []; }
  function playAdminAudio(box: NonNullable<StageBox>) {
    stopAdminAudio();
    if (readStage().muted) return;
    const loops = new Set(["/sfx/rain.mp3", "/sfx/night-street.mp3", "/sfx/tavern.mp3", "/sfx/wind.mp3", "/sfx/waves.mp3", "/sfx/fire.mp3"]);
    const els: HTMLAudioElement[] = [];
    const ctl=readStage().controls; for (const m of box.music ?? []) { if (m.src.startsWith("preset:")) continue; const el = new Audio(m.src); el.dataset.kind="music"; el.loop = true; el.volume = ctl.musicVolume; el.playbackRate=ctl.musicRate; void el.play().catch(() => {}); els.push(el); }
    for (const a of box.sfx ?? []) { if (a.src.startsWith("preset:")) continue; const el = new Audio(a.src); el.dataset.kind="sfx"; el.loop = loops.has(a.src); el.volume = ctl.sfxVolume*(el.loop?0.7:1); void el.play().catch(() => {}); els.push(el); }
    adminAudioRef.current = els;
  }
  const musicPreviewRef = useRef<HTMLAudioElement | null>(null);
  const musicPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function previewMusic(src: string) {
    if (musicPreviewTimerRef.current) { clearTimeout(musicPreviewTimerRef.current); musicPreviewTimerRef.current = null; }
    if (musicPreviewRef.current) { musicPreviewRef.current.pause(); musicPreviewRef.current.src = ""; musicPreviewRef.current = null; }
    if (!src || src.startsWith("preset:") || readStage().muted) return;
    const el = new Audio(src); el.loop = true; el.volume = readStage().controls.musicVolume; el.playbackRate=readStage().controls.musicRate;
    void el.play().catch(() => {});
    musicPreviewRef.current = el;
    musicPreviewTimerRef.current = setTimeout(() => { el.pause(); el.src = ""; if (musicPreviewRef.current === el) musicPreviewRef.current = null; }, 10000);
  }
  function setControl(key: string, value: number) {
    const controls = { ...(scene.controls ?? readStage().controls), [key]: value };
    const next = { ...scene, controls }; setScene(next);
    if (controlTimerRef.current) clearTimeout(controlTimerRef.current);
    controlTimerRef.current = setTimeout(() => { const merged={...readStage(),controls}; if (!writeStage(merged)) toast.error("儲存空間滿咗，電視畫面未更新到"); }, 150);
    adminAudioRef.current.forEach((el) => { if (el.dataset.kind === "music") { el.volume = controls.musicVolume; el.playbackRate = controls.musicRate; } else el.volume = controls.sfxVolume * (el.loop ? 0.7 : 1); });
    if (musicPreviewRef.current) { musicPreviewRef.current.volume = controls.musicVolume; musicPreviewRef.current.playbackRate = controls.musicRate; }
  }
  function stopPlaying() { stopAdminAudio(); previewMusic(""); commit({ background: null, backgroundKind: "image", playlistIndex: -1, music: [], sfx: [], fx: EMPTY_FX, burst: null }); }
  const sceneLibrary = useSceneLibrary();
  const cutouts = useQuery({
    queryKey: ["character-cutouts"],
    queryFn: () => listCutoutsFn(),
  });
  const adventure = useQuery({
    queryKey: ["adventure"],
    queryFn: () => loadAdventureFn(),
  });
  const npcs = useQuery({
    queryKey: ["npcs"],
    queryFn: () => listNpcsFn(),
  });

  useEffect(() => {
    setScene(readStage());
    const mid = readStageModule();
    setModuleId(mid); moduleRef.current = mid;
    setPlaylist(readPlaylist(mid || undefined));
    setBoxes(readStageBoxes(mid || undefined));
    setBoxesLoaded(true);
    try { const raw = JSON.parse(localStorage.getItem("velenka-scene-follow") || "{}"); if (raw.code) { setFollowCode(raw.code); setFollowOn(Boolean(raw.on)); followRef.current = { code: raw.code, on: Boolean(raw.on) }; } } catch { /* ignore */ }
  }, []);

  const followChecked = useRef(false);
  useEffect(() => {
    if (followChecked.current || !followTeams.data) return;
    followChecked.current = true;
    const { code, on } = followRef.current;
    if (!code) return;
    const team = followTeams.data.find((t) => t.code === code);
    if (!team || team.memberTabIds.length === 0) {
      persistFollow("", false); setFollowCode(""); setFollowOn(false);
      setFollowError("之前跟緊嗰隊已不存在／冇隊員，跟隨已停");
      return;
    }
    if (on) void pushFollow(readStage());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followTeams.data]);
  function commit(patch: Partial<StageScene>) {
    if (controlTimerRef.current) { clearTimeout(controlTimerRef.current); controlTimerRef.current = null; }
    const next = { ...readStage(), ...patch };
    setScene(next);
    if (!writeStage(next)) toast.error("儲存空間滿咗，電視畫面未更新到");
    if (patch.background !== undefined || patch.fx !== undefined) void pushFollow(next);
  }

  function persistFollow(code: string, on: boolean) {
    followRef.current = { code, on };
    try { localStorage.setItem("velenka-scene-follow", JSON.stringify({ code, on })); } catch { /* ignore */ }
  }
  async function pushFollow(next: StageScene): Promise<boolean> {
    const { code, on } = followRef.current;
    if (!on || !code) return false;
    if (followBusy.current) { followPending.current = next; return true; }
    const gen = followGen.current;
    const bg = next.background ?? "";
    const supported = next.backgroundKind !== "video" && (!bg || (/^(\/api\/party-backdrop\/|\/api\/wardrobe\/|\/scenes\/districts\/|https:\/\/)/.test(bg) && bg.length <= 300));
    const fxMap: Record<string, string> = { rain: "rain", snow: "snow", fog: "mist", spot: "spot" };
    const fxKey = Object.keys(next.fx ?? {}).find((k) => next.fx[k as keyof typeof next.fx] && fxMap[k]);
    followBusy.current = true; setFollowBusyUi(true);
    try {
      if (!supported) {
        // 跟唔到嘅圖：清走舊強制，玩家還原自己，唔留舊圖扮跟緊
        await clearTeamForcedLookFn({ data: { clerkPin: ADMIN_PIN, code, part: "all" } });
        if (gen === followGen.current) setFollowError("呢張場景圖跟唔到，已還原玩家自己背景");
        return false;
      }
      const label = playlist.find((i) => i.src === bg)?.label || boxesRef.current?.find((b) => b?.src === bg)?.label || "跟播放中場景";
      await applyTeamForcedLookFn({ data: { clerkPin: ADMIN_PIN, code, bgSrc: bg, bgLabel: label.slice(0, 60), fx: fxKey ? fxMap[fxKey] : "" } });
      if (gen === followGen.current) setFollowError("");
      void queryClient.invalidateQueries({ queryKey: ["team-forced-look"] });
      return true;
    } catch (error) {
      if (gen === followGen.current) setFollowError(error instanceof Error ? error.message : "跟隨場景套用唔到");
      return false;
    } finally {
      followBusy.current = false; setFollowBusyUi(false);
      const pending = followPending.current; followPending.current = null;
      if (pending && followRef.current.on && gen === followGen.current) void pushFollow(pending);
    }
  }
  async function toggleFollow() {
    if (followBusyUi) return;
    if (!followCode) { toast.error("揀隊先開跟隨"); return; }
    const team = (followTeams.data ?? []).find((t) => t.code === followCode);
    if (!followOn && (!team || team.memberTabIds.length === 0)) { toast.error("呢隊仲未有隊員，跟唔到"); return; }
    followGen.current += 1;
    setFollowBusyUi(true);
    try {
    // 等 in-flight apply 完先切換，免 OFF 後強制復活
    while (followBusy.current) await new Promise((r) => setTimeout(r, 120));
    followPending.current = null;
    if (followOn) {
      followRef.current = { code: followCode, on: false };
      try {
        await clearTeamForcedLookFn({ data: { clerkPin: ADMIN_PIN, code: followCode, part: "all" } });
        persistFollow(followCode, false); setFollowOn(false); setFollowError("");
        toast.success("已停跟隨，還原玩家自己背景同特效");
      } catch (error) {
        if (error instanceof Error && error.message.includes("查不到")) {
          persistFollow("", false); setFollowCode(""); setFollowOn(false); setFollowError("");
          toast.success("隊伍已不存在，跟隨已停");
        } else {
          followRef.current = { code: followCode, on: true };
          setFollowError(error instanceof Error ? error.message : "還原唔到，仍然強制緊");
          toast.error("還原唔到，開關保持開");
        }
      }
    } else {
      persistFollow(followCode, true); setFollowOn(true);
      const ok = await pushFollow(readStage());
      if (ok) toast.success(`隊伍 ${followCode} 全隊跟播放中場景`);
      else toast.error("跟隨未完全生效");
    }
    } finally { setFollowBusyUi(false); }
    void queryClient.invalidateQueries({ queryKey: ["team-forced-look"] });
  }
  function openDisplay() {
    void openStageOnSecondScreen();
  }

  const library: StagePlaylistItem[] = sceneLibrary.items.map((item) => ({ src: item.src, label: item.label }));
  const currentIndex = scene.playlistIndex >= 0 && playlist[scene.playlistIndex]?.src === scene.background
    ? scene.playlistIndex
    : playlist.findIndex((item) => item.src === scene.background);
  const currentLabel = library.find((item) => item.src === scene.background)?.label
    ?? playlist[currentIndex]?.label ?? (scene.background ? "場景圖" : "無背景");

  function savePlaylist(next: StagePlaylistItem[]) {
    const capped = next.slice(0, 60);
    setPlaylist(capped);
    const ok = writePlaylist(capped, moduleId || undefined);
    if (!ok) toast.error("儲存空間滿咗，清單未存到");
    return ok;
  }
  // 唔預設場景：圖格預設全部空，GM 自己加。

  function saveBoxes(next: StageBox[]) {
    const fixed = Array.from({ length: STAGE_BOX_COUNT }, (_, i) => next[i] ?? null);
    setBoxes(fixed);
    const ok = writeStageBoxes(fixed, moduleId || undefined);
    if (!ok) toast.error("呢部電腦儲存空間滿咗，圖格未存到");
    return ok;
  }
  function setBox(index: number, box: StageBox) {
    const next = [...(boxesRef.current ?? Array.from({ length: STAGE_BOX_COUNT }, () => null))];
    next[index] = box;
    return saveBoxes(next);
  }
  function openEditBox(index: number) {
    const box = boxes?.[index];
    setDraftLabel(box?.label ?? "");
    setDraftPlace(box?.place ?? "");
    setEditBox(index); setMusicCat(""); previewMusic("");
    setPickBox(null);
    setMusicUrl(""); setSfxUrl("");
  }
  async function uploadToBox(index: number, file: File) {
    const startModule = moduleRef.current;
    const startLabel = draftLabel;
    const startPlace = draftPlace;
    setUploadingBox(index);
    try {
      const isVideo = file.type.startsWith("video/");
      if (isVideo && file.size > 8_000_000) throw new Error("影片太大（上限 8MB），請壓縮或用影片 URL");
      const dataUrl = isVideo ? await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error("無法讀影片")); r.readAsDataURL(file); }) : await compressMapImage(file);
      const rows = await listPartyBackdropsFn().catch(() => [] as { slot: number; url: string | null }[]);
      const usedSlots = new Set(sceneLibrary.items.filter((i) => i.kind === "upload").map((i) => i.slot));
      const free = rows.find((row) => !row.url && !usedSlots.has(row.slot));
      let src = dataUrl;
      let storedOnServer = false;
      if (free && dataUrl.length < 11_000_000) {
        try {
          const saved = await uploadPartyBackdropFn({ data: { slot: free.slot, dataUrl } });
          src = saved.url;
          storedOnServer = true;
        } catch { src = dataUrl; }
        void queryClient.invalidateQueries({ queryKey: ["party-backdrops"] });
        void queryClient.invalidateQueries({ queryKey: ["scene-library"] });
      }
      if (moduleRef.current !== startModule) { toast.error("已切換模組，上載取消，唔會寫入新模組"); return; }
      const prev = boxesRef.current?.[index];
      const savedBox = setBox(index, {
        music: prev?.music ?? [], fx: prev?.fx ?? [], sfx: prev?.sfx ?? [],
        src, kind: isVideo ? "video" : "image",
        label: startLabel.trim() || prev?.label || file.name.replace(/\.[^.]+$/, "") || (isVideo ? "影片" : "地圖"),
        place: startPlace.trim() || prev?.place || "",
      });
      if (editBox === index) setDraftLabel((prev) => prev.trim() || file.name.replace(/\.[^.]+$/, "") || "地圖");
      if (savedBox) toast.success(storedOnServer ? (isVideo ? "影片已上載入圖格" : "地圖已上載入圖格") : (isVideo ? "影片存喺呢部電腦" : "地圖存喺呢部電腦"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "上載失敗");
    } finally {
      setUploadingBox(null);
    }
  }
  function applyBoxFx(item: { music?: StageAudio[]; fx?: string[]; sfx?: StageAudio[] }) {
    const fx = { ...EMPTY_FX };
    for (const key of item.fx ?? []) if (key in fx) fx[key as keyof typeof fx] = true;
    return { fx, music: item.music ?? [], sfx: item.sfx ?? [], sfxToken: Date.now() };
  }

  function fire(key: StageHitKey) {
    let slot = 0;
    if (key === "crack") {
      const previous = scene.burst?.key === "crack" ? scene.burst.slot : -1;
      const next = scene.figures.findIndex((src, index) => index < scene.cast && Boolean(src) && index > previous);
      slot = next >= 0 ? next : Math.max(0, scene.figures.findIndex((src, index) => index < scene.cast && Boolean(src)));
    }
    commit({ burst: { key, token: Date.now(), slot } });
  }

  const missionIds = new Set((adventure.data ?? []).map((id) => id.trim().toLowerCase()));
  const missionCards = cards.filter((card) => missionIds.has(card.tabId.trim().toLowerCase()));
  const playerCards = cards.filter((card) => !missionIds.has(card.tabId.trim().toLowerCase()));
  const npcFolders = new Map<string, { id: string; name: string; src: string }[]>();
  for (const npc of npcs.data ?? []) {
    if (!npc.portraitAt) continue;
    const folder = npc.occupation.trim() || "未填職業";
    const list = npcFolders.get(folder) ?? [];
    list.push({
      id: npc.id,
      name: npc.name || "未命名",
      src: `/api/npc-portrait/${encodeURIComponent(npc.id)}?v=${npc.portraitAt}`,
    });
    npcFolders.set(folder, list);
  }
  const folders = [...npcFolders.entries()].sort((a, b) => a[0].localeCompare(b[0], "zh-Hant"));

  function cardOption(card: HubCard) {
    const kind = scene.figureKind === "body" ? "body" : "zoom";
    const meta = (cutouts.data ?? {})[portraitFileKey(card.tabId)] ?? (cutouts.data ?? {})[card.tabId];
    const src = figureSrc(card, cutouts.data ?? {}, kind);
    const missing = kind === "body" ? !meta?.body : !meta?.zoom;
    return (
      <option key={card.tabId} value={src ?? `wait:${card.tabId}`} disabled={!src}>
        {src ? (missing ? `${card.name}（沒有${kind === "body" ? "全身" : "特寫"}，用另一張）` : card.name) : `${card.name}（沒有圖）`}
      </option>
    );
  }

  const avatarOptions = [
    ...missionCards.map((card) => ({ src: figureSrc(card, cutouts.data ?? {}, scene.figureKind), name: card.name, group: "模組角色" })),
    ...folders.flatMap(([folder, people]) => people.map((person) => ({ src: person.src, name: person.name, group: `NPC · ${folder}` }))),
    ...playerCards.map((card) => ({ src: figureSrc(card, cutouts.data ?? {}, scene.figureKind), name: card.name, group: "玩家角色" })),
  ].filter((o, i, all): o is { src: string; name: string; group: string } => Boolean(o.src) && all.findIndex((x) => x.src === o.src) === i);
  const shownAvatars = scene.figures.slice(0, scene.cast).map((src, index) => ({ src, name: scene.names[index], index })).filter((a) => a.src);
  function addAvatar() {
    const picked = avatarOptions.find((o) => o.src === avatarPick) ?? avatarOptions.find((o) => o.name.includes(avatarSearch.trim()) && avatarSearch.trim());
    if (!picked) { toast.error("揀一個角色頭像先"); return; }
    if (scene.figures.includes(picked.src)) { toast.error(`${picked.name} 已經喺電視畫面`); return; }
    const figures = [...scene.figures] as StageScene["figures"];
    const names = [...scene.names] as StageScene["names"];
    let slot = figures.slice(0, scene.cast).findIndex((src) => !src);
    let cast = scene.cast;
    if (slot < 0 && cast < 4) { slot = cast; cast = (cast + 1) as StageScene["cast"]; }
    if (slot < 0) { toast.error("電視最多 4 個頭像，移除一個先加"); return; }
    figures[slot] = picked.src; names[slot] = picked.name;
    commit({ figures, names, cast });
    toast.success(`已加 ${picked.name} 上電視`);
  }
  function removeAvatar(index: number) {
    const pairs = scene.figures.map((src, i) => ({ src, name: scene.names[i] })).filter((_, i) => i !== index);
    while (pairs.length < 4) pairs.push({ src: null, name: null });
    const count = pairs.filter((a) => a.src).length;
    commit({ figures: pairs.map((a) => a.src) as StageScene["figures"], names: pairs.map((a) => a.name) as StageScene["names"], cast: Math.max(1, Math.min(4, count || 1)) as StageScene["cast"] });
  }
  function clearAvatars() { commit({ figures: [null, null, null, null], names: [null, null, null, null], cast: 1 }); }

  return (
    <>
    <FoldSection title="場景" compact className="scene-gold mt-1">
      
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-sm">而家模組：<strong>{moduleId ? (missions.data?.find((m) => m.id === moduleId)?.title || moduleId) : "未揀模組（通用）"}</strong></p>
          <select aria-label="揀模組" value={moduleId}
            className="h-10 min-w-52 shrink-0 rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-fg/30"
            onChange={(event) => {
              const mid = event.target.value;
              setModuleId(mid); moduleRef.current = mid; writeStageModule(mid);
              setPlaylist(readPlaylist(mid || undefined));
              setBoxes(readStageBoxes(mid || undefined));
              setEditBox(null); setPickBox(null);
              commit({ playlistIndex: -1, music: [], sfx: [], fx: EMPTY_FX });
            }}>
            <option value="">未揀模組（通用）</option>
            {(missions.data ?? []).map((mission) => (
              <option key={mission.id} value={mission.id}>{mission.code ? `${mission.code} ` : ""}{mission.title || "未命名模組"}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-border px-2 py-1.5">
          <span className="text-sm font-medium">強制玩家跟播放中場景</span>
          <select aria-label="跟隨場景隊伍" value={followCode} disabled={followOn}
            className="h-9 min-w-40 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm disabled:opacity-50"
            onChange={(e) => { setFollowCode(e.target.value); persistFollow(e.target.value, false); }}>
            <option value="">揀一隊…</option>
            {(followTeams.data ?? []).map((team) => <option key={team.code} value={team.code} disabled={team.memberTabIds.length === 0}>{team.code}{team.name ? ` ${team.name}` : ""}（{team.memberTabIds.length} 人）</option>)}
          </select>
          <button type="button" role="switch" aria-checked={followOn} aria-label="強制玩家跟播放中場景開關" disabled={followBusyUi} onClick={() => void toggleFollow()}
            className={`h-9 shrink-0 rounded-full px-4 text-sm ${followOn ? "bg-fg text-bg" : "bg-elevated"}`}>
            {followOn ? (followError ? "開：未跟到" : "開：全隊跟緊") : "關"}
          </button>
          {followError ? <span role="alert" className="w-full text-xs text-hp">{followError}</span> : null}
        </div>
        <div className="flex min-w-0 flex-col items-stretch gap-2 lg:flex-row">
          <div className="min-w-0 flex-1">
          <div ref={previewRef} className="mx-auto w-[min(100%,56.89dvh)] overflow-hidden rounded-[var(--radius-md)] border border-border bg-black">
            <div className="relative aspect-video w-full">
              {scene.background && scene.backgroundKind === "video" ? (
                <video key={scene.background} src={scene.background} autoPlay loop muted playsInline ref={(el) => { if (el) el.playbackRate = scene.controls.musicRate; }} className="absolute inset-0 size-full object-contain" />
              ) : scene.background ? (
                <img src={scene.background} alt="" className="absolute inset-0 size-full object-contain" />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-black text-2xl font-bold tracking-[0.2em] text-[#e8c87a]">電視未有畫面</div>
              )}
              <span className="absolute left-3 top-3 rounded-full bg-black/65 px-3 py-1 text-xs text-white">
                播緊：{currentLabel}{scene.backgroundKind === "video" ? " · 影片" : ""}
              </span>
              <button type="button" aria-label={scene.muted ? "開聲" : "靜音"} className="absolute right-3 top-3 h-9 cursor-pointer rounded-full bg-black/70 px-3 text-sm text-white" onClick={() => { const next = !scene.muted; commit({ muted: next }); if (next) { stopAdminAudio(); previewMusic(""); } }}>{scene.muted ? "🔇 靜音中" : "🔊 靜音"}</button>
              <div className="absolute inset-x-0 bottom-0 top-[18%] flex items-end justify-center gap-2 px-[6%]">
                {scene.figures.slice(0, scene.cast).map((src, index) => (
                  <span key={index} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                    {src ? <><PreviewFigure src={src} /><button type="button" aria-label={`移除頭像 ${scene.names[index] ?? ""}`} title="移除呢個頭像" onClick={() => removeAvatar(index)} className="absolute right-1 top-8 z-10 flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white opacity-90 hover:bg-red-900 focus-visible:ring-2 focus-visible:ring-white"><X className="size-4" /></button></> : null}
                  </span>
                ))}
              </div>
              {scene.showNames && scene.names.slice(0, scene.cast).some(Boolean) ? (
                <span className="absolute inset-x-0 bottom-3 truncate px-3 text-center text-sm text-white [text-shadow:0_1px_4px_#000]">
                  {scene.names.slice(0, scene.cast).filter(Boolean).join("　")}
                </span>
              ) : null}
            </div>
          </div>
          </div>
          <div className="w-full shrink-0 self-start rounded-[var(--radius-sm)] border border-border bg-surface p-2 lg:w-52">
            <div className="mb-1 flex h-7 items-center justify-between gap-2">
              <p className="text-xs font-semibold">播放控制</p>
              <button type="button" onClick={stopPlaying} className="h-7 shrink-0 cursor-pointer rounded-[var(--radius-sm)] bg-hp/90 px-2 text-xs font-medium text-white hover:bg-hp focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none">■ 停止</button>
            </div>
            <div className="grid gap-x-3 gap-y-1 sm:grid-cols-3 lg:grid-cols-1">
            {([
              ["音樂",[["musicVolume","音量",0,1,0.01],["musicRate","速度",0.5,1.5,0.05]]],
              ["音效",[["sfxVolume","音量",0,1,0.01]]],
              ["特效",[["fxSpeed","速度",0.3,2.5,0.1],["fxIntensity","強度",0,1,0.05],["fxDensity","密度",0.2,2,0.1]]],
            ] as const).map(([group,rows])=>(
              <div key={group} role="group" aria-label={group} className="min-w-0 border-t border-border pt-1 first:border-t-0 first:pt-0 sm:border-t-0 sm:pt-0 lg:border-t lg:pt-1 lg:first:border-t-0 lg:first:pt-0">
                <p className="text-[11px] font-semibold leading-4 tracking-wide text-muted">{group}</p>
                <div className="grid grid-cols-[2rem_minmax(0,1fr)_2.25rem] items-center gap-x-1.5">
                {rows.map(([key,label,min,max,step])=>(
                  <label key={key} className="contents text-[11px] text-muted">
                    <span className="flex h-6 items-center whitespace-nowrap">{label}</span>
                    <input type="range" aria-label={`${group}${label}`} min={min} max={max} step={step} value={scene.controls?.[key]??1} onChange={(e)=>setControl(key,Number(e.target.value))} className="h-6 w-full min-w-0 cursor-pointer accent-[var(--color-accent)]" />
                    <span className="flex h-5 items-center justify-center rounded bg-elevated px-0.5 text-[11px] tabular-nums text-fg">{Math.round((scene.controls?.[key]??1)*100)}%</span>
                  </label>
                ))}
                </div>
              </div>
            ))}
            </div>
          </div>
        </div>
      <div className="rounded-[var(--radius-sm)] border border-border px-2 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold">電視角色頭像（{shownAvatars.length}/4）</p>
          {shownAvatars.map((a) => (
            <span key={`${a.src}-${a.index}`} className="inline-flex h-9 items-center gap-1 rounded-full bg-elevated pl-3 pr-1 text-sm">
              {a.name ?? "角色"}
              <button type="button" aria-label={`移除 ${a.name ?? "角色"}`} title="移除" onClick={() => removeAvatar(a.index)} className="flex size-7 cursor-pointer items-center justify-center rounded-full bg-black/40 text-white hover:bg-red-900"><X className="size-4" /></button>
            </span>
          ))}
          {shownAvatars.length > 1 ? <button type="button" onClick={clearAvatars} className="h-9 cursor-pointer rounded-full border border-border px-3 text-sm hover:bg-elevated">全部移除</button> : null}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <input type="text" value={avatarSearch} onChange={(e) => setAvatarSearch(e.target.value)} placeholder="搜尋角色／NPC" aria-label="搜尋角色頭像" className="h-10 min-w-36 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm" />
          <select aria-label="揀角色頭像" value={avatarPick} onChange={(e) => setAvatarPick(e.target.value)} className="h-10 min-w-52 flex-[2] rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm">
            <option value="">揀角色／NPC 頭像…</option>
            {[...new Set(avatarOptions.map((o) => o.group))].map((group) => (
              <optgroup key={group} label={group}>
                {avatarOptions.filter((o) => o.group === group && (!avatarSearch.trim() || o.name.includes(avatarSearch.trim()))).map((o) => <option key={o.src} value={o.src} disabled={scene.figures.includes(o.src)}>{o.name}{scene.figures.includes(o.src) ? "（已喺電視）" : ""}</option>)}
              </optgroup>
            ))}
          </select>
          <button type="button" onClick={addAvatar} className="h-10 cursor-pointer rounded-[var(--radius-sm)] bg-fg px-4 text-sm font-semibold text-bg">＋ 加頭像上電視</button>
        </div>
      </div>
      <div>
        <p className="kicker mb-1">地點圖格</p>
        
        <input ref={boxFileRef} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="sr-only" aria-label="上載地圖圖或影片"
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void uploadToBox(uploadBoxRef.current, file); }} />
        {!boxesLoaded ? (
          <p className="py-6 text-sm text-muted">載入地點圖格緊…</p>
        ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: STAGE_BOX_COUNT }, (_, index) => {
            const box = boxes?.[index] ?? null;
            if (!box) {
              return (
                <button key={index} type="button" disabled={uploadingBox !== null} onClick={() => openEditBox(index)}
                  className="flex aspect-video w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-dashed border-border text-muted transition-colors hover:border-fg/50 hover:bg-elevated focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
                  aria-label={`第 ${index + 1} 格：加地圖或影片`}>
                  <ImagePlus className="size-5" />
                  <span className="text-xs">加地圖／影片</span>
                </button>
              );
            }
            const isNow = scene.background === box.src;
            return (
              <div key={index} className={`group relative overflow-hidden rounded-[var(--radius-sm)] border ${isNow ? "border-2 border-fg" : "border-border"}`}>
                <button type="button" aria-label={`清走第 ${index + 1} 格 ${box.label}`}
                  className="absolute right-1 top-1 z-10 flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
                  onClick={() => { if (setBox(index, null)) toast.success(`已清走第 ${index + 1} 格`); }}>
                  <X className="size-4" />
                </button>
                <button type="button" aria-label={`播 ${box.label}`} onClick={() => { commit({ background: box.src, backgroundKind: box.kind === "video" || isVideoSrc(box.src) ? "video" : "image", playlistIndex: -1, ...applyBoxFx(box) }); playAdminAudio(box); }} className="relative block w-full cursor-pointer text-left focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none">
                  <span className="relative block bg-black">{box.kind === "video" || isVideoSrc(box.src) ? <><video src={box.src} muted loop playsInline preload="metadata" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} className="aspect-video w-full object-contain" /><span className="absolute left-1.5 top-1.5 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white">▶ 影片</span></> : <img src={box.src} alt="" className="aspect-video w-full object-contain" />}</span>
                  <span title={box.place ? `${box.place} · ${box.label}` : box.label} className="block bg-elevated px-2 py-1.5 text-fg">
                    {box.place ? <span className="block truncate text-[11px] leading-tight text-muted">{box.place}</span> : null}
                    <span className="block truncate text-[13px] font-semibold leading-tight">{box.label}{isNow ? " · 播緊" : ""}</span>
                    {(box.music?.length || box.fx?.length || box.sfx?.length) ? <span className="mt-0.5 flex gap-1 text-[10px]">{box.music?.length ? <span className="rounded-full bg-fg/10 px-1.5 py-px">音樂×{box.music.length}</span> : null}{box.fx?.length ? <span className="rounded-full bg-fg/10 px-1.5 py-px">特效×{box.fx.length}</span> : null}{box.sfx?.length ? <span className="rounded-full bg-fg/10 px-1.5 py-px">特效音×{box.sfx.length}</span> : null}</span> : null}
                  </span>
                </button>
                <div className="flex bg-elevated text-xs text-fg lg:absolute lg:inset-x-0 lg:top-0 lg:bg-black/70 lg:text-white opacity-100 transition-opacity lg:pointer-events-none lg:opacity-0 lg:group-hover:pointer-events-auto lg:group-hover:opacity-100 lg:focus-within:pointer-events-auto lg:focus-within:opacity-100 lg:pr-10">
                  <button type="button" aria-label={`編輯第 ${index + 1} 格 ${box.label}`}
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center border-l border-border lg:border-white/25 hover:bg-fg/10 lg:hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
                    onClick={() => openEditBox(index)}>
                    <Pencil className="size-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )}
        {editBox !== null ? (
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`編輯第 ${editBox + 1} 格`} onClick={() => { setEditBox(null); setPickBox(null); }}>
          <div ref={editPanelRef} onClick={(e) => e.stopPropagation()} className="scene-gold max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-border p-3 shadow-2xl sm:rounded-[var(--radius-md)]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">第 {editBox + 1} 格{boxes?.[editBox] ? `：${boxes[editBox]!.label}` : "（空格）"}</p>
              <button type="button" aria-label="關閉編輯" onClick={() => { setEditBox(null); setPickBox(null); }}
                className="flex size-11 lg:size-9 cursor-pointer items-center justify-center rounded hover:bg-elevated"><X className="size-4" /></button>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="block text-xs text-subtle">地點標注
                <input value={draftPlace} onChange={(e) => setDraftPlace(e.target.value)} placeholder="地點標注"
                  className="mt-1 h-11 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm text-fg" />
              </label>
              <label className="block text-xs text-subtle">圖名
                <input value={draftLabel} onChange={(e) => setDraftLabel(e.target.value)} placeholder="名稱"
                  className="mt-1 h-11 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm text-fg" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={!boxes?.[editBox]}
                className="h-9 cursor-pointer rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:cursor-not-allowed disabled:opacity-40"
                onClick={() => { const box = boxes?.[editBox]; if (!box) return; if (setBox(editBox, { ...box, label: draftLabel.trim() || box.label, place: draftPlace.trim() })) toast.success("已儲存標注"); }}>
                儲存標注
              </button>
              <button type="button" className="h-9 cursor-pointer rounded-[var(--radius-sm)] bg-elevated px-3 text-sm hover:bg-border/60"
                onClick={() => setPickBox(pickBox === editBox ? null : editBox)}>
                {boxes?.[editBox] ? "換圖" : "揀圖／城區"}
              </button>
              <button type="button" disabled={uploadingBox !== null}
                className="h-9 cursor-pointer rounded-[var(--radius-sm)] bg-elevated px-3 text-sm hover:bg-border/60 disabled:opacity-50"
                onClick={() => { uploadBoxRef.current = editBox; boxFileRef.current?.click(); }}>
                {uploadingBox === editBox ? "上載緊…" : "上載圖／影片"}
              </button>
              <span className="flex min-w-56 flex-1 gap-1.5">
                <input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="影片 URL（mp4／webm）" aria-label="影片 URL" className="h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
                <button type="button" disabled={!videoUrl.trim()} className="h-9 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm disabled:opacity-40" onClick={() => { const prev = boxes?.[editBox]; const src = videoUrl.trim(); if (setBox(editBox, { music: prev?.music ?? [], fx: prev?.fx ?? [], sfx: prev?.sfx ?? [], src, kind: "video", label: draftLabel.trim() || prev?.label || "影片", place: draftPlace.trim() || prev?.place || "影片" })) { toast.success("影片已放入圖格"); setVideoUrl(""); } }}>加影片</button>
              </span>
              {boxes?.[editBox] ? (
                <button type="button" className="h-11 lg:h-9 cursor-pointer rounded-[var(--radius-sm)] px-4 text-sm text-hp hover:bg-elevated"
                  onClick={() => { if (setBox(editBox, null)) toast.success("已清空格"); setEditBox(null); setPickBox(null); }}>
                  清空格
                </button>
              ) : null}
            </div>
            {boxes?.[editBox] ? (() => {
              const box = boxes[editBox]!;
              const patch = (next: Partial<NonNullable<StageBox>>) => setBox(editBox, { ...box, ...next });
              const audioRow = (kind: "music" | "sfx", list: StageAudio[]) => (
                <div className="flex flex-wrap gap-1.5">
                  {list.map((a, i) => (
                    <span key={`${a.src}-${i}`} className="flex items-center gap-1 rounded-full bg-elevated px-2 py-1 text-xs">
                      {a.label}
                      <button type="button" aria-label={`移除 ${a.label}`} className="cursor-pointer px-1" onClick={() => patch({ [kind]: (box[kind] ?? []).filter((x) => x !== a) })}>✕</button>
                    </span>
                  ))}
                  {list.length === 0 ? <span className="text-xs text-muted">未加</span> : null}
                </div>
              );
              const uploadAudio = (kind: "music" | "sfx", file: File) => {
                const startModule = moduleRef.current; const startBox = editBox;
                if ((box[kind] ?? []).length >= 8) { toast.error("最多 8 首"); return; }
                if (file.size > 700_000) { toast.error("音檔太大（上限 700KB）"); return; }
                const reader = new FileReader();
                reader.onload = () => { if (moduleRef.current !== startModule) { toast.error("已切換模組，上載取消"); return; } const fresh = boxesRef.current?.[startBox]; if (!fresh) { toast.error("圖格已清走，上載取消"); return; } setBox(startBox, { ...fresh, [kind]: [...(fresh[kind] ?? []), { src: String(reader.result), label: file.name.replace(/\.[^.]+$/, "") }] }); };
                reader.readAsDataURL(file);
              };
              return (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-border p-2">
                  <label className="flex items-center gap-1.5 text-xs text-subtle">音樂種類
                    <select aria-label="揀音樂種類" value={musicCat || MUSIC_PRESETS.find((m) => m.id === box.music?.[0]?.src)?.category || MUSIC_CATEGORIES[0].id}
                      className="h-9 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg"
                      onChange={(e) => setMusicCat(e.target.value)}>
                      {MUSIC_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </label>
                  <label className="flex min-w-44 flex-1 items-center gap-1.5 text-xs text-subtle">音樂
                    <select aria-label="揀音樂" value={MUSIC_PRESETS.some((m) => m.id === box.music?.[0]?.src && m.category === (musicCat || MUSIC_PRESETS.find((x) => x.id === box.music?.[0]?.src)?.category || MUSIC_CATEGORIES[0].id)) || (box.music?.[0] && !MUSIC_PRESETS.some((m) => m.id === box.music?.[0]?.src)) ? (box.music?.[0]?.src ?? "") : ""}
                      className="h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg"
                      onChange={(e) => { const v = e.target.value; previewMusic(v); if (!v) { patch({ music: [] }); return; } const preset = MUSIC_PRESETS.find((m) => m.id === v); const picked = (box.music ?? []).find((a) => a.src === v) ?? (preset ? { src: preset.id, label: preset.label } : null); if (picked) patch({ music: [picked] }); }}>
                      <option value="">冇音樂</option>
                      {(MUSIC_CATEGORIES.find((c) => c.id === (musicCat || MUSIC_PRESETS.find((m) => m.id === box.music?.[0]?.src)?.category || MUSIC_CATEGORIES[0].id))?.tracks ?? []).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                      {(box.music ?? []).filter((a) => !MUSIC_PRESETS.some((m) => m.id === a.src)).map((a, i) => <option key={`${a.src}-${i}`} value={a.src}>{a.label}</option>)}
                    </select>
                  </label>
                  <input value={musicUrl} onChange={(e) => setMusicUrl(e.target.value)} placeholder="加音樂 URL" aria-label="音樂 URL"
                    className="h-9 min-w-40 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
                  <button type="button" className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm" disabled={!musicUrl.trim()}
                    onClick={() => { if ((box.music ?? []).length >= 8) { toast.error("最多 8 首"); return; } patch({ music: [{ src: musicUrl.trim(), label: musicUrl.trim().split("/").pop() || "音樂" }, ...(box.music ?? [])] }); setMusicUrl(""); }}>加</button>
                  <label className="flex h-9 cursor-pointer items-center rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">上載
                    <input type="file" accept="audio/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadAudio("music", f); }} />
                  </label>
                  <button type="button" className="h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg" aria-haspopup="dialog"
                    onClick={() => setFxPopup(true)}>
                    特效／特效音（{(box.fx?.length ?? 0) + (box.sfx?.length ?? 0)}）…
                  </button>
                  {fxPopup ? (
                    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="揀特效同特效音"
                      onClick={() => setFxPopup(false)}>
                      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[var(--radius-sm)] border border-border bg-bg p-3 shadow-2xl sm:rounded-[var(--radius-sm)]"
                        onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          <h3 className="font-serif text-base leading-none">特效／特效音</h3>
                          <span className="flex-1" />
                          <button type="button" aria-label="關閉" className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-elevated text-sm" onClick={() => setFxPopup(false)}>✕</button>
                        </div>
                        <p className="mt-2 text-xs text-subtle">特效</p>
                        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                          {STAGE_LOOPS.map(([key, label]) => {
                            const on = (box.fx ?? []).includes(key);
                            return (
                              <label key={key} className={`flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 text-sm ${on ? "border-fg bg-elevated" : "border-border"}`}>
                                <input type="checkbox" checked={on} className="size-4 shrink-0"
                                  onChange={() => patch({ fx: on ? (box.fx ?? []).filter((k) => k !== key) : [...(box.fx ?? []), key] })} />
                                {label}
                              </label>
                            );
                          })}
                        </div>
                        <p className="mt-3 text-xs text-subtle">特效音</p>
                        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                          {SFX_PRESETS.map((preset) => {
                            const on = (box.sfx ?? []).some((a) => a.src === preset.id);
                            return (
                              <label key={preset.id} className={`flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 text-sm ${on ? "border-fg bg-elevated" : "border-border"}`}>
                                <input type="checkbox" checked={on} className="size-4 shrink-0"
                                  onChange={() => { if (!on && (box.sfx ?? []).length >= 8) { toast.error("最多 8 個"); return; } patch({ sfx: on ? (box.sfx ?? []).filter((a) => a.src !== preset.id) : [...(box.sfx ?? []), { src: preset.id, label: preset.label }] }); }} />
                                {preset.label}
                              </label>
                            );
                          })}
                        </div>
                        <div className="mt-2">{audioRow("sfx", (box.sfx ?? []).filter((a) => !SFX_PRESETS.some((preset) => preset.id === a.src)))}</div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <input value={sfxUrl} onChange={(e) => setSfxUrl(e.target.value)} placeholder="特效音 URL" aria-label="特效音 URL"
                            className="h-9 min-w-44 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
                          <button type="button" className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm" disabled={!sfxUrl.trim()}
                            onClick={() => { if ((box.sfx ?? []).length >= 8) { toast.error("最多 8 個"); return; } patch({ sfx: [...(box.sfx ?? []), { src: sfxUrl.trim(), label: sfxUrl.trim().split("/").pop() || "特效音" }] }); setSfxUrl(""); }}>加特效音</button>
                          <label className="flex h-9 cursor-pointer items-center rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">上載特效音
                            <input type="file" accept="audio/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadAudio("sfx", f); }} />
                          </label>
                        </div>
                        <button type="button" className="mt-3 h-9 w-full rounded-[var(--radius-sm)] bg-fg text-sm text-bg" onClick={() => setFxPopup(false)}>完成</button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })() : null}
            {pickBox === editBox ? (
              <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="加圖／揀場景圖" onClick={() => setPickBox(null)}>
              <div onClick={(e) => e.stopPropagation()} className="scene-gold max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-t-2xl border border-border p-3 shadow-2xl sm:rounded-[var(--radius-md)]">
                <div className="mb-2 flex items-center justify-between gap-2"><p className="text-base font-semibold">加圖／揀場景圖</p><button type="button" aria-label="關閉加圖" onClick={() => setPickBox(null)} className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-elevated"><X className="size-4" /></button></div>
                <SceneFolderPicker
                  selectedSrc={boxes?.[editBox]?.src ?? null}
                  pickVerb="放入呢格"
                  onPick={(item) => {
                    const placed = setBox(editBox, {
                      music: boxes?.[editBox]?.music ?? [], fx: boxes?.[editBox]?.fx ?? [], sfx: boxes?.[editBox]?.sfx ?? [],
                      src: item.src, kind: "image",
                      label: draftLabel.trim() || item.label,
                      place: draftPlace.trim() || folderPathName(sceneLibrary.folders, item.folderId),
                    });
                    setDraftLabel(draftLabel.trim() || item.label);
                    setDraftPlace(draftPlace.trim() || folderPathName(sceneLibrary.folders, item.folderId));
                    setPickBox(null);
                    touchSceneRecent(item, queryClient);
                    if (placed) toast.success(`已放入第 ${editBox + 1} 格`);
                  }}
                />
              </div>
              </div>
            ) : null}
          </div>
          </div>
        ) : null}
      </div>
      </div>
      <details className="mt-2 rounded-[var(--radius-sm)] border border-border px-3 py-1.5">
        <summary className="flex h-9 cursor-pointer items-center text-sm">人物、特效同場景圖庫</summary>
        <div className="mt-2 max-h-[70dvh] space-y-3 overflow-y-auto pr-1">
      <button
        type="button"
        onClick={openDisplay}
        className="flex h-11 lg:h-9 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg"
      >
        <Monitor className="size-4" />
        打開畫面 2
      </button>
      <button
        type="button"
        onClick={() => commit({ showNames: !scene.showNames })}
        className={scene.showNames ? "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-elevated text-xs"}
      >
        {scene.showNames ? "名字顯示中" : "名字已關閉"}
      </button>
      <div className="grid grid-cols-4 gap-2">
        {([1, 2, 3, 4] as const).map((count) => (
          <button
            key={count}
            type="button"
            onClick={() => commit({ cast: count })}
            className={scene.cast === count ? "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-elevated text-xs"}
          >
            {count} 人
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => commit({ giant: !scene.giant })}
        className={scene.giant ? "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-elevated text-xs"}
      >
        {scene.giant ? "特大特寫：中間貼到底" : "一般大小"}
      </button>
      <button
        type="button"
        onClick={() => commit({ characterBox: !scene.characterBox })}
        className={scene.characterBox ? "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-elevated text-xs"}
      >
        {scene.characterBox ? "角色框開啟" : "角色框"}
      </button>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["zoom", "特寫"],
            ["body", "全身"],
          ] as const
        ).map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            onClick={() => {
              const figures = scene.figures.map((src) => retargetFigure(src, kind, cutouts.data ?? {})) as StageScene["figures"];
              commit({ figureKind: kind, figures });
            }}
            className={scene.figureKind === kind ? "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-elevated text-xs"}
          >
            {label}
          </button>
        ))}
      </div>
      <div>
        <p className="kicker mb-2">名字字形</p>
        <div className="grid grid-cols-3 gap-2">
          {NAME_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => commit({ nameFont: style.id })}
              className={scene.nameFont === style.id ? "rounded-[var(--radius-sm)] bg-fg px-2 py-2 text-bg" : "rounded-[var(--radius-sm)] bg-elevated px-2 py-2"}
            >
              <span className="block text-lg leading-none" style={{ fontFamily: style.family }}>
                {style.label}
              </span>
              <span className={scene.nameFont === style.id ? "mt-1 block text-[10px] text-bg/70" : "mt-1 block text-[10px] text-muted"}>{style.note}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="kicker mb-2">場景圖庫</p>
        <button
          type="button"
          onClick={() => commit({ background: null, backgroundKind: "image", playlistIndex: -1, music: [], sfx: [], fx: EMPTY_FX })}
          className="mb-2 h-10 lg:h-9 rounded-[var(--radius-sm)] border border-border px-4 text-xs text-muted transition-colors hover:bg-elevated focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
        >
          無背景
        </button>
        <SceneFolderPicker
          selectedSrc={scene.background}
          pickVerb="播"
          onPick={(item) => {
            commit({ background: item.src, backgroundKind: "image", playlistIndex: -1, music: [], sfx: [], fx: EMPTY_FX });
            touchSceneRecent(item, queryClient);
          }}
        />
      </div>
      <div>
        <p className="kicker mb-2">循環</p>
        <div className="grid grid-cols-4 gap-2">
          {STAGE_LOOPS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => commit({ fx: { ...scene.fx, [key]: !scene.fx?.[key] } })}
              className={scene.fx?.[key] ? "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 lg:h-9 rounded-[var(--radius-sm)] bg-elevated text-xs"}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="kicker mb-2">一次性</p>
        <div className="grid grid-cols-4 gap-2">
          {STAGE_HITS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => fire(key)}
              className="h-10 lg:h-9 rounded-[var(--radius-sm)] bg-elevated text-xs"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(SLOT_LABELS[scene.cast] ?? SLOT_LABELS[4]).map((label, index) => (
          <label key={label} className="block text-xs text-subtle">
            {label}
            <select
              value={scene.figures[index] ?? ""}
              onChange={(event) => {
                const figures = [...scene.figures] as StageScene["figures"];
                const names = [...scene.names] as StageScene["names"];
                const picked = event.target.selectedOptions[0]?.text?.replace(/（沒有[^）]*）$/, "") ?? "";
                figures[index] = event.target.value.startsWith("wait:") ? null : event.target.value || null;
                names[index] = figures[index] ? picked : null;
                commit({ figures, names });
              }}
              className="mt-1 h-10 lg:h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg"
            >
              <option value="">空</option>
              {missionCards.length > 0 ? (
                <optgroup label="模組相關角色">{missionCards.map(cardOption)}</optgroup>
              ) : null}
              {folders.map(([folder, people]) => (
                <optgroup key={folder} label={`NPC · ${folder}`}>
                  {people.map((person) => (
                    <option key={person.id} value={person.src}>
                      {person.name}
                    </option>
                  ))}
                </optgroup>
              ))}
              {playerCards.length > 0 ? (
                <optgroup label="玩家角色">{playerCards.map(cardOption)}</optgroup>
              ) : null}
            </select>
          </label>
        ))}
      </div>
        </div>
      </details>
    </FoldSection>
    <FoldSection title="強制全隊背景＋特效" className="mt-2">
      <TeamForcedLookPanel />
    </FoldSection>
    </>
  );
}
