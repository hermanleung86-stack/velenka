import { useEffect, useRef, useState } from "react";
import { recordedHarm } from "@/lib/sheet/combat";
import { applyHpDamage, type PartKey } from "@/lib/sheet/hp-rules";
import { shieldReady, type SheetAction } from "@/lib/sheet/sheet-play";
import type { Character } from "@/lib/sheet/types";

const PART_LABEL: Record<PartKey, string> = {
  head: "頭",
  torso: "軀幹",
  lhand: "左手",
  rhand: "右手",
  lfoot: "左腳",
  rfoot: "右腳",
};

function ticket(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function HarmDialog({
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
  const [mode, setMode] = useState<"normal" | "direct">("normal");
  const [damage, setDamage] = useState(1);
  const [pierce, setPierce] = useState(0);
  const [block, setBlock] = useState(false);
  const [direct, setDirect] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useRef(ticket(mode === "normal" ? "harm" : "direct"));
  const openedRev = useRef(Number((character as { sheetLabRev?: number }).sheetLabRev) || 0);
  useEffect(() => {
    const rev = Number((character as { sheetLabRev?: number }).sheetLabRev) || 0;
    if (busy && rev > openedRev.current) onClose();
  }, [busy, character, onClose]);
  const blockNote = shieldReady(character.gear);
  const parts = character.parts ?? { head: 0, torso: 0, lhand: 0, rhand: 0, lfoot: 0, rfoot: 0 };
  const preview = mode === "normal"
    ? recordedHarm({
      damage,
      pierce,
      part,
      block: block && !blockNote,
      hp: { current: character.hp.current, max: character.hp.max },
      parts,
      gear: character.gear ?? null,
    })
    : null;
  const directDealt = mode === "direct"
    ? applyHpDamage({ current: character.hp.current, max: character.hp.max }, parts, part, direct)
    : null;

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError("");
    const action: SheetAction = mode === "normal"
      ? { kind: "harm", id: id.current, part, damage, pierce, block: block && !blockNote }
      : { kind: "direct", id: id.current, part, amount: direct };
    try {
      const result = await onCommit(action);
      if (result && result.error) {
        setError(result.error);
        setBusy(false);
        return;
      }
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "沒有寫入");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 sm:items-center" role="presentation" onClick={onClose}>
      <article
        role="dialog"
        aria-label="傷害"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-[var(--radius-sm)] bg-bg px-4 py-4 shadow-lg"
      >
        <p className="font-serif text-lg">{PART_LABEL[part]}傷害</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">預覽不寫入。確認只扣一次。不用輸入骰值，也不選敵人。</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={mode === "normal"} onClick={() => { setMode("normal"); id.current = ticket("harm"); }} className={mode === "normal" ? "h-11 rounded-[var(--radius-sm)] bg-elevated text-sm" : "h-11 rounded-[var(--radius-sm)] text-sm text-muted"}>普通傷害</button>
          <button type="button" aria-pressed={mode === "direct"} onClick={() => { setMode("direct"); id.current = ticket("direct"); }} className={mode === "direct" ? "h-11 rounded-[var(--radius-sm)] bg-elevated text-sm" : "h-11 rounded-[var(--radius-sm)] text-sm text-muted"}>直接傷害</button>
        </div>
        {mode === "normal" ? (
          <div className="mt-3 space-y-3">
            <div>
              <p className="text-xs text-muted">傷害</p>
              <div className="mt-1 grid grid-cols-5 gap-1">
                {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                  <button key={value} type="button" aria-label={`傷害 ${value}`} onClick={() => setDamage(value)} className={damage === value ? "h-11 rounded-[var(--radius-xs)] bg-fg text-sm text-bg" : "h-11 rounded-[var(--radius-xs)] bg-elevated text-sm"}>{value}</button>
                ))}
              </div>
              <label className="mt-2 flex items-center justify-between text-xs text-muted">其他數值
                <input aria-label="其他傷害" type="number" min={1} max={99} value={damage} onChange={(event) => setDamage(Math.max(1, Math.min(99, Number(event.target.value) || 1)))} className="h-11 w-20 rounded-[var(--radius-sm)] border border-border bg-bg text-center text-base" />
              </label>
            </div>
            <div>
              <p className="text-xs text-muted">破甲，預設 0</p>
              <div className="mt-1 grid grid-cols-5 gap-1">
                {[0, 1, 2, 3, 4].map((value) => (
                  <button key={value} type="button" aria-label={`破甲 ${value}`} onClick={() => setPierce(value)} className={pierce === value ? "h-11 rounded-[var(--radius-xs)] bg-fg text-sm text-bg" : "h-11 rounded-[var(--radius-xs)] bg-elevated text-sm"}>{value}</button>
                ))}
              </div>
              <label className="mt-2 flex items-center justify-between text-xs text-muted">GM 指定破甲
                <input aria-label="其他破甲" type="number" min={0} max={12} value={pierce} onChange={(event) => setPierce(Math.max(0, Math.min(12, Number(event.target.value) || 0)))} className="h-11 w-20 rounded-[var(--radius-sm)] border border-border bg-bg text-center text-base" />
              </label>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input aria-label="盾牌格擋" type="checkbox" className="mt-1" checked={block && !blockNote} disabled={Boolean(blockNote)} onChange={(event) => setBlock(event.target.checked)} />
              <span>桌上已宣告格擋{blockNote ? <span className="mt-0.5 block text-xs text-muted">{blockNote}</span> : <span className="mt-0.5 block text-xs text-muted">不檢查回合或 Reaction。</span>}</span>
            </label>
            {preview?.ok ? (
              <p className="rounded-[var(--radius-sm)] bg-elevated px-3 py-2 text-sm leading-relaxed">
                傷害 {preview.raw}，破甲 {preview.pierce}，部位 AP {preview.ap}，有效 AP {preview.effectiveAp}，盾吸收 {preview.shield}，實際 {preview.actual}。
                總生命 {character.hp.current}→{preview.hp.current}。{PART_LABEL[part]} {parts[part]}→{preview.parts[part]}。
                護甲耐久 {character.gear?.armor?.durability ?? "—"}→{preview.gear?.armor?.durability ?? "—"}。
                {preview.effectiveAp > 0 && (preview.raw - preview.shield) > 0 ? "有減傷，扣護甲耐久。" : "沒有減傷，不扣護甲耐久。"}
              </p>
            ) : <p className="text-sm text-weak-fg">{preview?.note}</p>}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-xs leading-relaxed text-muted">填 GM 已在桌上確認的最終傷害。不再計算破甲、護甲或盾，也不扣耐久。</p>
            <label className="flex items-center justify-between text-sm">最終傷害
              <input aria-label="直接傷害" type="number" min={1} max={99} value={direct} onChange={(event) => setDirect(Math.max(1, Math.min(99, Number(event.target.value) || 1)))} className="h-11 w-20 rounded-[var(--radius-sm)] border border-border bg-bg text-center text-base" />
            </label>
            {directDealt ? (
              <p className="rounded-[var(--radius-sm)] bg-elevated px-3 py-2 text-sm leading-relaxed">
                總生命 {character.hp.current}→{directDealt.hp.current}。{PART_LABEL[part]} {parts[part]}→{directDealt.parts[part]}。裝備耐久不變。
              </p>
            ) : null}
          </div>
        )}
        {error ? <p className="mt-2 text-sm text-weak-fg">{error}</p> : null}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className="h-11 rounded-[var(--radius-sm)] border border-border text-sm">取消</button>
          <button type="button" aria-label="確認傷害" disabled={busy || (mode === "normal" && preview != null && !preview.ok)} onClick={() => void confirm()} className="h-11 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg disabled:opacity-50">{busy ? "寫入中" : "確認"}</button>
        </div>
      </article>
    </div>
  );
}
