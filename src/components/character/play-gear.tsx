import { useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { ARMOR_TABLE, SHIELDS, WEAPONS, allocationOk, armorAttributeTemp, armorGroupCap, gearPenaltyLabel, handsUsed, qualityMaxDurability, weaponById, type ArmorGroups } from "@/lib/sheet/gear";
import { applySheetAction, packLine, shieldSizeLabel, type SheetAction } from "@/lib/sheet/sheet-play";
import type { Character } from "@/lib/sheet/types";
import { cn } from "@/lib/utils";
import { cashBalance } from "@/lib/sheet/cash";
import type { PackAddition } from "@/lib/sheet/pack-purchase";
import { PackPicker } from "./pack-picker";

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
  onPackAdd,
}: {
  character: Character;
  locked?: boolean;
  onPackAdd?: (request: PackAddition) => Promise<void>;
  onCommit: (action: SheetAction) => Promise<{ error?: string } | void> | { error?: string } | void;
}) {
  const gear = character.gear;
  const [groups, setGroups] = useState<ArmorGroups | null>(null);
  const [armorChoice, setArmorChoice] = useState<number | null>(null);
  if (!gear) return null;
  const shown = groups ?? gear.armor?.groups ?? { head: 0, torso: 0, hands: 0, feet: 0 };
  const slots = packLine(gear);
  const groupLabel = { head: "頭", torso: "軀幹", hands: "雙手", feet: "雙腳" } as const;
  const armor = gear.armor;
  const shield = gear.shield;
  const used = shown.head + shown.torso + shown.hands + shown.feet;
  const armorMax = armor ? qualityMaxDurability(armor.quality) : null;
  const left = (armor?.ap ?? 0) - used;

  const groupCap = armor ? armorGroupCap(armor.ap) : 0;
  const canAllocate = Boolean(armor && !armor.allocationConfirmed && !locked && !gear.inCombat);
  const occupiedHands = handsUsed(gear);
  const chosenArmor = ARMOR_TABLE.find((row) => row.ap === armorChoice);
  const armorName = (ap: number) => ARMOR_TIERS.find((row) => ap >= row.min && ap <= row.max)?.name ?? "護甲";

  async function run(action: SheetAction) {
    if (locked) {
      toast.error("只有這個角色的主人或 GM 能改");
      return;
    }
    const result = await onCommit(action);
    if (result && "error" in result && result.error) toast.error(result.error);
    else if (action.kind === "armor" || action.kind === "allocate") {
      setGroups(null);
      setArmorChoice(null);
    }
  }

  function step(key: keyof ArmorGroups, delta: number) {
    if (!armor || !canAllocate) return;
    setGroups((current) => {
      const base = current ?? armor.groups;
      const next = { ...base, [key]: base[key] + delta };
      return allocationOk(armor.ap, next).ok ? next : current;
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm tracking-wide text-subtle">武器</h2>
        <p className="text-xs text-muted">武器／盾牌佔用 {occupiedHands}／2 手</p>
      </div>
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
              傷害 {template?.damage ?? "—"} · 破甲 {template?.pierce ?? 0} · 距離 {template?.zone ?? "—"}{template && template.attacks > 1 ? ` · 攻擊 ${template.attacks}` : ""}
            </p>
            {template?.kind !== "unarmed" && !locked && (
              <button type="button" aria-label={`卸下${template?.name ?? "武器"}`} className="mt-1 flex size-11 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-elevated" onClick={() => void run({ kind: "unhold", id: newId("unhold"), handId: row.id })}><X className="size-4" /></button>
            )}
          </article>
        );
      })}
      <label className="block text-xs text-muted">選擇武器
        <select aria-label="加上武器" disabled={locked} className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" value="" onChange={(event) => { const templateId = event.target.value; if (templateId) void run({ kind: "hold", id: newId("hold"), templateId }); }}>
          <option value="">選擇</option>
          {WEAPONS.filter((row) => row.kind !== "unarmed").map((row) => <option key={row.id} value={row.id} disabled={occupiedHands + row.hands > 2 || gear.hands.some((item) => item.templateId === row.id)}>{row.name} · 傷害 {row.damage} · 破甲 {row.pierce} · {row.hands} 手</option>)}
        </select>
      </label>
      <h2 className="text-sm tracking-wide text-subtle">護甲</h2>
      <article className="slip space-y-3">
        <label className="block text-sm text-muted">
          選擇護甲
          <select aria-label="選擇護甲" disabled={locked} className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg" value={armorChoice ?? armor?.ap ?? ""} onChange={(event) => setArmorChoice(Number(event.target.value))}>
            <option value="" disabled>選擇級別及 AP</option>
            {ARMOR_TIERS.map(({ name, min, max }) => (
              <optgroup key={name} label={name}>
                {ARMOR_TABLE.filter(({ ap }) => ap >= min && ap <= max).map((row) => (
                  <option key={row.ap} value={row.ap}>{name} · AP {row.ap}</option>
                ))}
              </optgroup>
            ))}
            {armor && armor.ap > 9 && <option value={armor.ap} disabled>現有護甲 · AP {armor.ap}</option>}
          </select>
        </label>
        {!locked && chosenArmor && chosenArmor.ap !== armor?.ap && (
          <div className="rounded-[var(--radius-sm)] bg-elevated p-3">
            <p className="text-sm">{armorName(chosenArmor.ap)} · {gearPenaltyLabel(chosenArmor.temp)}</p>
            <p className="mt-1 text-xs text-muted">每組最多分配 {chosenArmor.cap} AP。{armor ? "更換會重設目前的 AP 分配。" : ""}</p>
            <button type="button" onClick={() => void run({ kind: "armor", id: newId("armor"), ap: chosenArmor.ap })} className="mt-2 h-11 w-full rounded-[var(--radius-sm)] bg-fg text-sm text-bg">{armor ? "確認更換護甲" : "確認穿上護甲"}</button>
          </div>
        )}
        {armor ? (
          <div className="space-y-3 border-t border-border pt-3">
            <div>
              <p className="font-serif text-base">{armorName(armor.ap)} · AP {armor.ap} · {armor.equipped ? "已穿上" : "已卸下"}</p>
              <p className="mt-1 text-sm text-muted">
                <span className={durabilityTone(armor.durability, armorMax)}>耐久 {armor.durability}{armorMax != null ? `/${armorMax}` : ""}{armor.durability <= 0 ? " · 失效" : ""}</span>
                {" · "}{armor.equipped ? gearPenaltyLabel(armorAttributeTemp(armor.ap) ?? 0) : "無能力扣值"}
              </p>
            </div>
            <div>
              <h3 className="text-sm font-medium">部位護甲分配</h3>
              {armor.allocationConfirmed && <p className="mt-1 text-xs text-muted">分配已確認</p>}
              <p className="mt-1 text-xs text-muted">已分配 {used}／{armor.ap} AP · 剩餘 {left} · 每組上限 {groupCap} AP</p>
              <ul className="mt-2 grid grid-cols-2 gap-2">
                {(["head", "torso", "hands", "feet"] as const).map((key) => (
                  <li key={key} className="rounded-[var(--radius-sm)] border border-border p-2">
                    <p className="text-center text-sm">{groupLabel[key]}</p>
                    <div className={cn("mt-1 flex items-center gap-1", armor.allocationConfirmed ? "justify-center" : "justify-between")}>
                      {!armor.allocationConfirmed && <button type="button" aria-label={`減少${groupLabel[key]}護甲`} disabled={!canAllocate || shown[key] <= 0} onClick={() => step(key, -1)} className="size-11 shrink-0 rounded-[var(--radius-sm)] bg-elevated disabled:opacity-40">−</button>}
                      <span className="text-center text-sm tabular-nums">{shown[key]}</span>
                      {!armor.allocationConfirmed && <button type="button" aria-label={`增加${groupLabel[key]}護甲`} disabled={!canAllocate || left <= 0 || shown[key] >= groupCap} onClick={() => step(key, 1)} className="size-11 shrink-0 rounded-[var(--radius-sm)] bg-elevated disabled:opacity-40">+</button>}
                    </div>
                  </li>
                ))}
              </ul>
              {gear.inCombat && <p className="mt-2 text-sm text-muted">戰鬥中不能重配 AP。</p>}
            </div>
            {!locked && (
              <div className="flex flex-wrap gap-2">
                {!armor.allocationConfirmed && (
                  <button type="button" disabled={!canAllocate || !allocationOk(armor.ap, shown).ok} onClick={() => {
                    if (window.confirm("確認這套護甲的 AP 分配？確認後會鎖定。")) void run({ kind: "allocate", id: newId("alloc"), groups: shown });
                  }} className="h-11 flex-1 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-40">確認護甲分配</button>
                )}
                <button type="button" onClick={() => void run({ kind: "equip", id: newId("arm"), piece: "armor", equipped: !armor.equipped })} aria-label={armor.equipped ? "卸下護甲" : "穿上護甲"} className="flex h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">{armor.equipped ? <X className="size-4" /> : "穿上護甲"}</button>
              </div>
            )}
          </div>
        ) : <p className="text-sm text-muted">尚無護甲。</p>}
      </article>
      <h2 className="text-sm tracking-wide text-subtle">盾牌</h2>
      {shield ? (
        <article className="slip">
          <div className="flex items-center justify-between gap-2">
            <p className={cn("font-serif text-base", durabilityTone(shield.durability, SHIELDS[shield.size].durability))}>{shieldSizeLabel(shield.size)} · 耐久 {shield.durability}/{SHIELDS[shield.size].durability}{shield.durability <= 0 ? " · 失效" : ""}</p>
          </div>
          <p className="mt-1 text-sm text-muted">{shield.equipped ? gearPenaltyLabel(SHIELDS[shield.size].temp) : "未持盾 · 無能力扣值"}</p>
          {!locked && (
            <div className="mt-2 flex gap-2">
              <button type="button" aria-label={shield.equipped ? "卸下盾牌" : "持盾"} disabled={!shield.equipped && occupiedHands + SHIELDS[shield.size].hands > 2} onClick={() => void run({ kind: "equip", id: newId("sh"), piece: "shield", equipped: !shield.equipped })} className="flex h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] bg-elevated px-3 text-sm disabled:opacity-40">{shield.equipped ? <X className="size-4" /> : "持盾"}</button>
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
              <option key={size} value={size} disabled={occupiedHands + SHIELDS[size].hands > 2}>{shieldSizeLabel(size)} · {gearPenaltyLabel(SHIELDS[size].temp)}</option>
            ))}
          </select>
        </label>
      )}
      <h2 className="text-sm tracking-wide text-subtle">背包</h2>
      <article className="slip">
        <div className="flex items-center justify-between gap-2">
          <p className="font-serif text-base tabular-nums">{slots.used}/{slots.max}</p>
          <p className="text-sm tabular-nums">現金 {cashBalance(character)}</p>
        </div>
        <ul className="mt-1 space-y-1 text-sm">
          {gear.pack.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2">
              <span>{item.name} · {item.slots == null ? "待確認" : `${item.slots} 格`} · {item.ownership === "issued" ? "組織配發" : "私人"}</span>
              {!locked && <button type="button" aria-label={`移除 ${item.name}`} className="h-8 shrink-0 text-muted" onClick={() => void run({ kind: "pack-remove", id: newId("remove"), itemId: item.id })}>移除</button>}
            </li>
          ))}
        </ul>
        {!locked && onPackAdd && (
          <PackPicker remaining={slots.max - slots.used} cash={cashBalance(character)} onAdd={onPackAdd} />
        )}
      </article>
    </div>
  );
}

export function commitLocalGear(character: Character, action: SheetAction) {
  return applySheetAction(character, action, {});
}
