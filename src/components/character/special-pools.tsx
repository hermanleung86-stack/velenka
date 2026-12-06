import { useEffect, useRef, useState } from "react";
import type { Character, Resource } from "@/lib/sheet/types";
import { characterPools, hasSpecialEnergy, poolLabels, stressUntilCollapse } from "@/lib/sheet/parse";
import { ResourceMeter } from "./resource-meter";
import { RotateCcw } from "lucide-react";

export function SpecialPools({
  character,
  locked,
  onPlayPatch,
}: {
  character: Character;
  locked: boolean;
  onPlayPatch: (fn: (current: Character) => Character) => void;
}) {
  const labels = poolLabels(character.elementName);
  const pools = characterPools(character);
  const open = hasSpecialEnergy(character);
  const [shown, setShown] = useState(open);
  const had = useRef(open);
  useEffect(() => {
    if (open && !had.current) setShown(true);
    had.current = open;
  }, [open]);

  function setPool(index: 0 | 1, patch: Partial<Resource>) {
    onPlayPatch((current) => {
      const next = characterPools(current);
      next[index] = {
        ...next[index],
        ...patch,
        label: poolLabels(current.elementName)[index],
      };
      const max = Math.max(0, Math.min(99, Math.round(next[index].max)));
      const currentValue = Math.max(0, Math.min(max, Math.round(next[index].current)));
      next[index] = { ...next[index], max, current: currentValue };
      return { ...current, pools: next };
    });
  }

  return (
    <details
      open={shown}
      onToggle={(event) => setShown(event.currentTarget.open)}
      className="mt-3 rounded-[var(--radius-sm)] border border-border px-3 py-2"
    >
      <summary data-gm-skip="" className="cursor-pointer font-serif text-base">
        {open ? labels.join(" · ") : "沒有特殊能量"}
      </summary>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {pools.map((pool, index) => (
          <ResourceMeter
            key={labels[index]}
            resource={{ ...pool, label: labels[index] }}
            tone="energy"
            dense
            locked={locked}
            editing={!locked}
            onChange={(current) => setPool(index as 0 | 1, { current })}
            onMaxChange={(max) => setPool(index as 0 | 1, { max })}
          />
        ))}
      </div>
    </details>
  );
}

export function RestFold({
  character,
  locked,
  rested,
  onRest,
}: {
  character: Character;
  locked: boolean;
  rested: boolean;
  onRest: () => void;
}) {
  const left = stressUntilCollapse(character.stress.current, character.stress.max, character.stressTemp ?? 0);
  return (
    <details className="mt-5 rounded-[var(--radius-sm)] border border-border px-3 py-2">
      <summary data-gm-skip="" className="cursor-pointer font-serif text-base">
        休息 · 距離崩潰
      </summary>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRest}
          disabled={locked || rested}
          className="slip flex items-center gap-3 px-3 py-3 text-left transition-transform duration-150 active:not-disabled:scale-[0.98] disabled:opacity-50"
        >
          <RotateCcw className="size-4 shrink-0 text-accent" />
          <span className="font-serif text-base text-fg">休息</span>
        </button>
        <div className="slip px-3 py-3">
          <p className="kicker">距離崩潰</p>
          <p className="mt-1 font-serif text-2xl tabular-nums leading-none">
            {left}
            <span className="ml-1 text-sm text-muted">點</span>
          </p>
        </div>
      </div>
    </details>
  );
}
