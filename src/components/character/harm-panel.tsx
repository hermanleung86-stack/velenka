import { useId, useRef, useState } from "react";
import { recordedHarm } from "@/lib/sheet/combat";
import { applyHpDamage, baseBodyValue, partMaxFromBody, type PartKey } from "@/lib/sheet/hp-rules";
import { partApOf, shieldReady, type SheetAction } from "@/lib/sheet/sheet-play";
import type { Character } from "@/lib/sheet/types";
import { PART_LABEL } from "@/lib/sheet/vitals";
import { cn } from "@/lib/utils";

function ValueStepper({ label, value, min, max, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const inputId = useId();
  function set(raw: number) {
    onChange(Math.max(min, Math.min(max, Math.round(raw) || min)));
  }
  const buttonClass = "h-10 w-8 shrink-0 rounded-[var(--radius-sm)] bg-elevated text-sm disabled:opacity-40";
  return (
    <div className="min-w-0">
      <label htmlFor={inputId} className="block text-xs text-muted">{label}</label>
      <div className="mt-1 flex items-center gap-1">
          <button type="button" aria-label={`減少${label}`} disabled={value <= min} onClick={() => set(value - 1)} className={buttonClass}>−</button>
          <input id={inputId} type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(event) => set(Number(event.target.value))} className="h-10 w-full min-w-0 rounded-[var(--radius-sm)] border border-border bg-bg text-center text-base tabular-nums" />
          <button type="button" aria-label={`增加${label}`} disabled={value >= max} onClick={() => set(value + 1)} className={buttonClass}>＋</button>
      </div>
    </div>
  );
}

export function HarmPanel({
  character,
  part,
  onClose,
  onCommit,
}: {
  character: Character;
  part: PartKey;
  onClose: () => void;
  onCommit: (action: SheetAction) => Promise<{ error?: string } | void> | { error?: string } | void;
}) {
  const titleId = useId();
  const [mode, setMode] = useState<"normal" | "direct">("normal");
  const [damage, setDamage] = useState(1);
  const [pierce, setPierce] = useState(0);
  const [block, setBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const committing = useRef(false);
  const normal = mode === "normal";
  const canBlock = !shieldReady(character.gear);
  const hp = character.hp;
  const caps = partMaxFromBody(baseBodyValue(character));
  const parts = character.parts ?? caps;
  const preview = normal ? recordedHarm({
    damage, pierce, part, block: block && canBlock, hp, parts, gear: character.gear ?? null,
  }) : null;
  const result = preview ?? applyHpDamage(hp, parts, part, damage);
  const ap = partApOf(character)[part];
  const armorBefore = character.gear?.armor?.durability;
  const armorAfter = preview?.gear?.armor?.durability;
  const shieldBefore = character.gear?.shield?.durability;
  const shieldAfter = preview?.gear?.shield?.durability;

  async function confirm() {
    if (committing.current || preview?.ok === false) return;
    committing.current = true;
    setBusy(true);
    setError("");
    const id = crypto.randomUUID();
    try {
      const saved = await onCommit(normal
        ? { kind: "harm", id, part, damage, pierce, block: block && canBlock }
        : { kind: "direct", id, part, amount: damage });
      if (saved?.error) {
        setError(saved.error);
        return;
      }
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "沒有寫入");
    } finally {
      committing.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={titleId} className="mt-3 space-y-2 rounded-[var(--radius-sm)] border border-border bg-surface p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={titleId} className="font-serif text-base">{PART_LABEL[part]}受傷</h3>
        <p className="text-xs text-muted">{parts[part]}/{caps[part]} · 護甲 AP {ap}</p>
      </div>
      <fieldset disabled={busy} className="min-w-0 space-y-2">
        <div className="grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] bg-bg p-1">
          {([["normal", "普通傷害"], ["direct", "直接傷害"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)} className={cn("h-10 rounded-[var(--radius-sm)] text-sm", mode === value ? "bg-fg text-bg" : "text-muted")}>{label}</button>
          ))}
        </div>
        <div className={cn("grid gap-2", normal && "grid-cols-2")}>
          <ValueStepper label="傷害" value={damage} min={1} max={99} onChange={setDamage} />
          {normal && <ValueStepper label="破甲" value={pierce} min={0} max={12} onChange={setPierce} />}
        </div>
        {normal && canBlock && (
          <label className="flex min-h-8 items-center gap-2 text-sm">
            <input type="checkbox" checked={block} onChange={(event) => setBlock(event.target.checked)} />
            桌上已宣告盾牌格擋
          </label>
        )}
      </fieldset>
      {preview?.ok === false ? <p role="alert" className="text-sm text-weak-fg">{preview.note}</p> : (
        <div aria-live="polite" className="space-y-1 rounded-[var(--radius-sm)] bg-elevated px-3 py-2 text-sm tabular-nums">
          <p className="text-xs text-muted">{preview ? `護甲 AP ${preview.ap} → 有效 AP ${preview.effectiveAp}` : "略過護甲及盾牌"}</p>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <p className="font-medium">實扣 {Math.max(0, hp.current - result.hp.current)}</p>
            <p>{PART_LABEL[part]} {parts[part]} → {result.parts[part]} · 總生命 {hp.current} → {result.hp.current}</p>
          </div>
          {Boolean(preview?.shield) && <p className="text-xs text-muted">盾牌吸收 {preview?.shield} · 耐久 {shieldBefore} → {shieldAfter}</p>}
          {preview && armorBefore !== armorAfter && <p className="text-xs text-muted">護甲耐久 {armorBefore} → {armorAfter}</p>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-weak-fg">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={onClose} className="h-11 rounded-[var(--radius-sm)] border border-border text-sm">取消</button>
        <button type="button" disabled={busy || preview?.ok === false} onClick={() => void confirm()} className="h-11 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg disabled:opacity-50">{busy ? "寫入中" : "確認扣血"}</button>
      </div>
    </section>
  );
}
