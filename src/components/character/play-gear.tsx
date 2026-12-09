import { useState } from "react";
import { toast } from "sonner";
import { ARMOR_TABLE, KNOWN_SLOTS, SHIELDS, WEAPONS, gearPenaltyLabel, qualityMaxDurability, weaponById, type ArmorGroups } from "@/lib/sheet/gear";
import { applySheetAction, packLine, shieldSizeLabel, type SheetAction } from "@/lib/sheet/sheet-play";
import type { Character } from "@/lib/sheet/types";
import { cn } from "@/lib/utils";

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const ARMOR_TIERS = [
  { name: "簡單護甲", min: 1, max: 3 },
  { name: "輕護甲", min: 4, max: 5 },
  { name: "中護甲", min: 6, max: 7 },
  { name: "重護甲", min: 8, max: 9 },
] as const;

function durabilityTone(current: number, max: number | null) {
  if (max == null || max <= 0) return "";
  if (current <= 0) return "text-weak-fg";
  const ratio = current / max;
  if (ratio > 0.5) return "";
  if (ratio > 0.25) return "text-[#a88420]";
  return "text-weak-fg";
}

export function PlayGear({
  character,
  locked,
  onCommit,
}: {
  character: Character;
  locked?: boolean;
  onCommit: (action: SheetAction) => Promise<{ error?: string } | void> | { error?: string } | void;
}) {
  const gear = character.gear;
  const [groups, setGroups] = useState<ArmorGroups | null>(null);
  if (!gear) return null;
  const shown = groups ?? gear.armor?.groups ?? { head: 0, torso: 0, hands: 0, feet: 0 };
  const slots = packLine(gear);
  const groupLabel = { head: "頭", torso: "軀幹", hands: "雙手", feet: "雙腳" } as const;
  const armor = gear.armor;
  const shield = gear.shield;
  const used = shown.head + shown.torso + shown.hands + shown.feet;
  const armorMax = armor ? qualityMaxDurability(armor.quality) : null;
  const left = (armor?.ap ?? 0) - used;

  async function run(action: SheetAction) {
    if (locked) {
      toast.error("只有這個角色的主人或 GM 能改");
      return;
    }
    const result = await onCommit(action);
    if (result && "error" in result && result.error) toast.error(result.error);
    else setGroups(null);
  }

  function step(key: keyof ArmorGroups, delta: number) {
    setGroups((current) => {
      const base = current ?? gear?.armor?.groups ?? { head: 0, torso: 0, hands: 0, feet: 0 };
      return { ...base, [key]: Math.max(0, base[key] + delta) };
    });
  }

  return (
    <div className="space-y-3">
      <h2 className="text-sm tracking-wide text-subtle">武器</h2>
      {gear.hands.map((row) => {
        const template = weaponById(row.templateId);
        const dead = template?.kind !== "unarmed" && row.durability <= 0;
        const max = template?.kind === "unarmed" ? null : qualityMaxDurability(row.quality);
        const tone = durabilityTone(row.durability, max);
        return (
          <article key={row.id} className="slip">
            <div className="flex items-center justify-between gap-2">
              <h3 className={cn("font-serif text-base", dead && "text-weak-fg")}>{template?.name ?? row.templateId}{dead ? " · 失效" : ""}</h3>
              {template?.kind === "unarmed" ? <p className="text-sm tabular-nums text-muted">耐久 —</p> : (
                <p className={cn("flex items-center gap-1 text-sm tabular-nums", tone)}>
                  <span>耐久 {row.durability}{max != null ? `/${max}` : ""}</span>
                  <button type="button" aria-label={`扣${template?.name ?? "武器"}耐久`} disabled={locked || dead} onClick={() => void run({ kind: "wear", id: newId("wear"), handId: row.id })} className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] bg-elevated text-fg disabled:text-subtle">−</button>
                </p>
              )}
            </div>
            <p className="mt-1 text-sm text-muted">
              傷害 {template?.damage ?? "—"} · 破甲 {template?.pierce ?? 0} · 距離 {template?.zone ?? "—"} · 攻擊 {template?.attacks ?? 1}
            </p>
            {template?.kind !== "unarmed" && !locked && (
              <button type="button" className="mt-2 h-8 text-sm text-muted" onClick={() => void run({ kind: "unhold", id: newId("unhold"), handId: row.id })}>卸下{template?.name ?? "武器"}</button>
            )}
          </article>
        );
      })}
      <label className="block text-xs text-muted">選擇武器
        <select aria-label="加上武器" disabled={locked} className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" value="" onChange={(event) => { const templateId = event.target.value; if (templateId) void run({ kind: "hold", id: newId("hold"), templateId }); }}>
          <option value="">選擇</option>
          {WEAPONS.filter((row) => row.kind !== "unarmed").map((row) => <option key={row.id} value={row.id}>{row.name} · 傷害 {row.damage} · 破甲 {row.pierce} · {row.hands} 手</option>)}
        </select>
      </label>
      <h2 className="text-sm tracking-wide text-subtle">護甲</h2>
      {armor ? (
        <article className="slip">
          <p className="font-serif text-base">AP {armor.ap} · {armor.equipped ? "穿上" : "卸下"} · <span className={durabilityTone(armor.durability, armorMax)}>耐久 {armor.durability}{armorMax != null ? `/${armorMax}` : ""}{armor.durability <= 0 ? " · 失效" : ""}</span></p>
          <div className="mt-2 grid grid-cols-4 gap-1 text-center text-xs">
            {(["head", "torso", "hands", "feet"] as const).map((key) => (
              <div key={key}>
                <p>{groupLabel[key]}</p>
                <div className="mt-1 flex items-center justify-center gap-1">
                  <button type="button" aria-label={`減少${groupLabel[key]}護甲`} onClick={() => step(key, -1)} className="flex size-8 items-center justify-center bg-elevated">−</button>
                  <p className="w-4 font-serif text-base tabular-nums">{shown[key]}</p>
                  <button type="button" aria-label={`增加${groupLabel[key]}護甲`} onClick={() => step(key, 1)} className="flex size-8 items-center justify-center bg-elevated">+</button>
                </div>
              </div>
            ))}
          </div>
          <p className={cn("mt-2 text-sm tabular-nums", left < 0 && "text-weak-fg")}>已分配 {used} · 剩餘 {left}</p>
          <button type="button" aria-label="確認護甲分配" disabled={locked} onClick={() => void run({ kind: "allocate", id: newId("alloc"), groups: shown })} className="mt-2 h-8 w-full rounded-[var(--radius-sm)] bg-elevated text-sm">確認分配</button>
          <button type="button" onClick={() => void run({ kind: "equip", id: newId("arm"), piece: "armor", equipped: !armor.equipped })} className="mt-2 h-8 w-full text-sm text-muted">{armor.equipped ? "卸下護甲" : "穿上護甲"}</button>
        </article>
      ) : <p className="text-sm text-muted">沒有護甲。</p>}
      <label className="block text-xs text-muted">選擇護甲
        <select aria-label="選擇護甲" disabled={locked} className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" value={armor?.ap ?? ""} onChange={(event) => { if (event.target.value) void run({ kind: "armor", id: newId("armor"), ap: Number(event.target.value) }); }}>
          <option value="" disabled>未裝備</option>
          {ARMOR_TIERS.map(({ name, min, max }) => (
            <optgroup key={name} label={name}>
              {ARMOR_TABLE.filter(({ ap }) => ap >= min && ap <= max).map((row) => (
                <option key={row.ap} value={row.ap}>{name} AP {row.ap} · {gearPenaltyLabel(row.temp)}</option>
              ))}
            </optgroup>
          ))}
          {armor && armor.ap > 9 && (
            <option value={armor.ap} disabled>現有護甲 AP {armor.ap} · {gearPenaltyLabel(ARMOR_TABLE.find((row) => row.ap === armor.ap)?.temp ?? 0)}</option>
          )}
        </select>
      </label>
      <h2 className="text-sm tracking-wide text-subtle">盾牌</h2>
      {shield ? (
        <article className="slip">
          <div className="flex items-center justify-between gap-2">
            <p className={cn("font-serif text-base", durabilityTone(shield.durability, SHIELDS[shield.size].durability))}>{shieldSizeLabel(shield.size)} · 耐久 {shield.durability}/{SHIELDS[shield.size].durability}{shield.durability <= 0 ? " · 失效" : ""}</p>
          </div>
          <p className="mt-1 text-sm text-muted">{shield.equipped ? gearPenaltyLabel(SHIELDS[shield.size].temp) : "未持盾 · 無能力扣值"}</p>
          {!locked && (
            <div className="mt-2 flex gap-2">
              <button type="button" aria-label="切換持盾" onClick={() => void run({ kind: "equip", id: newId("sh"), piece: "shield", equipped: !shield.equipped })} className="h-8 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">{shield.equipped ? "卸下" : "持盾"}</button>
              <button type="button" className="h-8 px-3 text-sm text-muted" onClick={() => {
                if (window.confirm(`丟棄${shieldSizeLabel(shield.size)}？`)) void run({ kind: "shield-discard", id: newId("shield-discard") });
              }}>丟棄盾牌</button>
            </div>
          )}
        </article>
      ) : (
        <label className="block text-xs text-muted">盾牌
          <select aria-label="選擇盾牌" disabled={locked} className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" value="" onChange={(event) => { const size = event.target.value; if (size === "small" || size === "medium" || size === "large") void run({ kind: "shield", id: newId("shield"), size }); }}>
            <option value="">未持盾</option>
            {(["small", "medium", "large"] as const).map((size) => (
              <option key={size} value={size}>{shieldSizeLabel(size)} · {gearPenaltyLabel(SHIELDS[size].temp)}</option>
            ))}
          </select>
        </label>
      )}
      <h2 className="text-sm tracking-wide text-subtle">背包</h2>
      <article className="slip">
        <p className="font-serif text-base tabular-nums">{slots.used}/{slots.max}</p>
        <ul className="mt-1 space-y-1 text-sm">
          {gear.pack.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2">
              <span>{item.name} · {item.slots == null ? "待確認" : `${item.slots} 格`} · {item.ownership === "issued" ? "組織配發" : "私人"}</span>
              {!locked && <button type="button" aria-label={`移除 ${item.name}`} className="h-8 shrink-0 text-muted" onClick={() => void run({ kind: "pack-remove", id: newId("remove"), itemId: item.id })}>移除</button>}
            </li>
          ))}
        </ul>
        {!locked && (
          <label className="mt-2 block text-xs text-muted">加入背包道具
            <select aria-label="加入背包道具" className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" value="" onChange={(event) => {
              const name = event.target.value;
              if (!name) return;
              const id = newId("pack");
              void run({ kind: "pack-add", id, item: { id, name, slots: KNOWN_SLOTS[name] ?? null, ownership: "personal" } });
            }}>
              <option value="">選擇</option>
              {Object.entries(KNOWN_SLOTS).map(([name, count]) => <option key={name} value={name}>{name} · {count} 格</option>)}
            </select>
          </label>
        )}
      </article>
    </div>
  );
}

export function commitLocalGear(character: Character, action: SheetAction) {
  return applySheetAction(character, action, {});
}
