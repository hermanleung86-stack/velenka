import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Images, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { JobBar, useJobProgress } from "@/components/job-bar";
import { ExportOverlay } from "@/components/export-overlay";
import {
  PARTY_BACKDROPS,
  PARTY_DESIGNS,
  COMIC_GROUNDS,
  COMIC_FRAMES,
  COMIC_COATS,
  COMIC_LAYOUTS,
  COMIC_LEADS,
  COMIC_LABELS,
  COMIC_NAME_STYLES,
  PARTY_FX,
  PARTY_RESULTS,
  PARTY_GAPS,
  PARTY_NAME_PLACES,
  PARTY_SIZES,
  PARTY_STAT_SIZES,
  PARTY_STAT_STYLES,
  partyPhotoFileName,
  renderPartyPhoto,
  type PartyDesignId,
  type ComicGroundId,
  type ComicFrameId,
  type ComicCoatId,
  type ComicLayoutId,
  type ComicLead,
  type ComicLabelId,
  type ComicNameStyleId,
  type PartyFxId,
  type PartyGapId,
  type PartyNamePlace,
  type PartyResultId,
  type PartyScene,
  type PartySizeId,
  type PartyStatSize,
  type PartyStatStyle,
} from "@/lib/party-photo";
import { listPartyBackdropsFn } from "@/lib/sheet/backdrop";
import { loadPartyMissionFn } from "@/lib/sheet/missions";
import { loadAdventureFn, loadCharacterFn } from "@/lib/sheet/server";
import type { Character } from "@/lib/sheet/types";
import { cn } from "@/lib/utils";

type PaintPatch = {
  scene?: PartyScene;
  gap?: PartyGapId;
  size?: PartySizeId;
  namePlace?: PartyNamePlace;
  stats?: PartyStatStyle;
  statSize?: PartyStatSize;
  fx?: PartyFxId;
  outline?: boolean;
  mission?: boolean;
  result?: PartyResultId;
  design?: PartyDesignId;
  ground?: ComicGroundId;
  frame?: ComicFrameId;
  coat?: ComicCoatId;
  layout?: ComicLayoutId;
  lead?: ComicLead;
  vip?: boolean;
  label?: ComicLabelId;
  nameStyle?: ComicNameStyleId;
  slogan?: string;
};

export function PartyPhotoExport({ current }: { current: Character }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const composeProgress = useJobProgress(busy);
  const [fileName, setFileName] = useState("velenka-party.png");
  const [members, setMembers] = useState<Character[]>([]);
  const [scene, setScene] = useState<PartyScene>({ kind: "preset", id: "hall" });
  const [gap, setGap] = useState<PartyGapId>("pair");
  const [size, setSize] = useState<PartySizeId>("m");
  const [namePlace, setNamePlace] = useState<PartyNamePlace>("off");
  const [stats, setStats] = useState<PartyStatStyle>("black");
  const [statSize, setStatSize] = useState<PartyStatSize>("s");
  const [fx, setFx] = useState<PartyFxId>("petals");
  const [outline, setOutline] = useState(true);
  const [showMission, setShowMission] = useState(true);
  const [result, setResult] = useState<PartyResultId>("completed");
  const [design, setDesign] = useState<PartyDesignId>("comic");
  const [ground, setGround] = useState<ComicGroundId>("burst");
  const [frame, setFrame] = useState<ComicFrameId>("ink");
  const [coat, setCoat] = useState<ComicCoatId>("off");
  const [layout, setLayout] = useState<ComicLayoutId>("skew");
  const [lead, setLead] = useState<ComicLead>(0);
  const [vip, setVip] = useState(false);
  const [label, setLabel] = useState<ComicLabelId>("name");
  const [nameStyle, setNameStyle] = useState<ComicNameStyleId>("brush");
  const [slogan, setSlogan] = useState("");
  const adventure = useQuery({
    queryKey: ["adventure"],
    queryFn: () => loadAdventureFn(),
  });
  const backdrops = useQuery({
    queryKey: ["party-backdrops"],
    queryFn: () => listPartyBackdropsFn(),
  });
  const liveMission = useQuery({
    queryKey: ["party-mission"],
    queryFn: () => loadPartyMissionFn(),
  });
  const custom = (backdrops.data ?? []).filter((row) => row.url);

  async function loadMembers() {
    const ids = (adventure.data ?? (await loadAdventureFn())).map((id) => id.trim()).filter(Boolean);
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      toast.error("還沒有組隊。請先到 GM 房間勾選隊伍");
      return [];
    }
    const next: Character[] = [];
    for (const id of unique.slice(0, 8)) {
      try {
        const row = await loadCharacterFn({ data: { id } });
        if (row) next.push(row);
      } catch {
        /* skip missing */
      }
    }
    if (next.length === 0) next.push(current);
    setMembers(next);
    return next;
  }

  async function paint(cast: Character[], patch: PaintPatch = {}) {
    const nextScene = patch.scene ?? scene;
    const nextGap = patch.gap ?? gap;
    const nextSize = patch.size ?? size;
    const nextPlace = patch.namePlace ?? namePlace;
    const nextStats = patch.stats ?? stats;
    const nextStatSize = patch.statSize ?? statSize;
    const nextFx = patch.fx ?? fx;
    const nextOutline = patch.outline ?? outline;
    const nextMission = patch.mission ?? showMission;
    const nextResult = patch.result ?? result;
    const nextDesign = patch.design ?? design;
    const nextGround = patch.ground ?? ground;
    const nextFrame = patch.frame ?? frame;
    const nextCoat = patch.coat ?? coat;
    const nextLayout = patch.layout ?? layout;
    const nextLead = patch.lead ?? lead;
    const nextVip = patch.vip ?? vip;
    const nextLabel = patch.label ?? label;
    const nextNameStyle = patch.nameStyle ?? nameStyle;
    const nextSlogan = patch.slogan !== undefined ? patch.slogan : slogan;
    setBusy(true);
    try {
      const mission = nextMission
        ? liveMission.data?.label || (await loadPartyMissionFn()).label
        : "";
      const blob = await renderPartyPhoto(cast, {
        scene: nextScene,
        gap: nextGap,
        size: nextSize,
        namePlace: nextPlace,
        nameFont: "sans",
        titleFont: "script",
        ink: "light",
        stats: nextStats,
        statSize: nextStatSize,
        fx: nextFx,
        outline: nextOutline,
        missionTitle: mission,
        result: nextResult,
        design: nextDesign,
        ground: nextGround,
        frame: nextFrame,
        coat: nextCoat,
        layout: nextLayout,
        lead: nextLead,
        vip: nextVip,
        label: nextLabel,
        nameStyle: nextNameStyle,
        slogan: nextSlogan,
      });
      setFileName(partyPhotoFileName(cast, nextDesign));
      const href = URL.createObjectURL(blob);
      setUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return href;
      });
    } catch {
      toast.error("無法繪製隊伍合照");
    } finally {
      setBusy(false);
    }
  }

  async function openDesk() {
    setBusy(true);
    try {
      const cast = await loadMembers();
      if (cast.length === 0) return;
      const rows = backdrops.data ?? (await listPartyBackdropsFn());
      const filled = rows.filter((row) => row.url);
      const next: PartyScene = filled[0]?.url
        ? { kind: "custom", src: filled[0].url }
        : scene;
      setScene(next);
      setOpen(true);
      await paint(cast, { scene: next });
    } finally {
      setBusy(false);
    }
  }

  async function apply(patch: PaintPatch) {
    if (patch.scene) setScene(patch.scene);
    if (patch.gap) setGap(patch.gap);
    if (patch.size) setSize(patch.size);
    if (patch.namePlace) setNamePlace(patch.namePlace);
    if (patch.stats) setStats(patch.stats);
    if (patch.statSize) setStatSize(patch.statSize);
    if (patch.fx) setFx(patch.fx);
    if (patch.outline != null) setOutline(patch.outline);
    if (patch.mission != null) setShowMission(patch.mission);
    if (patch.result) setResult(patch.result);
    if (patch.design) setDesign(patch.design);
    if (patch.ground) setGround(patch.ground);
    if (patch.frame) setFrame(patch.frame);
    if (patch.coat) setCoat(patch.coat);
    if (patch.layout) setLayout(patch.layout);
    if (patch.lead != null) setLead(patch.lead);
    if (patch.vip != null) setVip(patch.vip);
    if (patch.label) setLabel(patch.label);
    if (patch.nameStyle) setNameStyle(patch.nameStyle);
    if (patch.slogan !== undefined) setSlogan(patch.slogan);
    const cast = members.length ? members : await loadMembers();
    if (cast.length === 0) return;
    await paint(cast, patch);
  }

  function sameScene(next: PartyScene) {
    if (scene.kind === "preset" && next.kind === "preset") return scene.id === next.id;
    if (scene.kind === "custom" && next.kind === "custom") return scene.src === next.src;
    return false;
  }

  async function blobOf() {
    if (!url) return null;
    const res = await fetch(url);
    return res.blob();
  }

  async function download() {
    const blob = await blobOf();
    if (!blob) return;
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(href);
    toast.success("已下載隊伍合照");
  }

  async function share() {
    const blob = await blobOf();
    if (!blob) return;
    const file = new File([blob], fileName, { type: "image/png" });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    try {
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: "瓦倫卡 · 隊伍合照",
          text: "市政廳檔案室隊伍合照",
        });
        return;
      }
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast.success("已複製合照，可貼到 Instagram / WhatsApp / Discord");
    } catch {
      await download();
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label="隊伍合照"
        title="生成隊伍合照"
        onClick={() => void openDesk()}
        disabled={busy}
        className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-fg hover:bg-elevated disabled:opacity-50"
      >
        <Images className="size-5" />
      </button>
      {open ? (
        <ExportOverlay
          kicker="PARTY PHOTO"
          title="隊伍合照"
          onClose={() => setOpen(false)}
        >
          <p className="kicker mb-2 mt-3">版面</p>
          <div className="grid grid-cols-2 gap-2">
            {PARTY_DESIGNS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => void apply({ design: item.id })}
                className={cn(
                  "h-10 rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  design === item.id
                    ? "border-fg bg-elevated text-fg"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          {design === "comic" ? (
            <>
              <p className="kicker mb-2 mt-3">漫畫背景</p>
              <div className="grid grid-cols-4 gap-2">
                {COMIC_GROUNDS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void apply({ ground: item.id })}
                    className={cn(
                      "h-14 rounded-[var(--radius-sm)] border text-[11px] tracking-wide",
                      ground === item.id
                        ? "border-fg bg-elevated text-fg"
                        : "border-transparent text-muted hover:text-fg",
                    )}
                  >
                    <span
                      className="mx-auto mb-1 block h-3 w-8 rounded-sm border border-border"
                      style={{ background: item.swatch }}
                    />
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="kicker mb-2 mt-3">格子排列</p>
              <div className="grid grid-cols-4 gap-2">
                {COMIC_LAYOUTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void apply({ layout: item.id })}
                    className={cn(
                      "h-10 rounded-[var(--radius-sm)] border text-[11px] tracking-wide",
                      layout === item.id
                        ? "border-fg bg-elevated text-fg"
                        : "border-transparent text-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="kicker mb-2 mt-3">排位</p>
              <div className="grid grid-cols-4 gap-2">
                {COMIC_LEADS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy || item.id >= Math.max(1, members.length)}
                    onClick={() => void apply({ lead: item.id })}
                    className={cn(
                      "h-10 rounded-[var(--radius-sm)] border text-[11px] tracking-wide",
                      lead === item.id
                        ? "border-fg bg-elevated text-fg"
                        : "border-transparent text-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void apply({ vip: !vip })}
                className={cn(
                  "mt-2 h-10 w-full rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  vip ? "border-fg bg-elevated text-fg" : "border-transparent text-muted hover:text-fg",
                )}
              >
                {vip ? "MVP 標記 開" : "MVP 標記"}
              </button>
              <p className="kicker mb-2 mt-3">名字</p>
              <div className="grid grid-cols-2 gap-2">
                {COMIC_LABELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void apply({ label: item.id })}
                    className={cn(
                      "h-10 rounded-[var(--radius-sm)] border text-[11px] tracking-wide",
                      label === item.id
                        ? "border-fg bg-elevated text-fg"
                        : "border-transparent text-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="kicker mb-2 mt-3">名字字樣</p>
              <div className="grid grid-cols-4 gap-2">
                {COMIC_NAME_STYLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void apply({ nameStyle: item.id })}
                    className={cn(
                      "h-10 rounded-[var(--radius-sm)] border text-[11px] tracking-wide",
                      nameStyle === item.id
                        ? "border-fg bg-elevated text-fg"
                        : "border-transparent text-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="kicker mb-2 mt-3">自訂句子</p>
              <input
                value={slogan}
                disabled={busy}
                onChange={(event) => setSlogan(event.target.value)}
                onBlur={() => void apply({ slogan })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void apply({ slogan });
                }}
                placeholder="自訂標語"
                className="h-10 w-full rounded-[var(--radius-sm)] border border-border bg-elevated px-3 text-sm text-fg"
              />
              <p className="kicker mb-2 mt-3">漫畫框</p>
              <div className="grid grid-cols-4 gap-2">
                {COMIC_FRAMES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void apply({ frame: item.id })}
                    className={cn(
                      "h-10 rounded-[var(--radius-sm)] border text-[11px] tracking-wide",
                      frame === item.id
                        ? "border-fg bg-elevated text-fg"
                        : "border-transparent text-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="kicker mb-2 mt-3">表面塗層</p>
              <div className="grid grid-cols-5 gap-2">
                {COMIC_COATS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void apply({ coat: item.id })}
                    className={cn(
                      "h-10 rounded-[var(--radius-sm)] border text-[11px] tracking-wide",
                      coat === item.id
                        ? "border-fg bg-elevated text-fg"
                        : "border-transparent text-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {design === "line" ? (
            <>
          <p className="kicker mb-2 mt-3">距離</p>
          <div className="grid grid-cols-4 gap-2">
            {PARTY_GAPS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => void apply({ gap: item.id })}
                className={cn(
                  "h-10 rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  gap === item.id
                    ? "border-fg bg-elevated text-fg"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="kicker mb-2 mt-3">大小</p>
          <div className="grid grid-cols-3 gap-2">
            {PARTY_SIZES.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => void apply({ size: item.id })}
                className={cn(
                  "h-10 rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  size === item.id
                    ? "border-fg bg-elevated text-fg"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="kicker mb-2 mt-3">名字</p>
          <div className="grid grid-cols-3 gap-2">
            {PARTY_NAME_PLACES.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => void apply({ namePlace: item.id })}
                className={cn(
                  "h-10 rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  namePlace === item.id
                    ? "border-fg bg-elevated text-fg"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="kicker mb-2 mt-3">狀態表</p>
          <div className="grid grid-cols-3 gap-2">
            {PARTY_STAT_STYLES.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => void apply({ stats: item.id })}
                className={cn(
                  "h-10 rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  stats === item.id
                    ? "border-fg bg-elevated text-fg"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="kicker mb-2 mt-3">狀態表大小</p>
          <div className="grid grid-cols-3 gap-2">
            {PARTY_STAT_SIZES.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy || stats === "off"}
                onClick={() => void apply({ statSize: item.id })}
                className={cn(
                  "h-10 rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  statSize === item.id
                    ? "border-fg bg-elevated text-fg"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="kicker mb-2 mt-3">特效層</p>
          <div className="grid grid-cols-4 gap-2">
            {PARTY_FX.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => void apply({ fx: item.id })}
                className={cn(
                  "h-10 rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  fx === item.id
                    ? "border-fg bg-elevated text-fg"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="kicker mb-2 mt-3">附加</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void apply({ outline: !outline })}
            className={cn(
              "h-10 w-full rounded-[var(--radius-sm)] border text-xs tracking-wide",
              outline
                ? "border-fg bg-elevated text-fg"
                : "border-transparent text-muted hover:text-fg",
            )}
          >
            {outline ? "黑邊 開" : "黑邊"}
          </button>
          {custom.length > 0 ? (
            <>
              <p className="kicker mb-2 mt-3">上載背景</p>
              <div className="grid grid-cols-4 gap-2">
                {custom.map((row) => (
                  <button
                    key={row.slot}
                    type="button"
                    disabled={busy}
                    onClick={() => void apply({ scene: { kind: "custom", src: row.url! } })}
                    className={cn(
                      "overflow-hidden rounded-[var(--radius-sm)] border",
                      sameScene({ kind: "custom", src: row.url! })
                        ? "border-fg"
                        : "border-transparent",
                    )}
                  >
                    <img src={row.url!} alt="" className="h-10 w-full object-cover" />
                    <span className="block px-1 py-1 text-center text-[10px] tracking-wide text-muted">
                      {row.slot}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
          <p className="kicker mb-2 mt-3">預設背景</p>
          <div className="grid grid-cols-4 gap-2">
            {PARTY_BACKDROPS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => void apply({ scene: { kind: "preset", id: item.id } })}
                className={cn(
                  "overflow-hidden rounded-[var(--radius-sm)] border text-left",
                  sameScene({ kind: "preset", id: item.id })
                    ? "border-fg"
                    : "border-transparent",
                )}
              >
                <img
                  src={item.src}
                  alt=""
                  className="h-10 w-full object-cover"
                />
                <span className="block px-1 py-1 text-center text-[10px] tracking-wide text-muted">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
            </>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-muted">
              漫畫頁。每個人的特寫鋪滿格子，名字在格外。可換背景、框和表面塗層。
            </p>
          )}
          {!liveMission.data?.label ? (
            <p className="mt-3 text-[11px] text-muted">GM 組隊分頁還沒選現在任務。</p>
          ) : (
            <p className="mt-3 text-[11px] text-muted">現在任務：{liveMission.data.label}</p>
          )}
          <button
            type="button"
            disabled={busy || !liveMission.data?.label}
            onClick={() => void apply({ mission: !showMission })}
            className={cn(
              "mt-2 h-10 w-full rounded-[var(--radius-sm)] border text-xs tracking-wide",
              showMission
                ? "border-fg bg-elevated text-fg"
                : "border-transparent text-muted hover:text-fg",
            )}
          >
            {showMission ? "今日副本 開" : "今日副本"}
          </button>
          <p className="kicker mb-2 mt-3">副本結果</p>
          <div className="grid grid-cols-3 gap-2">
            {PARTY_RESULTS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => void apply({ result: item.id })}
                className={cn(
                  "h-10 rounded-[var(--radius-sm)] border text-xs tracking-wide",
                  result === item.id
                    ? "border-fg bg-elevated text-fg"
                    : "border-transparent text-muted hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          {url ? (
            <img
              src={url}
              alt="隊伍合照"
              className="mx-auto mt-3 max-h-[48dvh] w-auto max-w-full rounded-[var(--radius-md)] border border-border object-contain"
            />
          ) : (
            <div className="mt-3 flex h-40 flex-col items-center justify-center gap-3 rounded-[var(--radius-md)] bg-elevated px-4 text-sm text-muted">
              {busy ? <JobBar label="合成合照" value={composeProgress} /> : design === "comic" ? "漫畫頁" : "選擇背景"}
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {design === "comic"
              ? "漫畫頁。CITY OF VELENKA 在右邊直排。任務同一行是自訂句子，右邊寫 Completed 或 Failed。"
              : "去背全身圖前後排站位。背景可在 GM 房間上載，最多 8 張。"}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => void download()} disabled={!url}>
              <Download className="size-4" />
              下載
            </Button>
            <Button type="button" onClick={() => void share()} disabled={!url}>
              <Share2 className="size-4" />
              分享
            </Button>
          </div>
        </ExportOverlay>
      ) : null}
    </>
  );
}
