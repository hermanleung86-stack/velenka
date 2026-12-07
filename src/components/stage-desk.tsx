import { useQuery } from "@tanstack/react-query";
import { Monitor } from "lucide-react";
import { FoldSection } from "@/components/fold-section";
import { BASIC_SCENES } from "@/lib/scenes";
import { listPartyBackdropsFn } from "@/lib/sheet/backdrop";
import { listCutoutsFn } from "@/lib/sheet/cutout";
import { listNpcsFn } from "@/lib/sheet/npcs";
import { loadAdventureFn } from "@/lib/sheet/server";
import { characterCutoutPath, portraitFileKey } from "@/lib/sheet/portrait-url";
import type { HubCard } from "@/lib/sheet/hub";
import { EMPTY_STAGE, NAME_STYLES, openStageOnSecondScreen, readStage, STAGE_HITS, STAGE_LOOPS, writeStage, type StageHitKey, type StageScene } from "@/lib/stage-scene";
import { useEffect, useState } from "react";

const SLOT_LABELS = {
  1: ["中央"],
  2: ["左", "右"],
  3: ["左", "中", "右"],
  4: ["左 1", "左 2", "右 2", "右 1"],
} as const;

function figureSrc(
  card: HubCard,
  cutouts: Record<string, { body?: number; zoom?: number; worn?: number; wornzoom?: number }>,
  kind: "zoom" | "body",
) {
  const meta = cutouts[portraitFileKey(card.tabId)] ?? cutouts[card.tabId];
  if (kind === "body" && meta?.worn) return characterCutoutPath(card.tabId, "worn", String(meta.worn));
  if (kind === "zoom" && meta?.wornzoom) return characterCutoutPath(card.tabId, "wornzoom", String(meta.wornzoom));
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
  cutouts: Record<string, { body?: number; zoom?: number; worn?: number; wornzoom?: number }>,
) {
  if (!src) return null;
  const match = src.match(/\/api\/character-cutout\/([^?]+)/);
  if (!match) return src;
  const id = decodeURIComponent(match[1] ?? "");
  const meta = cutouts[portraitFileKey(id)] ?? cutouts[id];
  if (kind === "body" && meta?.worn) return characterCutoutPath(id, "worn", String(meta.worn));
  if (kind === "zoom" && meta?.wornzoom) return characterCutoutPath(id, "wornzoom", String(meta.wornzoom));
  const stamp = kind === "body" ? meta?.body : meta?.zoom;
  if (!stamp) return src;
  return characterCutoutPath(id, kind, String(stamp));
}

export function StageDesk({ cards }: { cards: HubCard[] }) {
  const [scene, setScene] = useState<StageScene>(EMPTY_STAGE);
  const backdrops = useQuery({
    queryKey: ["party-backdrops"],
    queryFn: () => listPartyBackdropsFn(),
  });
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
  }, []);

  function commit(patch: Partial<StageScene>) {
    const next = { ...readStage(), ...patch };
    setScene(next);
    writeStage(next);
  }

  function openDisplay() {
    void openStageOnSecondScreen();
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

  return (
    <FoldSection title="畫面" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        畫面可排 1 到 4 人。特大特寫從畫面中間開始，一路貼到最底部。
      </p>
      <button
        type="button"
        onClick={openDisplay}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg"
      >
        <Monitor className="size-4" />
        打開畫面 2
      </button>
      <button
        type="button"
        onClick={() => commit({ showNames: !scene.showNames })}
        className={scene.showNames ? "h-10 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 rounded-[var(--radius-sm)] bg-elevated text-xs"}
      >
        {scene.showNames ? "名字顯示中" : "名字已關閉"}
      </button>
      <div className="grid grid-cols-4 gap-2">
        {([1, 2, 3, 4] as const).map((count) => (
          <button
            key={count}
            type="button"
            onClick={() => commit({ cast: count })}
            className={scene.cast === count ? "h-10 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 rounded-[var(--radius-sm)] bg-elevated text-xs"}
          >
            {count} 人
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => commit({ giant: !scene.giant })}
        className={scene.giant ? "h-10 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 rounded-[var(--radius-sm)] bg-elevated text-xs"}
      >
        {scene.giant ? "特大特寫：中間貼到底" : "一般大小"}
      </button>
      <button
        type="button"
        onClick={() => commit({ characterBox: !scene.characterBox })}
        className={scene.characterBox ? "h-10 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 rounded-[var(--radius-sm)] bg-elevated text-xs"}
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
            className={scene.figureKind === kind ? "h-10 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 rounded-[var(--radius-sm)] bg-elevated text-xs"}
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
        <p className="kicker mb-2">背景</p>
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => commit({ background: null })}
            className="h-16 rounded-[var(--radius-sm)] border border-border text-xs text-muted"
          >
            無
          </button>
          {BASIC_SCENES.map((sceneItem) => (
            <button
              key={sceneItem.id}
              type="button"
              onClick={() => commit({ background: sceneItem.src })}
              className={
                scene.background === sceneItem.src
                  ? "h-16 overflow-hidden rounded-[var(--radius-sm)] border-2 border-fg"
                  : "h-16 overflow-hidden rounded-[var(--radius-sm)] border border-border"
              }
            >
              <img src={sceneItem.src} alt={sceneItem.label} className="size-full object-cover" />
            </button>
          ))}
          {(backdrops.data ?? []).filter((row) => row.url).map((row) => (
            <button
              key={row.slot}
              type="button"
              onClick={() => commit({ background: row.url })}
              className={
                scene.background === row.url
                  ? "h-16 overflow-hidden rounded-[var(--radius-sm)] border-2 border-fg"
                  : "h-16 overflow-hidden rounded-[var(--radius-sm)] border border-border"
              }
            >
              <img src={row.url ?? ""} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="kicker mb-2">循環</p>
        <div className="grid grid-cols-4 gap-2">
          {STAGE_LOOPS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => commit({ fx: { ...scene.fx, [key]: !scene.fx?.[key] } })}
              className={scene.fx?.[key] ? "h-10 rounded-[var(--radius-sm)] bg-fg text-xs text-bg" : "h-10 rounded-[var(--radius-sm)] bg-elevated text-xs"}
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
              className="h-10 rounded-[var(--radius-sm)] bg-elevated text-xs"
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
                const picked = event.target.selectedOptions[0]?.text?.replace(/（沒有特寫）$/, "") ?? "";
                figures[index] = event.target.value.startsWith("wait:") ? null : event.target.value || null;
                names[index] = figures[index] ? picked : null;
                commit({ figures, names });
              }}
              className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg"
            >
              <option value="">空</option>
              {missionCards.length > 0 ? (
                <optgroup label="任務相關角色">{missionCards.map(cardOption)}</optgroup>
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
    </FoldSection>
  );
}
