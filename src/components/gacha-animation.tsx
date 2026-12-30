import type { ReactNode } from "react";

export type GachaAnimId = "capsule" | "envelope" | "portal" | "slots" | "chest";
export type GachaAnimMode = "series" | "random" | GachaAnimId;
export type GachaPhase = "idle" | "shaking" | "revealed";

export const GACHA_ANIMS: { id: GachaAnimId; label: string }[] = [
  { id: "capsule", label: "扭蛋" },
  { id: "envelope", label: "信封" },
  { id: "portal", label: "術式門" },
  { id: "slots", label: "老虎機" },
  { id: "chest", label: "寶箱" },
];

/** 系列動畫：學生扭蛋／靈探術式門／快速應變老虎機／邊防寶箱／貴族信封。 */
export const SERIES_GACHA_ANIMS: { label: string; anim: GachaAnimId; test: RegExp }[] = [
  { label: "靈探", anim: "portal", test: /靈探|偵探|黑貓/ },
  { label: "快速應變", anim: "slots", test: /快速應變|執法|特殊部隊/ },
  { label: "邊防軍", anim: "chest", test: /邊防/ },
  { label: "學生", anim: "capsule", test: /學生|學院|術士/ },
  { label: "貴族", anim: "envelope", test: /貴族/ },
];
export function seriesGachaAnim(text?: string | null): { label: string; anim: GachaAnimId } | null {
  const hit = SERIES_GACHA_ANIMS.find((row) => row.test.test(text ?? ""));
  return hit ? { label: hit.label, anim: hit.anim } : null;
}
export function characterSeriesText(c?: { affiliation?: string | null; occupation?: string | null; origin?: string | null; tags?: readonly string[] | null } | null): string {
  if (!c) return "";
  return [c.affiliation ?? "", c.occupation ?? "", (c.tags ?? []).join(" "), c.origin ?? ""].join(" ");
}

/** 系列模式跟玩家系列；隨機避開上一次；指定款直接用。 */
export function pickGachaAnim(mode: GachaAnimMode, previous?: GachaAnimId, seriesText?: string | null): GachaAnimId {
  if (mode === "series") return seriesGachaAnim(seriesText)?.anim ?? "capsule";
  if (mode !== "random") return mode;
  const pool = GACHA_ANIMS.map((a) => a.id).filter((id) => id !== previous);
  return pool[Math.floor(Math.random() * pool.length)] ?? "capsule";
}

/** 稀有度越高，揭曉前等得越耐（結果返到之後計），SSR 最有儀式感。 */
export function gachaRevealDelay(rarity?: string | null): number {
  switch ((rarity ?? "N").toUpperCase()) {
    case "SSR": return 1700;
    case "SR": return 1200;
    case "R": return 800;
    default: return 500;
  }
}

export function GachaAnimationPicker({ mode, onChange, disabled, seriesText }: {
  mode: GachaAnimMode;
  onChange: (mode: GachaAnimMode) => void;
  disabled?: boolean;
  seriesText?: string | null;
}) {
  const series = seriesGachaAnim(seriesText);
  const seriesLabel = series ? `系列·${series.label}·${GACHA_ANIMS.find((a) => a.id === series.anim)?.label}` : "系列";
  const options: { id: GachaAnimMode; label: string }[] = [{ id: "series", label: seriesLabel }, { id: "random", label: "隨機" }, ...GACHA_ANIMS];
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="抽獎動畫">
      <span className="text-xs opacity-70">動畫</span>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={mode === option.id} disabled={disabled}
          className={`team-compact h-8 shrink-0 rounded-full px-2.5 text-[13px] disabled:opacity-40 ${mode === option.id ? "bg-fg text-bg" : "bg-elevated"}`}
          onClick={() => onChange(option.id)}>{option.label}</button>
      ))}
    </div>
  );
}

function Scene({ variant }: { variant: GachaAnimId }) {
  if (variant === "capsule") return (
    <div className="ga-scene ga-capsule" aria-hidden>
      <span className="ga-dome"><i /><i /><i /><i /><i /></span>
      <span className="ga-machine"><b className="ga-knob" /><b className="ga-slot" /></span>
      <span className="ga-ball"><b className="ga-ball-top" /><b className="ga-ball-bottom" /><b className="ga-ball-star">✦</b></span>
    </div>
  );
  if (variant === "envelope") return (
    <div className="ga-scene ga-envelope" aria-hidden>
      <span className="ga-letter"><b>瓦倫卡</b><i>✦</i></span>
      <span className="ga-env-body" /><span className="ga-env-flap" />
      <span className="ga-seal">封</span>
    </div>
  );
  if (variant === "portal") return (
    <div className="ga-scene ga-portal" aria-hidden>
      <span className="ga-ring ga-ring-outer" /><span className="ga-ring ga-ring-mid" /><span className="ga-ring ga-ring-inner" />
      <span className="ga-runes"><i>✦</i><i>☾</i><i>✧</i><i>♆</i><i>✦</i><i>☽</i></span>
      <span className="ga-portal-core" />
    </div>
  );
  if (variant === "slots") return (
    <div className="ga-scene ga-slots" aria-hidden>
      <span className="ga-reels">
        {[0, 1, 2].map((reel) => (
          <b key={reel} className={`ga-reel ga-reel-${reel}`}>
            <i>✦<br />☾<br />♆<br />✧<br />瓦<br />✦</i>
          </b>
        ))}
      </span>
      <span className="ga-lever"><b /></span>
      <span className="ga-slot-base" />
    </div>
  );
  return (
    <div className="ga-scene ga-chest" aria-hidden>
      <span className="ga-chest-light" />
      <span className="ga-chest-lid"><b /></span>
      <span className="ga-chest-body"><b className="ga-chest-band" /></span>
      <span className="ga-chest-lock">✦</span>
    </div>
  );
}

/**
 * 五款抽獎動畫共用舞台：idle 待機、shaking 演出、revealed 爆光翻卡。
 * 稀有度決定光色、粒子數量同爆發強度（N 藍灰／R 藍／SR 紫／SSR 金）。
 * children 係翻開之後卡面內容（稀有度、圖、名）。
 */
export function GachaStage({ variant, phase, rarity, children }: {
  variant: GachaAnimId;
  phase: GachaPhase;
  rarity?: string | null;
  children?: ReactNode;
}) {
  const tier = (rarity ?? "n").toLowerCase();
  return (
    <div className={`gacha-stage2 is-${variant} is-${phase} is-${tier}`} data-anim={variant}>
      <Scene variant={variant} />
      <span className="ga-burst" aria-hidden>
        {Array.from({ length: 20 }, (_, i) => (
          <i key={i} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </span>
      <div className={`gacha-card ga-card is-${tier} ${phase === "revealed" ? "is-revealed" : ""}`}>
        <div className="gacha-card-inner">
          <div className="gacha-card-back"><span>瓦倫卡</span><strong>?</strong></div>
          <div className="gacha-card-front">{phase === "revealed" ? children : null}</div>
        </div>
      </div>
    </div>
  );
}
