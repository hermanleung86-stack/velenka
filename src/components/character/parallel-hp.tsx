import { useState } from "react";
import type { Character } from "@/lib/sheet/types";
import { applyHpDamage, baseBodyValue, partMaxFromBody, PART_KEYS, type PartKey } from "@/lib/sheet/hp-rules";
import { PART_LABEL } from "@/lib/sheet/vitals";

const PART_NAME: Record<PartKey, string> = {
  head: PART_LABEL.head,
  torso: PART_LABEL.torso,
  lhand: PART_LABEL.lhand,
  rhand: PART_LABEL.rhand,
  lfoot: PART_LABEL.lfoot,
  rfoot: PART_LABEL.rfoot,
};

export function ParallelHp({
  character,
  locked,
  onPlayPatch,
}: {
  character: Character;
  locked?: boolean;
  onPlayPatch: (patch: (current: Character) => Character) => void;
}) {
  const caps = partMaxFromBody(baseBodyValue(character));
  const parts = character.parts ?? caps;
  const [part, setPart] = useState<PartKey>("torso");
  const [amount, setAmount] = useState(1);
  const dying = Boolean(character.downed) || character.hp.current <= 0;
  return (
    <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-serif text-lg leading-none">
          生命 {character.hp.current}
          <span className="text-sm text-subtle">/{character.hp.max}</span>
        </p>
        {dying ? <p className="text-sm text-hp">瀕死</p> : <p className="text-xs text-muted">總生命與部位分開</p>}
      </div>
      <ul className="mt-3 grid grid-cols-3 gap-1.5 text-sm">
        {PART_KEYS.map((id) => (
          <li key={id} className="rounded-[var(--radius-sm)] bg-elevated px-2 py-1.5">
            <span className="block text-[11px] text-muted">{PART_NAME[id]}</span>
            <span className="tabular-nums">
              {Math.max(0, Math.round(parts[id] || 0))}
              <span className="text-subtle">/{caps[id]}</span>
            </span>
          </li>
        ))}
      </ul>
      {locked ? null : (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const hit = part;
            const dmg = amount;
            onPlayPatch((current) => {
              const liveCaps = partMaxFromBody(baseBodyValue(current));
              const liveParts = current.parts ?? liveCaps;
              const next = applyHpDamage(current.hp, liveParts, hit, dmg);
              return {
                ...current,
                hp: { ...current.hp, current: next.hp.current },
                parts: next.parts,
                downed: next.dying,
              };
            });
          }}
        >
          <label className="text-xs text-muted">
            部位
            <select
              value={part}
              onChange={(event) => setPart(event.target.value as PartKey)}
              className="ml-1 h-9 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg"
            >
              {PART_KEYS.map((id) => (
                <option key={id} value={id}>
                  {PART_NAME[id]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted">
            傷害
            <input
              type="number"
              min={0}
              max={99}
              value={amount}
              onChange={(event) => setAmount(Math.max(0, Math.round(Number(event.target.value) || 0)))}
              className="ml-1 h-9 w-16 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg"
            />
          </label>
          <button type="submit" className="h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
            扣血
          </button>
        </form>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-muted">超出部位的傷害不轉移，也不會再扣一次總生命。打在已經是 0 的部位，總生命仍會減少。</p>
    </div>
  );
}
