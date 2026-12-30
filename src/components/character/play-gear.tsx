import { useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { ARMOR_TABLE, LEGALITIES, SHIELDS, WEAPONS, WEAPON_CATEGORIES, allocationOk, armorAttributeTemp, armorGroupCap, gearPenaltyLabel, handsUsed, qualityMaxDurability, weaponById, weaponCategory, weaponMatchesLegality, type ArmorGroups } from "@/lib/sheet/gear";
import { applySheetAction, packLine, shieldSizeLabel, isGearUnlocked, type GearPayment, type SheetAction } from "@/lib/sheet/sheet-play";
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
  const [weaponCategoryFilter, setWeaponCategoryFilter] = useState("");
  const [weaponLawFilter, setWeaponLawFilter] = useState("");
  const [weaponSearch, setWeaponSearch] = useState("");
  const [equipping, setEquipping] = useState(false);
  const [pendingGear, setPendingGear] = useState<{ label: string; action: SheetAction } | null>(null);
  const [payMode, setPayMode] = useState<"paid" | "free">("free");
  const [payPrice, setPayPrice] = useState("");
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

  function queueGear(label: string, action: SheetAction, unlockKey: string) {
    if (isGearUnlocked(character, unlockKey)) { void run(action); return; }
    setPayMode("free"); setPayPrice(""); setPendingGear({ label, action }); setEquipping(false);
  }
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
      <section className="rounded-md border border-accent/70 px-4 py-3">
        <header className="flex items-center gap-3 border-b border-accent/40 pb-3">
          <span className="h-7 w-1 shrink-0 rounded-sm bg-accent" aria-hidden="true" />
          <h2 className="font-serif text-2xl text-fg">武器</h2>
          <p className="text-sm text-muted">已用 {occupiedHands}/2 手</p>
          {!locked && (
            <button type="button" aria-expanded={equipping} onClick={() => setEquipping((open) => !open)} className="ml-auto rounded-md border border-accent px-3 py-1.5 text-sm text-accent">
              + 裝備
            </button>
          )}
        </header>
        <ul>
          {gear.hands.map((row) => {
            const template = weaponById(row.templateId);
            const unarmed = template?.kind === "unarmed";
            const dead = !unarmed && row.durability <= 0;
            const max = unarmed ? null : qualityMaxDurability(row.quality);
            const handsLabel = (template?.hands ?? 0) >= 2 ? "雙手" : (template?.hands ?? 0) === 1 ? "單手" : "";
            return (
              <li key={row.id} className="border-b border-accent/30 py-4 last:border-b-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <h3 className={cn("font-serif text-2xl", dead && "text-weak-fg")}>{template?.name ?? row.templateId}{dead ? " · 失效" : ""}</h3>
                    {handsLabel && <span className="rounded-full border border-accent px-2 py-0.5 text-xs text-accent">{handsLabel}</span>}
                  </div>
                  {!unarmed && !locked && (
                    <button type="button" aria-label={`卸下${template?.name ?? "武器"}`} onClick={() => void run({ kind: "unhold", id: newId("unhold"), handId: row.id })} className="flex size-9 shrink-0 items-center justify-center rounded-md border border-accent/70 text-accent">
                      <X className="size-4" />
                    </button>
                  )}
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="text-sm text-muted">
                    傷害 {template?.damage ?? "—"}
                    {template && template.pierce > 0 ? ` · 破甲 ${template.pierce}` : ""}
                    {` · 距離 ${template?.zone ?? "—"}`}
                    {template && template.attacks > 1 ? ` · 攻擊 ${template.attacks}` : ""}
                  </p>
                  {!unarmed && (
                    <button type="button" aria-label={`扣${template?.name ?? "武器"}耐久`} disabled={locked || dead} onClick={() => void run({ kind: "wear", id: newId("wear"), handId: row.id })} className={cn("shrink-0 rounded-full border border-accent px-3 py-1 text-sm text-accent disabled:opacity-50", durabilityTone(row.durability, max))}>
                      耐久 {row.durability}{max != null ? `/${max}` : ""}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {equipping && !locked && (
          <div className="space-y-2 border-t border-accent/40 pt-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block text-xs text-muted">
                武器類別
                <select aria-label="武器類別" value={weaponCategoryFilter} onChange={(event) => setWeaponCategoryFilter(event.target.value)} className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg">
                  <option value="">所有類別</option>
                  {WEAPON_CATEGORIES.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <label className="block text-xs text-muted">
                合法程度
                <select aria-label="合法程度" value={weaponLawFilter} onChange={(event) => setWeaponLawFilter(event.target.value)} className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg">
                  <option value="">所有合法程度</option>
                  {LEGALITIES.map((law) => <option key={law} value={law}>{law}</option>)}
                </select>
              </label>
            </div>
            <label className="block text-xs text-muted">
              搜尋武器
              <input type="search" aria-label="搜尋武器" value={weaponSearch} onChange={(event) => setWeaponSearch(event.target.value)} placeholder="輸入武器名稱" className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg" />
            </label>
            <div className="max-h-72 overflow-y-auto rounded-[var(--radius-sm)] border border-border">
              {(() => {
                const term = weaponSearch.trim().toLocaleLowerCase();
                const groups = WEAPON_CATEGORIES
                  .filter((name) => !weaponCategoryFilter || name === weaponCategoryFilter)
                  .map((name) => ({
                    name,
                    rows: WEAPONS.filter((row) => weaponCategory(row) === name && weaponMatchesLegality(row, weaponLawFilter) && (!term || row.name.toLocaleLowerCase().includes(term))),
                  }))
                  .filter((group) => group.rows.length > 0);
                if (groups.length === 0) return <p role="status" className="px-3 py-3 text-sm text-muted">沒有符合的武器</p>;
                return groups.map((group) => (
                  <section key={group.name}>
                    <h3 className="sticky top-0 bg-elevated px-3 py-2 text-xs tracking-wide text-subtle">{group.name}</h3>
                    <ul>
                      {group.rows.map((row) => {
                        const held = gear.hands.some((item) => item.templateId === row.id);
                        const full = occupiedHands + row.hands > 2;
                        return (
                          <li key={row.id} className="border-t border-border">
                            <button type="button" disabled={held || full} aria-label={`加上${row.name}`} onClick={() => queueGear(row.name, { kind: "hold", id: newId("hold"), templateId: row.id }, `weapon:${row.id}`)} className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm disabled:opacity-50">
                              <span>{row.name}</span>
                              <span className="shrink-0 text-xs text-muted">{row.legality} · 傷害 {row.damage} · 破甲 {row.pierce} · {row.hands} 手{held ? " · 已裝備" : full ? " · 手滿" : ""}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ));
              })()}
            </div>
          </div>
        )}
      </section>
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
            <button type="button" onClick={() => queueGear(`${armorName(chosenArmor.ap)} AP${chosenArmor.ap}`, { kind: "armor", id: newId("armor"), ap: chosenArmor.ap }, `armor:${chosenArmor.ap}`)} className="mt-2 h-11 w-full rounded-[var(--radius-sm)] bg-fg text-sm text-bg">{armor ? "確認更換護甲" : "確認穿上護甲"}</button>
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
          <select aria-label="選擇盾牌" disabled={locked} className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" value="" onChange={(event) => { const size = event.target.value; if (size === "small" || size === "medium" || size === "large") queueGear(shieldSizeLabel(size), { kind: "shield", id: newId("shield"), size }, `shield:${size}`); }}>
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
              <span>{item.name} · {item.slots == null ? "待確認" : `${item.slots} 格`} · {item.temporary || item.ownership === "issued" ? "臨時" : "私人"}</span>
              {!locked && <button type="button" aria-label={item.temporary || item.ownership === "issued" ? `移除 ${item.name}` : `放入 Storage ${item.name}`} className="h-11 shrink-0 px-2 text-muted" onClick={() => void run({ kind: "pack-to-storage", id: newId("to-storage"), itemId: item.id })}>{item.temporary || item.ownership === "issued" ? "移除" : "入 Storage"}</button>}
            </li>
          ))}
        </ul>
        {!locked && onPackAdd && (
          <PackPicker remaining={slots.max - slots.used} cash={cashBalance(character)} onAdd={onPackAdd} />
        )}
      </article>
      <h2 className="text-sm tracking-wide text-subtle">Storage</h2>
      <article className="slip">
        {(gear.storage ?? []).length === 0 ? <p className="text-sm text-muted">空</p> : (
          <ul className="space-y-1 text-sm">
            {(gear.storage ?? []).map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2">
                <span>{item.name} · {item.slots == null ? "待確認" : `${item.slots} 格`}</span>
                {!locked && (
                  <span className="flex shrink-0 gap-1">
                    <button type="button" aria-label={`搬入背包 ${item.name}`} disabled={item.slots == null || item.slots > slots.max - slots.used} className="h-11 px-2 disabled:opacity-40" onClick={() => void run({ kind: "storage-to-pack", id: newId("to-pack"), itemId: item.id })}>入背包</button>
                    <button type="button" aria-label={`丟棄 ${item.name}`} className="h-11 px-2 text-muted" onClick={() => { if (window.confirm(`丟棄${item.name}？`)) void run({ kind: "storage-remove", id: newId("storage-remove"), itemId: item.id }); }}>丟棄</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </article>

      {pendingGear && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-bg/70 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="付費或臨時">
          <div className="w-full max-w-sm rounded-t-[var(--radius-2xl)] bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:rounded-[var(--radius-2xl)]">
            <h2 className="font-serif text-xl">加入{pendingGear.label}</h2>
            <p className="mt-1 text-sm text-muted">現金 {cashBalance(character)}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={payMode === "free"} onClick={() => setPayMode("free")} className={cn("h-11 rounded-[var(--radius-sm)] text-sm", payMode === "free" ? "bg-fg text-bg" : "bg-elevated text-fg")}>臨時</button>
              <button type="button" aria-pressed={payMode === "paid"} onClick={() => setPayMode("paid")} className={cn("h-11 rounded-[var(--radius-sm)] text-sm", payMode === "paid" ? "bg-fg text-bg" : "bg-elevated text-fg")}>付費</button>
            </div>
            {payMode === "paid" && (
              <label className="mt-3 block text-xs text-muted">價錢
                <input type="number" min={1} inputMode="numeric" value={payPrice} onChange={(e) => setPayPrice(e.target.value)} placeholder="填價錢" className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-base text-fg outline-none" />
              </label>
            )}
            {payMode === "paid" && Number(payPrice) > cashBalance(character) && <p className="mt-2 text-sm text-weak-fg">現金不足</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setPendingGear(null)} className="h-11 flex-1 rounded-[var(--radius-sm)] bg-elevated text-sm text-fg">取消</button>
              <button type="button" disabled={payMode === "paid" && (!(Number(payPrice) > 0) || Number(payPrice) > cashBalance(character))} onClick={() => { const payment: GearPayment = payMode === "paid" ? { mode: "paid", price: Math.round(Number(payPrice)) } : { mode: "free" }; const action = { ...pendingGear.action, payment } as SheetAction; setPendingGear(null); void run(action); }} className="h-11 flex-1 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg disabled:opacity-40">確認加入</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function commitLocalGear(character: Character, action: SheetAction) {
  return applySheetAction(character, action, {});
}
