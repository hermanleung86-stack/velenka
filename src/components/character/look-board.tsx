import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { JobBar } from "@/components/job-bar";
import { GmLine } from "@/components/gm-line";
import { isAdminUnlocked } from "@/lib/admin-gate";
import { getAccountFn, ownerLooksFn } from "@/lib/sheet/account";
import { cancelWardrobeFn, editWardrobeFn, joinWardrobeQueueFn, wardrobePlaceFn } from "@/lib/sheet/portrait-gen";
import { stablePortraitUrl } from "@/lib/sheet/portrait-url";
import type { Character, CharacterLook } from "@/lib/sheet/types";
import { listMissionsFn } from "@/lib/sheet/missions";
import { clearWardrobeImageFn, listWardrobeFn, missionUnlockId, patchWardrobeFn, unlockKind, wardrobePath, type WardrobeCard, type WardrobeGender } from "@/lib/sheet/wardrobe";
import { setLookGrantFn } from "@/lib/sheet/progress";
import { stripLookColor } from "@/lib/sheet/look-color";
import { deleteCharacterLookFn, deleteCutoutFn, listCharacterLooksFn, saveCharacterLookFn } from "@/lib/sheet/cutout";
import { cropBustFromBody, cutoutFromSrc } from "@/lib/portrait-cutout";
import { wearLook } from "@/lib/sheet/upgrade";
import { sceneSrc } from "@/lib/scenes";
import { OutfitStudio } from "@/components/character/outfit-studio";
import { useViewAs } from "@/lib/view-as";
import { parseOutfit } from "@/lib/sheet/look-catalog";
import { DRESS_FX, DressFx } from "@/components/dress-fx";

export function lookLabel(look?: CharacterLook) {
  const clothes = look?.clothes && !look.clothes.startsWith("w-") ? look.clothes : "";
  const parts = [look?.hair, clothes].filter(Boolean);
  return parts.length ? parts.join(" · ") : "";
}

export function closeupStyle(zoom: number, zoomX: number, zoomY: number): CSSProperties {
  const x = Math.min(100, Math.max(0, zoomX));
  const y = Math.min(100, Math.max(0, zoomY));
  return {
    objectPosition: `${x}% ${y}%`,
    transform: `scale(${zoom})`,
    transformOrigin: `${x}% ${y}%`,
  };
}

function edgeModeOf(value: unknown): "off" | "black" | "white" {
  if (value === "white") return "white";
  if (value === true || value === "black") return "black";
  return "off";
}

function edgeClass(mode: "off" | "black" | "white") {
  if (mode === "white") return " figure-edge-white";
  if (mode === "black") return " figure-edge";
  return "";
}

function wearerGender(gender: string): WardrobeGender | "" {
  if (/女/.test(gender)) return "女";
  if (/男/.test(gender)) return "男";
  return "";
}

function shrinkDataUrl(dataUrl: string, max = 768): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 768;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("無法縮圖"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("讀不到頭像"));
    img.src = dataUrl;
  });
}

export function cropCloseup(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scan = document.createElement("canvas");
      const scale = Math.min(1, 320 / Math.max(img.width, img.height));
      scan.width = Math.max(1, Math.round(img.width * scale));
      scan.height = Math.max(1, Math.round(img.height * scale));
      const scanCtx = scan.getContext("2d", { willReadFrequently: true });
      if (!scanCtx) {
        reject(new Error("無法裁切"));
        return;
      }
      scanCtx.drawImage(img, 0, 0, scan.width, scan.height);
      const pixels = scanCtx.getImageData(0, 0, scan.width, scan.height).data;
      let minX = scan.width;
      let minY = scan.height;
      let maxX = 0;
      let maxY = 0;
      let count = 0;
      for (let y = 0; y < scan.height; y++) {
        for (let x = 0; x < scan.width; x++) {
          if (pixels[(y * scan.width + x) * 4 + 3]! < 24) continue;
          count += 1;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
      const wide = img.width > img.height * 1.25;
      const sx = wide ? 0 : count < 40 ? 0 : minX / scale;
      const sy = wide ? 0 : count < 40 ? 0 : minY / scale;
      const sw = wide ? img.width / 2 : count < 40 ? img.width : (maxX - minX) / scale;
      const sh = wide ? img.height : count < 40 ? img.height : (maxY - minY) / scale;
      const cropH = sh * (wide ? 1 : 0.38);
      const cropW = wide ? sw : Math.min(sw, cropH * 0.92);
      const cropX = sx + (sw - cropW) / 2;
      const cap = 2048;
      const fit = Math.min(1, cap / Math.max(cropW, cropH, 1));
      const out = document.createElement("canvas");
      out.width = Math.max(1, Math.round(cropW * fit));
      out.height = Math.max(1, Math.round(cropH * fit));
      const ctx = out.getContext("2d");
      if (!ctx) {
        reject(new Error("無法裁切"));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, cropX, sy, cropW, cropH, 0, 0, out.width, out.height);
      resolve(out.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("讀不到全身圖"));
    img.src = dataUrl;
  });
}

async function readDataUrl(src: string) {
  if (src.startsWith("data:")) return src;
  const res = await fetch(src);
  if (!res.ok) throw new Error("讀不到圖片");
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("讀不到圖片"));
    reader.readAsDataURL(blob);
  });
}

async function loadPortrait(src: string) {
  const dataUrl = src.startsWith("data:")
    ? src
    : await new Promise<string>((resolve, reject) => {
        void fetch(src)
          .then(async (res) => {
            if (!res.ok) throw new Error("讀不到頭像");
            const blob = await res.blob();
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("讀不到頭像"));
            reader.readAsDataURL(blob);
          })
          .catch(reject);
      });
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1800;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("無法縮圖"));
        return;
      }
      ctx.fillStyle = "#d5d5d5";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.92));
    };
    img.onerror = () => reject(new Error("讀不到頭像"));
    img.src = dataUrl;
  });
}

export function LookBoard({
  character,
  manage = false,
  onBody,
  onZoom,
  onMotion,
  onChange,
  onClose,
}: {
  character: Character;
  manage?: boolean;
  onBody?: (dataUrl: string) => void;
  onZoom?: (dataUrl: string) => void;
  onMotion?: (dataUrl: string) => void;
  onChange: (next: Character) => void;
  onClose: () => void;
}) {
  const raw = character.downtime?.look;
  const look = {
    build: raw?.build === "瘦" || raw?.build === "壯" ? raw.build : "",
    face: raw?.face ?? "",
    expression: raw?.expression ?? "",
    clothes: raw?.clothes ?? "",
    hair: raw?.hair ?? "",
    hat: raw?.hat ?? "",
    pose: raw?.pose ?? "",
    shoes: raw?.shoes ?? "",
    accessory: raw?.accessory ?? "",
    coat: raw?.coat ?? "",
    motion: raw?.motion ?? "",
    scene: raw?.scene ?? "",
    fx: raw?.fx ?? "",
    place: Math.min(100, Math.max(0, Math.round(Number(raw?.place ?? 50) || 50))),
    zoom: Math.min(2.6, Math.max(1, Number(raw?.zoom) === 1.4 ? 1.5 : Number(raw?.zoom) || 1.5)),
    zoomX: Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(raw?.zoomX)) ? Number(raw?.zoomX) : 50))),
    zoomY: Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(raw?.zoomY)) ? Number(raw?.zoomY) : 30))),
    bodyScale: Math.min(2.6, Math.max(1, Number(raw?.bodyScale) === 1.7 ? 1.5 : Number(raw?.bodyScale) || 1.5)),
    bodyY: Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(raw?.bodyY)) ? Number(raw?.bodyY) : 50))),
    edge: edgeModeOf(raw?.edge),
    unlocked: raw?.unlocked ?? [],
    blocked: raw?.blocked ?? [],
    clothesUnlocked: raw?.clothesUnlocked ?? [],
    hairUnlocked: raw?.hairUnlocked ?? [],
    facesUnlocked: raw?.facesUnlocked ?? [],
    rendered: raw?.rendered ?? "",
  };
  const designs = useQuery({ queryKey: ["wardrobe"], queryFn: () => listWardrobeFn() });
  const [pick, setPick] = useState({
    clothes: look.clothes,
    hair: look.hair,
    expression: look.expression,
    hat: look.hat,
    pose: look.pose,
    shoes: look.shoes,
    accessory: look.accessory,
    coat: look.coat,
    motion: look.motion,
    scene: look.scene,
    fx: look.fx,
  });
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const [chosenId, setChosenId] = useState("");
  const [place, setPlace] = useState(look.place);
  const placeRef = useRef(place);
  placeRef.current = place;
  const [zoom, setZoom] = useState(look.zoom);
  const [zoomX, setZoomX] = useState(look.zoomX);
  const [zoomY, setZoomY] = useState(look.zoomY);
  const [bodyScale, setBodyScale] = useState(look.bodyScale);
  const [bodyY, setBodyY] = useState(look.bodyY);
  const bodyYRef = useRef(look.bodyY);
  bodyYRef.current = bodyY;
  const [edge, setEdge] = useState(look.edge);
  const edgeRef = useRef(look.edge);
  edgeRef.current = edge;
  const frameRef = useRef({ zoom: look.zoom, zoomX: look.zoomX, zoomY: look.zoomY, bodyScale: look.bodyScale });
  frameRef.current = { zoom, zoomX, zoomY, bodyScale };
  const drag = useRef<{ x: number; y: number; place: number; bodyY: number } | null>(null);
  const zoomDrag = useRef<{ x: number; y: number; zoomX: number; zoomY: number } | null>(null);
  const [preview, setPreview] = useState("");
  const [zoomPreview, setZoomPreview] = useState("");
  const [previewKind, setPreviewKind] = useState<"still" | "motion">("still");
  const [figureFallback, setFigureFallback] = useState("");
  const [held, setHeld] = useState("");
  const [busy, setBusy] = useState<"wait" | "gen" | "use" | null>(null);
  const [ahead, setAhead] = useState<number | null>(null);
  const [stage, setStage] = useState("準備");
  const [bar, setBar] = useState(0);
  const stopWait = useRef(false);
  const ticketRef = useRef("");
  const creepRef = useRef<number | null>(null);
  const gender = wearerGender(character.gender);
  const queryClient = useQueryClient();
  const saved = useQuery({
    queryKey: ["character-looks", character.tabId],
    queryFn: () => listCharacterLooksFn({ data: { id: character.tabId } }),
    enabled: Boolean(character.tabId),
  });
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => getAccountFn(),
  });
  const missions = useQuery({
    queryKey: ["missions"],
    queryFn: () => listMissionsFn(),
  });
  const [clerk, setClerk] = useState(false);
  const [studio, setStudio] = useState(false);
  const viewAs = useViewAs();
  const granting = clerk && viewAs === "off";
  const readonly = viewAs === "guest";
  useEffect(() => {
    setClerk(isAdminUnlocked());
  }, []);
  const ownerBag = useQuery({
    queryKey: ["owner-looks", character.tabId],
    queryFn: () => ownerLooksFn({ data: { id: character.tabId } }),
    enabled: viewAs === "owner",
  });
  const ledgerLooks = viewAs === "owner" ? (ownerBag.data?.looks ?? []) : viewAs === "guest" ? [] : (account.data?.ledger.looks ?? []);
  const ledgerBlocked = viewAs === "owner" ? (ownerBag.data?.blockedLooks ?? []) : viewAs === "guest" ? [] : (account.data?.ledger.blockedLooks ?? []);
  const rows = (designs.data ?? []).filter((row) => {
    const worn = [pick.clothes, pick.hair, pick.expression, pick.hat, pick.pose, pick.shoes, pick.accessory, pick.coat, pick.motion, pick.scene].some(
      (id) => id && (id === row.id || id === row.name || (row.src && id === row.src)),
    );
    if (row.listed === false && !worn) return false;
    if (!granting && gender && row.gender !== gender && row.gender !== "通用" && !worn) return false;
    return true;
  });
  const expressions = rows.filter((row) => row.kind === "表情");
  const hairs = rows.filter((row) => row.kind === "髮型");
  const hats = rows.filter((row) => row.kind === "帽子");
  const clothes = rows.filter((row) => row.kind === "衣服" || !row.kind);
  const coats = rows.filter((row) => row.kind === "外套");
  const outfits = rows.filter((row) => row.kind === "套裝");
  const poses = rows.filter((row) => row.kind === "動作");
  const shoes = rows.filter((row) => row.kind === "鞋子");
  const accessories = rows.filter((row) => row.kind === "飾物");
  const scenes = rows.filter((row) => row.kind === "背景");
  const wornOutfit =
    outfits.find((row) => {
      const recipe = parseOutfit(row.note);
      const same = (a: string, b: string) => a === b || (Boolean(a) && stripLookColor(a) === stripLookColor(b));
      const cloth = clothes.find((item) => same(item.name, recipe.clothes));
      return (
        same(pick.hair, recipe.hair) &&
        pick.coat === recipe.coat &&
        (pick.clothes === cloth?.id || same(pick.clothes, recipe.clothes) || same(pick.clothes, cloth?.name || "")) &&
        pick.shoes === recipe.shoes &&
        same(pick.hat, recipe.hat) &&
        same(pick.accessory, recipe.accessory) &&
        pick.expression === recipe.expression &&
        pick.pose === recipe.pose &&
        Boolean(recipe.clothes || recipe.hair)
      );
    })?.id || "";
  const ready = Boolean(
    pick.clothes || pick.hair || pick.pose || pick.shoes || pick.accessory || pick.expression || pick.hat || pick.coat,
  );
  const portraitSrc = character.portrait
    ? stablePortraitUrl(character.tabId, character.portrait) || character.portrait
    : "";
  const baseSrc = character.bodyPortrait
    ? stablePortraitUrl(character.tabId, character.bodyPortrait) || character.bodyPortrait
    : portraitSrc;
  const zoomSrc =
    stablePortraitUrl(character.tabId, character.zoomPortrait || character.portrait) ||
    character.zoomPortrait ||
    character.portrait ||
    baseSrc;

  function accountOwns(row: WardrobeCard) {
    if (look.blocked.includes(row.id) || ledgerBlocked.includes(row.id)) return false;
    if (viewAs === "guest") return unlockKind(row.unlock) === "basic";
    const kind = unlockKind(row.unlock);
    if (kind === "basic") return true;
    if (ledgerLooks.includes(row.id)) return true;
    if (look.unlocked.includes(row.id)) return true;
    if (kind === "mission") {
      const id = missionUnlockId(row.unlock);
      return (missions.data ?? []).some((mission) => mission.id === id && mission.done.includes(character.tabId));
    }
    if (kind === "locked" || kind === "gacha" || kind === "ending") return false;
    const blob = `${character.occupation} ${character.tags.join(" ")} ${character.bio} ${character.affiliation}`;
    return blob.includes(row.unlock);
  }

  function allowed(row: WardrobeCard) {
    return accountOwns(row);
  }

  async function grantLook(row: WardrobeCard, on: boolean) {
    const ask = on
      ? `為這個角色和主賬號解鎖「${row.name}」？`
      : `把「${row.name}」上鎖？這個角色和主賬號都不能再用。`;
    if (!window.confirm(ask)) return;
    try {
      await setLookGrantFn({ data: { id: character.tabId, lookId: row.id, on } });
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "未能更新解鎖");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["account"] });
    await queryClient.invalidateQueries({ queryKey: ["owner-looks", character.tabId] });
    const base = character.downtime?.look;
    if (!base || !character.downtime) return;
    onChange({
      ...character,
      downtime: {
        ...character.downtime,
        look: {
          ...base,
          unlocked: on ? [...new Set([...look.unlocked, row.id])] : look.unlocked.filter((id) => id !== row.id),
          blocked: on ? look.blocked.filter((id) => id !== row.id) : [...new Set([...(base.blocked ?? []), row.id])],
        },
      },
    });
  }

  function choose(patch: Partial<typeof pick>) {
    const next = { ...pickRef.current, ...patch };
    pickRef.current = next;
    setPick(next);
    setPreview("");
    setZoomPreview("");
    setPreviewKind("still");
    setFigureFallback("");
    commitFrame();
  }

  function applyOutfit(id: string) {
    if (!id) {
      choose({ coat: "", clothes: "", shoes: "", hat: "", accessory: "" });
      return;
    }
    const row = outfits.find((item) => item.id === id);
    if (!row) return;
    const recipe = parseOutfit(row.note);
    const cloth = clothes.find((item) => item.name === recipe.clothes);
    choose({
      hair: recipe.hair,
      coat: recipe.coat,
      clothes: cloth?.id || recipe.clothes,
      shoes: recipe.shoes,
      hat: recipe.hat,
      accessory: recipe.accessory,
      expression: recipe.expression,
      pose: recipe.pose,
    });
  }

  function stopBar() {
    if (creepRef.current) window.clearInterval(creepRef.current);
    creepRef.current = null;
  }

  function moveBar(from: number, to: number, label: string) {
    stopBar();
    setStage(label);
    setBar(from);
    creepRef.current = window.setInterval(() => {
      setBar((current) => {
        const next = current + Math.max(0.006, (to - current) * 0.08);
        return next >= to ? to : next;
      });
    }, 320);
  }

  useEffect(() => stopBar, []);

  async function cancelWait() {
    stopWait.current = true;
    const ticket = ticketRef.current;
    ticketRef.current = "";
    if (ticket) {
      try {
        await cancelWardrobeFn({ data: { ticket } });
      } catch {
        /* already gone */
      }
    }
    setAhead(null);
    setBusy(null);
    stopBar();
    setBar(0);
  }

  async function generate() {
    if (!ready || !baseSrc) return;
    const free = isAdminUnlocked();
    if (!free && (account.data?.ledger.tokens ?? 0) < 1) {
      toast.error("沒有 Token。請 GM 在後台發放。");
      return;
    }
    stopWait.current = false;
    setBusy("wait");
    moveBar(0.04, 0.16, "讀取角色");
    try {
      const image = await loadPortrait(baseSrc);
      if (stopWait.current) return;
      const joined = await joinWardrobeQueueFn();
      ticketRef.current = joined.ticket;
      let place = joined.ahead;
      setAhead(place);
      moveBar(0.16, 0.28, place > 0 ? `排隊 · 前面還有 ${place} 人` : "輪到你了");
      while (!stopWait.current && place > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        if (stopWait.current) return;
        const next = await wardrobePlaceFn({ data: { ticket: joined.ticket } });
        place = next.ahead;
        if (place < 0) throw new Error("排隊已取消");
        setAhead(place);
        setStage(place > 0 ? `排隊 · 前面還有 ${place} 人` : "輪到你了");
      }
      if (stopWait.current) return;
      setBusy("gen");
      moveBar(0.3, 0.52, "繪製全身");
      const chosen = pickRef.current;
      const cloth = clothes.find((row) => row.id === chosen.clothes);
      const clothesName = cloth?.name || (chosen.clothes.startsWith("w-") ? "" : chosen.clothes);
      const row = await editWardrobeFn({
        data: {
          image,
          clothes: clothesName,
          coat: chosen.coat,
          hair: chosen.hair,
          pose: chosen.pose,
          shoes: chosen.shoes,
          accessory: chosen.accessory,
          expression: chosen.expression,
          hat: chosen.hat,
          designId: cloth?.ready ? cloth.id : undefined,
          wearer: gender || cloth?.gender || "",
          ticket: joined.ticket,
          hold: true,
          tabId: character.tabId,
          clerkPin: "",
        },
      });
      if (stopWait.current) {
        await cancelWardrobeFn({ data: { ticket: joined.ticket } }).catch(() => undefined);
        return;
      }
      stopBar();
      setStage("全身去背");
      const bodyCut = await cutoutFromSrc(`data:${row.mime};base64,${row.b64}`, 1800, (value, text) => {
        setBar(0.55 + value * 0.2);
        if (text) setStage(`全身 · ${text}`);
      });
      let zoomCut = "";
      moveBar(0.76, 0.94, "從全身裁特寫");
      zoomCut = await cropBustFromBody(bodyCut);
      await cancelWardrobeFn({ data: { ticket: joined.ticket } }).catch(() => undefined);
      if (stopWait.current) return;
      setBar(0.98);
      setStage("存好預覽");
      setPreviewKind("still");
      setPreview(bodyCut);
      setZoomPreview(zoomCut);
      if (character.tabId) {
        await saveCharacterLookFn({ data: { id: character.tabId, dataUrl: bodyCut } });
        void queryClient.invalidateQueries({ queryKey: ["character-looks", character.tabId] });
        void queryClient.invalidateQueries({ queryKey: ["account"] });
      }
    } catch (error) {
      const ticket = ticketRef.current;
      if (ticket) await cancelWardrobeFn({ data: { ticket } }).catch(() => undefined);
      if (!stopWait.current) toast.error(error instanceof Error ? error.message : "換衣失敗");
    } finally {
      stopBar();
      ticketRef.current = "";
      setAhead(null);
      setBusy((current) => (current === "use" ? current : null));
    }
  }

  async function confirm() {
    if (!preview) return;
    if (previewKind === "motion" ? !onMotion : !onBody) return;
    setBusy("use");
    try {
      onChange(wearLook(character, framePatch()));
      if (previewKind === "motion") {
        if (!onMotion) return;
        onMotion(preview);
      } else {
        if (!onBody) return;
        onBody(await shrinkDataUrl(preview, 1800));
        if (zoomPreview && onZoom) onZoom(await shrinkDataUrl(zoomPreview, 1800));
      }
      setPreview("");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "無法替換");
    } finally {
      setBusy(null);
    }
  }

  async function useSaved(id: string, url: string) {
    if (!onBody) return;
    setBusy("use");
    try {
      const body = await readDataUrl(url);
      const zoom = await cropCloseup(body);
      onBody(await shrinkDataUrl(body, 1800));
      if (onZoom) onZoom(await shrinkDataUrl(zoom, 1800));
      setPreviewKind("still");
      setPreview(body);
      setZoomPreview(zoom);
      setChosenId(id);
      toast.success("已換回這張");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "換不回去");
    } finally {
      setBusy(null);
    }
  }

  async function wearBase() {
    if (!character.tabId) return;
    setBusy("use");
    try {
      await deleteCutoutFn({ data: { id: character.tabId, kind: "worn" } });
      await deleteCutoutFn({ data: { id: character.tabId, kind: "wornzoom" } });
      queryClient.setQueryData(["character", character.tabId], (current: Character | undefined) =>
        current ? { ...current, wornBody: null, wornZoom: null } : current,
      );
      setPreview("");
      setZoomPreview("");
      setChosenId("base");
      setFigureFallback("");
      toast.success("已回到基礎款");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "換不回去");
    } finally {
      setBusy(null);
    }
  }

  const wornBodySrc = character.wornBody
    ? stablePortraitUrl(character.tabId, character.wornBody) || character.wornBody
    : "";
  const wornZoomSrc = character.wornZoom
    ? stablePortraitUrl(character.tabId, character.wornZoom) || character.wornZoom
    : "";
  const generated = [...(saved.data ?? [])].filter((row) => !row.original).sort((a, b) => b.at - a.at);
  const selectedLook =
    chosenId && chosenId !== "base" ? generated.find((row) => row.id === chosenId)?.url || "" : "";
  const figureSrc = preview || selectedLook || (chosenId === "base" ? baseSrc : wornBodySrc || baseSrc);
  const figureKey = useRef(figureSrc);
  if (figureKey.current !== figureSrc) {
    figureKey.current = figureSrc;
    if (figureFallback) setFigureFallback("");
  }
  const shownFigure = figureKey.current === figureSrc ? figureFallback || figureSrc : figureSrc;
  const zoomShown = zoomPreview || (chosenId === "base" ? zoomSrc : wornZoomSrc || zoomSrc);

  async function removeLook(id: string) {
    if (!character.tabId) return;
    await deleteCharacterLookFn({ data: { id: character.tabId, lookId: id } });
    if (chosenId === id) {
      setChosenId("base");
      setPreview("");
      setZoomPreview("");
      await deleteCutoutFn({ data: { id: character.tabId, kind: "worn" } });
      await deleteCutoutFn({ data: { id: character.tabId, kind: "wornzoom" } });
      queryClient.setQueryData(["character", character.tabId], (current: Character | undefined) =>
        current ? { ...current, wornBody: null, wornZoom: null } : current,
      );
    }
    void queryClient.invalidateQueries({ queryKey: ["character-looks", character.tabId] });
  }

  function framePatch(next?: { zoom?: number; zoomX?: number; zoomY?: number; place?: number; bodyY?: number; bodyScale?: number; edge?: "off" | "black" | "white" }) {
    const frame = { ...frameRef.current, ...next };
    const mode = next?.edge ?? edgeRef.current;
    const edge: boolean | "white" = mode === "white" ? "white" : mode === "black";
    return {
      ...pickRef.current,
      place: next?.place ?? placeRef.current,
      bodyY: next?.bodyY ?? bodyYRef.current,
      zoom: frame.zoom,
      zoomX: frame.zoomX,
      zoomY: frame.zoomY,
      bodyScale: frame.bodyScale,
      edge,
    };
  }

  function commitFrame(next?: { zoom?: number; zoomX?: number; zoomY?: number; place?: number; bodyY?: number; bodyScale?: number; edge?: "off" | "black" | "white" }) {
    onChange(wearLook(character, framePatch(next)));
  }

  async function confirmPlace() {
    commitFrame();
    onClose();
  }

  if (studio) {
    return createPortal(<OutfitStudio character={character} onClose={() => setStudio(false)} />, document.body);
  }

  const board = (
    <div className="fixed inset-0 z-50 flex bg-bg" onClick={onClose}>
      <section
        role="dialog"
        aria-label="更衣室"
        className="flex h-dvh w-full flex-col overflow-hidden p-3"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 font-serif text-xl leading-tight"><GmLine id="look.title" fallback="更衣室" /></h2>
          <button type="button" onClick={() => setStudio(true)} className="h-11 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">造型</button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void confirmPlace()}
            className="h-11 shrink-0 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
          >
            <GmLine id="look.place" fallback="確定位置" />
          </button>
          <button type="button" aria-label="關閉" onClick={onClose} className="flex size-11 shrink-0 items-center justify-center">
            <X className="size-5" />
          </button>
        </div>
        <div className="mx-auto mt-2 grid w-full max-w-sm shrink-0 grid-cols-2 gap-2">
          <div
            className="relative aspect-[3/4] w-full touch-none overflow-hidden rounded-[var(--radius-sm)] bg-elevated"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, place, bodyY };
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              const width = event.currentTarget.clientWidth || 1;
              const height = event.currentTarget.clientHeight || 1;
              const nextX = Math.min(100, Math.max(0, drag.current.place + ((event.clientX - drag.current.x) / width) * 100));
              const nextY = Math.min(100, Math.max(0, drag.current.bodyY + ((event.clientY - drag.current.y) / height) * 100));
              placeRef.current = nextX;
              bodyYRef.current = nextY;
              setPlace(nextX);
              setBodyY(nextY);
            }}
            onPointerUp={() => {
              if (!drag.current) return;
              drag.current = null;
              commitFrame();
            }}
          >
            <img src={sceneSrc(pick.scene)} alt="" className="pointer-events-none absolute inset-0 size-full object-cover object-center" />
            <img
              src={shownFigure}
              alt=""
              onError={() => {
                if (!figureFallback && portraitSrc && portraitSrc !== figureSrc) setFigureFallback(portraitSrc);
              }}
              className={`pointer-events-none absolute inset-0 size-full origin-center object-contain object-center${edgeClass(edge)}`}
              style={{
                transform: `translate(${(place - 50) * 0.7}%, ${(bodyY - 50)}%) scale(${bodyScale})`,
              }}
            />
            <DressFx id={pick.fx} />
          </div>
          <div
            className="relative aspect-[3/4] w-full touch-none overflow-hidden rounded-[var(--radius-sm)] bg-elevated"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              zoomDrag.current = { x: event.clientX, y: event.clientY, zoomX, zoomY };
            }}
            onPointerMove={(event) => {
              if (!zoomDrag.current) return;
              const box = event.currentTarget.getBoundingClientRect();
              const nextX = Math.min(100, Math.max(0, zoomDrag.current.zoomX - ((event.clientX - zoomDrag.current.x) / (box.width || 1)) * 100));
              const nextY = Math.min(100, Math.max(0, zoomDrag.current.zoomY - ((event.clientY - zoomDrag.current.y) / (box.height || 1)) * 100));
              frameRef.current = { ...frameRef.current, zoomX: nextX, zoomY: nextY };
              setZoomX(nextX);
              setZoomY(nextY);
            }}
            onPointerUp={() => {
              if (!zoomDrag.current) return;
              zoomDrag.current = null;
              commitFrame();
            }}
          >
            <img src={sceneSrc(pick.scene)} alt="" className="pointer-events-none absolute inset-0 size-full object-cover object-center" />
            <img
              src={zoomShown}
              alt=""
              className={`pointer-events-none absolute inset-0 size-full origin-center object-cover object-center${edgeClass(edge)}`}
              style={closeupStyle(zoom, zoomX, zoomY)}
            />
            <DressFx id={pick.fx} />
          </div>
        </div>
        <div className="mt-2 space-y-2">
          {(
            [
              ["全身遠近", bodyScale, setBodyScale, 1, 2.6],
              ["特寫遠近", zoom, setZoom, 1, 2.6],
            ] as const
          ).map(([label, value, setValue]) => (
            <div key={label} className="flex items-center gap-2">
              <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted">
                <GmLine id={`look.${label}`} fallback={label} />
                <input
                  type="range"
                  min={1}
                  max={2.6}
                  step={0.05}
                  value={value}
                  onChange={(event) => setValue(Number(event.target.value))}
                  onPointerUp={() => commitFrame()}
                  className="min-w-0 flex-1"
                />
              </label>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = edge === "black" ? "off" : "black";
                    edgeRef.current = next;
                    setEdge(next);
                    commitFrame({ edge: next });
                  }}
                  className={edge === "black" ? "h-9 rounded-[var(--radius-sm)] bg-fg px-2 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-2 text-xs"}
                >
                  <GmLine id="look.edge.black" fallback="黑邊" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = edge === "white" ? "off" : "white";
                    edgeRef.current = next;
                    setEdge(next);
                    commitFrame({ edge: next });
                  }}
                  className={edge === "white" ? "h-9 rounded-[var(--radius-sm)] bg-fg px-2 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-2 text-xs"}
                >
                  <GmLine id="look.edge.white" fallback="白邊" />
                </button>
              </div>
            </div>
          ))}
        </div>
        {preview ? (
          <img src={baseSrc} alt="" className="mx-auto mt-2 h-16 w-16 rounded-[var(--radius-sm)] bg-elevated object-contain" />
        ) : null}
        <div className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto">
          {baseSrc ? (
            <div className="min-w-0">
              <p className="kicker">已存外觀</p>
              <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
                <button type="button" disabled={busy !== null} onClick={() => void wearBase()} className="w-14 shrink-0">
                  <img src={baseSrc} alt="" className="size-14 rounded-[var(--radius-sm)] bg-elevated object-cover object-top" />
                  <span className="mt-1 block truncate text-[10px] text-muted">基礎</span>
                </button>
                {generated.map((row, index) => {
                  const open = granting || (!readonly && (account.data?.ledger.figures ?? []).includes(index + 1));
                  return (
                    <div key={row.id} className="w-14 shrink-0">
                      <button type="button" disabled={busy !== null || !open} onClick={() => void useSaved(row.id, row.url)} className="w-full disabled:opacity-40">
                        <img src={row.url} alt="" className="size-14 rounded-[var(--radius-sm)] bg-elevated object-cover object-top" />
                      </button>
                      <span className="mt-1 flex items-center justify-between text-[10px] text-muted">
                        {open ? "已解鎖" : "扭蛋"}
                        {granting ? (
                          <button type="button" disabled={busy !== null} onClick={() => void removeLook(row.id)} className="text-fg">
                            刪
                          </button>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="套裝"
            rows={outfits}
            current={wornOutfit}
            held={held}
            allowed={allowed}
            onHold={setHeld}
            onPick={(id) => applyOutfit(id)}
            empty="不套用"
          />
          {wornOutfit ? (
            <p className="text-xs leading-relaxed text-muted"><GmLine id="look.outfitNote" fallback="套裝穿著時，衣服、帽子、外套、鞋子和飾物不能另選。按「不套用」才解開。髮型、表情、動作仍可換。" /></p>
          ) : null}
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="表情"
            rows={expressions}
            current={pick.expression}
            held={held}
            allowed={allowed}
            onHold={setHeld}
            onPick={(id) => choose({ expression: expressions.find((row) => row.id === id)?.name || "" })}
            empty="不換表情"
          />
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="髮型"
            rows={hairs}
            current={pick.hair}
            held={held}
            allowed={allowed}
            onHold={setHeld}
            onPick={(id) => choose({ hair: hairs.find((row) => row.id === id)?.name || "" })}
            empty="不換髮型"
          />
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="帽子"
            rows={hats}
            current={pick.hat}
            held={held}
            allowed={allowed}
            locked={Boolean(wornOutfit)}
            onHold={setHeld}
            onPick={(id) => choose({ hat: hats.find((row) => row.id === id)?.name || "" })}
            empty="不戴帽"
          />
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="衣服"
            rows={clothes}
            current={pick.clothes}
            held={held}
            allowed={allowed}
            locked={Boolean(wornOutfit)}
            onHold={setHeld}
            onPick={(id) => choose({ clothes: id })}
            empty="不換衣服"
          />
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="外套"
            rows={coats}
            current={pick.coat}
            held={held}
            allowed={allowed}
            locked={Boolean(wornOutfit)}
            onHold={setHeld}
            onPick={(id) => choose({ coat: coats.find((row) => row.id === id)?.name || "" })}
            empty="不穿外套"
          />
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="鞋子"
            rows={shoes}
            current={pick.shoes}
            held={held}
            allowed={allowed}
            locked={Boolean(wornOutfit)}
            onHold={setHeld}
            onPick={(id) => choose({ shoes: shoes.find((row) => row.id === id)?.name || "" })}
            empty="不換鞋"
          />
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="飾物"
            rows={accessories}
            current={pick.accessory}
            held={held}
            allowed={allowed}
            locked={Boolean(wornOutfit)}
            onHold={setHeld}
            onPick={(id) => choose({ accessory: accessories.find((row) => row.id === id)?.name || "" })}
            empty="不換飾物"
          />
          <div>
            <p className="kicker">特效</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => choose({ fx: "" })}
                className={!pick.fx ? "h-9 rounded-[var(--radius-sm)] bg-fg px-2 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-2 text-xs"}
              >
                不要
              </button>
              {DRESS_FX.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => choose({ fx: pick.fx === item.id ? "" : item.id })}
                  className={
                    pick.fx === item.id
                      ? "h-9 rounded-[var(--radius-sm)] bg-fg px-2 text-xs text-bg"
                      : "h-9 rounded-[var(--radius-sm)] bg-elevated px-2 text-xs"
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="場景"
            rows={scenes}
            current={
              scenes.find(
                (row) =>
                  row.src === pick.scene ||
                  wardrobePath(row.id, false, row.updatedAt) === pick.scene,
              )?.id || pick.scene
            }
            held={held}
            allowed={allowed}
            onHold={setHeld}
            onPick={(id) => {
              const row = scenes.find((item) => item.id === id);
              const scene = row?.src || (row ? wardrobePath(row.id, false, row.updatedAt) : "");
              const next = { ...pickRef.current, scene };
              pickRef.current = next;
              setPick(next);
              commitFrame();
            }}
            empty="不要場景"
          />
          <ItemGrid
            manage={manage}
            clerk={granting}
            readonly={readonly}
            onGrant={(row, on) => void grantLook(row, on)}
            title="動作"
            rows={poses}
            current={pick.pose}
            held={held}
            allowed={allowed}
            onHold={setHeld}
            onPick={(id) => choose({ pose: poses.find((row) => row.id === id)?.name || "" })}
            empty="保持動作"
          />
        </div>
        <div className="mt-2 shrink-0 space-y-2 border-t border-border bg-bg pt-2">
          <button
            type="button"
            disabled={!ready || busy !== null || !baseSrc || (!isAdminUnlocked() && (account.data?.ledger.tokens ?? 0) < 1)}
            onClick={() => void generate()}
            className="h-11 w-full rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50"
          >
            {busy === "wait" ? "排隊中…" : busy === "gen" ? "生成中…" : isAdminUnlocked() ? "生成" : "生成 · 1 Token"}
          </button>
          {busy === "wait" || busy === "gen" ? <JobBar label={stage} value={bar} /> : null}
          {busy === "wait" || busy === "gen" ? (
            <button type="button" onClick={() => void cancelWait()} className="h-10 w-full rounded-[var(--radius-sm)] bg-elevated text-sm">
              取消
            </button>
          ) : null}
          {preview ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setPreview("")}
                className="h-11 rounded-[var(--radius-sm)] bg-elevated text-sm"
              >
                放棄
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void confirm()}
                className="h-11 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg disabled:opacity-50"
              >
                {busy === "use" ? "替換中…" : "確定"}
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
  if (typeof document === "undefined") return null;
  return createPortal(board, document.body);
}

function ItemGrid({
  title,
  rows,
  current,
  held,
  allowed,
  locked = false,
  manage = false,
  clerk = false,
  readonly = false,
  onGrant,
  onHold,
  onPick,
  empty,
}: {
  title: string;
  rows: WardrobeCard[];
  current: string;
  held: string;
  allowed: (row: WardrobeCard) => boolean;
  locked?: boolean;
  manage?: boolean;
  clerk?: boolean;
  readonly?: boolean;
  onGrant?: (row: WardrobeCard, on: boolean) => void;
  onHold: (id: string) => void;
  onPick: (id: string) => void;
  empty: string;
}) {
  const queryClient = useQueryClient();
  const missions = useQuery({ queryKey: ["missions"], queryFn: () => listMissionsFn() });
  const [peek, setPeek] = useState<WardrobeCard | null>(null);
  const peekOpen = peek ? allowed(peek) : false;
  return (
    <div>
      <p className="kicker"><GmLine id={`look.sec.${title}`} fallback={title} /></p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={locked}
          onClick={() => onPick("")}
          className={!current ? "w-14 rounded-[var(--radius-sm)] bg-fg text-[10px] leading-tight text-bg disabled:opacity-40" : "w-14 rounded-[var(--radius-sm)] bg-elevated text-[10px] leading-tight disabled:opacity-40"}
        >
          <span className="flex size-14 items-center justify-center px-1 text-center">{empty}</span>
        </button>
        {rows.map((row) => {
          const open = allowed(row);
          const hidden = !open && !manage && !clerk;
          const on = Boolean(current) && (current === row.id || current === row.name || (row.src && current === row.src));
          return (
            <div
              key={row.id}
              role="button"
              tabIndex={0}
              onPointerDown={() => onHold(row.id)}
              onPointerUp={() => onHold("")}
              onPointerLeave={() => onHold("")}
              onClick={() => (clerk && onGrant ? onGrant(row, !open) : setPeek(row))}
              className={on ? "w-16 overflow-hidden rounded-[var(--radius-sm)] ring-2 ring-fg" : "w-16 overflow-hidden rounded-[var(--radius-sm)]"}
            >
              {hidden ? (
                <span className="flex size-14 items-center justify-center bg-neutral-950 shadow-[inset_0_0_12px_rgba(0,0,0,0.85)]">
                  <span className="font-serif text-2xl text-white/80">?</span>
                </span>
              ) : row.src || row.ready ? (
                <img src={row.src || wardrobePath(row.id, true, row.updatedAt)} alt="" className="size-14 object-cover" />
              ) : (
                <span className="flex size-14 items-center justify-center bg-elevated px-1 text-center text-[10px] leading-tight text-fg">{row.name}</span>
              )}
              <span className="block truncate px-0.5 py-0.5 text-center text-[10px] leading-tight">{row.name}</span>
              {hidden ? (
                <span className="block truncate px-0.5 pb-0.5 text-center text-[10px] leading-tight text-muted">
                  {lookUnlock(row.unlock, missions.data ?? [])}
                </span>
              ) : clerk && !open ? (
                <span className="block truncate px-0.5 pb-0.5 text-center text-[10px] leading-tight text-muted">未解鎖</span>
              ) : null}
              {manage ? (
                <span className="flex justify-center gap-1 px-0.5 pb-0.5">
                  <button
                    type="button"
                    className="text-[10px] text-muted"
                    onClick={(event) => {
                      event.stopPropagation();
                      const next = window.prompt("改名", row.name);
                      if (!next || next.trim() === row.name) return;
                      void patchWardrobeFn({ data: { id: row.id, name: next.trim(), unlock: row.unlock, gender: row.gender } }).then(() => {
                        void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
                      });
                    }}
                  >
                    改名
                  </button>
                  <button
                    type="button"
                    className="text-[10px] text-muted"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (!window.confirm("刪掉這張圖？之後可以再生成。")) return;
                      void clearWardrobeImageFn({ data: { id: row.id } }).then(() => {
                        void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
                      });
                    }}
                  >
                    刪圖
                  </button>
                </span>
              ) : null}
              {held === row.id ? (
                <span className="block px-0.5 pb-0.5 text-center text-[10px] leading-tight text-muted">
                  {row.note || (row.unlock ? row.unlock : "不用解鎖")}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      {peek ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-4" onClick={() => setPeek(null)}>
          <article className="w-full max-w-xs rounded-[var(--radius-sm)] bg-bg p-3" onClick={(event) => event.stopPropagation()}>
            {peekOpen || manage ? (
              peek.src || peek.ready ? (
                <img src={peek.src || wardrobePath(peek.id, false, peek.updatedAt)} alt="" className="mx-auto h-52 w-full object-contain" />
              ) : (
                <p className="flex h-40 items-center justify-center text-sm text-muted">{peek.name}</p>
              )
            ) : (
              <p className="flex h-40 items-center justify-center bg-neutral-950 font-serif text-6xl text-white/80 shadow-[inset_0_0_24px_rgba(0,0,0,0.85)]">?</p>
            )}
            <p className="mt-2 font-serif text-lg">{peek.name}</p>
            <p className="text-sm text-muted">{clerk && !peekOpen ? "未解鎖" : lookUnlock(peek.unlock, missions.data ?? [])}</p>
            {clerk && onGrant ? (
              <button
                type="button"
                onClick={() => {
                  onGrant(peek, !peekOpen);
                  setPeek(null);
                }}
                className="mt-3 h-11 w-full rounded-[var(--radius-sm)] bg-fg text-sm text-bg"
              >
                {peekOpen ? "上鎖" : "為角色和主賬號解鎖"}
              </button>
            ) : null}
            {peekOpen && !locked && !readonly ? (
              <button
                type="button"
                onClick={() => {
                  onPick(peek.id);
                  setPeek(null);
                }}
                className="mt-3 h-11 w-full rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg"
              >
                使用
              </button>
            ) : null}
            <button type="button" onClick={() => setPeek(null)} className="mt-2 h-10 w-full text-sm text-muted">
              關閉
            </button>
          </article>
        </div>
      ) : null}
    </div>
  );
}

function lookUnlock(value: string, missions: Array<{ id: string; title: string }>) {
  const kind = unlockKind(value);
  if (kind === "locked") return "未解鎖";
  if (kind === "basic") return "基礎，全部賬號都有";
  if (kind === "gacha") return "扭蛋解鎖";
  if (kind === "ending") return "結局獎勵";
  if (kind === "mission") {
    const title = missions.find((row) => row.id === missionUnlockId(value))?.title;
    return title ? `完成任務：${title}` : "完成指定任務";
  }
  return value ? `解鎖：${value}` : "沒有上鎖";
}
