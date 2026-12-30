import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Backpack, Shield, Swords, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Armor, Character, Weapon } from "@/lib/sheet/types";
import {
  EMPTY_ARMOR,
  EMPTY_WEAPON,
  emptyArmor,
  isShieldPiece,
  normalizeArmorSlots,
  withArmorTotal,
  type EquipCatalog,
} from "@/lib/sheet/catalog";
import { loadCatalog } from "@/lib/sheet/server";
import { PlayGear, commitLocalGear } from "./play-gear";
import type { PackAddition } from "@/lib/sheet/pack-purchase";
import { applyGearPayment, isGearUnlocked, type GearPayment, type SheetAction } from "@/lib/sheet/sheet-play";
import { cashBalance } from "@/lib/sheet/cash";
import { ChipEditor, EditableText } from "./editable";

type PickerKind = "weapon" | "armor" | "item";
type ArmorSlot = "body" | "shield";

function compactName(value: string) {
  return value.replace(/\s+/g, "");
}

function keepStarterWeapon(name: string) {
  const n = compactName(name);
  return n === "拳脚" || n === "拳腳";
}

function keepStarterItem(name: string) {
  return compactName(name) === "學生證";
}

export function GearTab({
  character,
  editing,
  locked = false,
  onPatch,
  onGear,
  onPackAdd,
  onLab,
}: {
  character: Character;
  editing: boolean;
  locked?: boolean;
  onPatch: (updater: (c: Character) => Character) => void;
  onGear: (updater: (c: Character) => Character) => void;
  onPackAdd?: (request: PackAddition) => Promise<void>;
  onLab?: (action: SheetAction) => Promise<{ error?: string } | void> | { error?: string } | void;
}) {
  const catalog = useQuery({
    queryKey: ["equip-catalog"],
    queryFn: () => loadCatalog(),
    staleTime: 60_000,
    enabled: !character.gear,
  });
  const [picker, setPicker] = useState<{
    kind: PickerKind;
    index?: number;
    slot?: ArmorSlot;
  } | null>(null);
  const [itemName, setItemName] = useState("");
  const [pendingGear, setPendingGear] = useState<{ label: string; unlockKey: string; apply: (c: Character) => Character } | null>(null);
  const [payMode, setPayMode] = useState<"paid" | "free">("free");
  const [payPrice, setPayPrice] = useState("");

  function change(updater: (c: Character) => Character) {
    if (locked) {
      toast.error("只有這個角色的主人或 GM 能改裝備");
      return;
    }
    const wrapped = (c: Character) => withArmorTotal(updater(c));
    if (editing) onPatch(wrapped);
    else onGear(wrapped);
  }

  function pickWeapon(item: Weapon, index?: number) {
    const unlockKey = `weapon-name:${item.name.trim()}`;
    const apply = (c: Character) => {
      const weapons = c.weapons.slice();
      if (index == null) weapons.push(item);
      else weapons[index] = item;
      return { ...c, weapons };
    };
    if (isGearUnlocked(character, unlockKey)) { change((c) => { const paid = applyGearPayment(apply(c), { mode: "free" }, unlockKey); return "error" in paid ? c : paid.character; }); return; }
    setPayMode("free"); setPayPrice("");
    setPendingGear({ label: item.name, unlockKey, apply });
  }

  function pickArmor(item: Armor, slot: ArmorSlot) {
    const unlockKey = `armor-name:${item.name.trim()}`;
    const apply = (c: Character) => {
      const armors = normalizeArmorSlots(c.armors);
      const index = slot === "body" ? 0 : 1;
      armors[index] = { ...item, slot };
      return { ...c, armors };
    };
    if (isGearUnlocked(character, unlockKey)) { change((c) => { const paid = applyGearPayment(apply(c), { mode: "free" }, unlockKey); return "error" in paid ? c : paid.character; }); return; }
    setPayMode("free"); setPayPrice("");
    setPendingGear({ label: item.name, unlockKey, apply });
  }

  function pickItem(name: string) {
    const label = name.trim();
    if (!label) return;
    if (character.items.length >= 40) return;
    change((c) => ({ ...c, items: [...c.items, label].slice(0, 40) }));
  }

  const armorSlots = normalizeArmorSlots(character.armors);

  return (
    <section className="stagger-in space-y-4 px-4 pt-4">
      {character.gear ? (
        <PlayGear
          character={character}
          locked={locked}
          onPackAdd={onPackAdd}
          onCommit={(action) => {
            if (onLab) return onLab(action);
            const result = commitLocalGear(character, action);
            if ("error" in result) return result;
            change((current) => {
              const applied = commitLocalGear(current, action);
              return "error" in applied ? current : applied.character;
            });
          }}
        />
      ) : null}
      {character.gear && (character.weapons.length > 0 || character.armors.length > 0 || character.items.length > 0) ? (
        <details className="slip text-sm text-muted">
          <summary>舊物品與裝備紀錄</summary>
          <p className="mt-2 leading-relaxed">
            {[...character.weapons.map((row) => row.name), ...character.armors.map((row) => row.name), ...character.items].filter(Boolean).join("、")}
          </p>
        </details>
      ) : null}

      {character.gear ? null : (
      <>
      <h2 className="flex items-center gap-2 text-sm tracking-wide text-subtle">
        <Swords className="size-3.5" /> 武器
      </h2>
      {character.weapons.map((w, i) => (
        <article
          key={`${w.name}-${i}`}
          className="slip"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="min-w-0 flex-1 font-serif text-base">
              <EditableText
                editing={editing}
                value={w.name}
                onChange={(name) =>
                  change((c) => {
                    const weapons = c.weapons.slice();
                    weapons[i] = { ...weapons[i], name };
                    return { ...c, weapons };
                  })
                }
              />
            </h3>
            <p className="font-serif tabular-nums text-accent">
              {editing ? (
                <span className="flex items-center gap-1 text-sm">
                  <EditableText
                    editing
                    value={w.damage}
                    aria-label="傷害"
                    onChange={(damage) =>
                      change((c) => {
                        const weapons = c.weapons.slice();
                        weapons[i] = { ...weapons[i], damage };
                        return { ...c, weapons };
                      })
                    }
                  />
                  <EditableText
                    editing
                    value={w.range}
                    aria-label="距離"
                    onChange={(range) =>
                      change((c) => {
                        const weapons = c.weapons.slice();
                        weapons[i] = { ...weapons[i], range };
                        return { ...c, weapons };
                      })
                    }
                  />
                </span>
              ) : (
                <>
                  {w.damage || "—"}
                  {w.maxDamage ? ` · 最大 ${w.maxDamage}` : ""}
                </>
              )}
            </p>
          </div>
          <p className="mt-1 text-sm text-muted">
            {[w.range && `距離 ${w.range}`, w.law, w.req && `需求 ${w.req}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="mt-3 flex gap-2">
            {locked ? null : (
            <button
              type="button"
              onClick={() => setPicker({ kind: "weapon", index: i })}
              className="h-11 flex-1 rounded-[var(--radius-sm)] bg-elevated text-sm text-fg"
            >
              更換
            </button>
            )}
            {locked ? null : (
            <button
              type="button"
              onClick={() =>
                change((c) => ({
                  ...c,
                  weapons: c.weapons.filter((_, j) => j !== i),
                }))
              }
              className="h-11 rounded-[var(--radius-sm)] px-4 text-sm text-muted hover:bg-elevated hover:text-fg"
            >
              刪
            </button>
            )}
          </div>
        </article>
      ))}
      {locked ? null : (
      <button
        type="button"
        onClick={() => setPicker({ kind: "weapon" })}
        className="h-11 w-full rounded-[var(--radius-md)] border border-dashed border-border text-sm text-muted"
      >
        新增武器
      </button>
      )}

      <h2 className="flex items-center gap-2 pt-2 text-sm tracking-wide text-subtle">
        <Shield className="size-3.5" /> 防具
      </h2>
      <p className="text-sm leading-relaxed text-muted">
        第一欄只可選護甲，第二欄只可選盾牌。
      </p>
      {(
        [
          { slot: "body" as const, label: "護甲" },
          { slot: "shield" as const, label: "盾牌" },
        ] as const
      ).map(({ slot, label }) => {
        const index = slot === "body" ? 0 : 1;
        const a = armorSlots[index];
        const empty = !a.name;
        return (
          <article key={slot} className="slip">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="kicker">{label}</p>
                <p className="font-serif text-base">
                  {empty ? (
                    <span className="text-subtle">未裝備</span>
                  ) : (
                    <EditableText
                      editing={editing}
                      value={a.name}
                      onChange={(name) =>
                        change((c) => {
                          const next = normalizeArmorSlots(c.armors);
                          next[index] = { ...next[index], name };
                          return { ...c, armors: next };
                        })
                      }
                    />
                  )}
                </p>
                {!empty && (
                  <p className="mt-0.5 text-sm text-muted">
                    {[a.law, a.req && `體術/靈巧 ${a.req}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
              <p className="font-serif text-2xl tabular-nums">
                {empty ? "—" : editing ? (
                  <EditableText
                    editing
                    value={a.armor}
                    aria-label="護甲值"
                    onChange={(armor) =>
                      change((c) => {
                        const next = normalizeArmorSlots(c.armors);
                        next[index] = { ...next[index], armor };
                        return { ...c, armors: next };
                      })
                    }
                  />
                ) : (
                  a.armor || "0"
                )}
              </p>
            </div>
            {locked ? <p className="mt-2 text-xs text-subtle">登入自己的角色才能改</p> : (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setPicker({ kind: "armor", slot, index })}
                className="h-11 flex-1 rounded-[var(--radius-sm)] bg-elevated text-sm text-fg"
              >
                {empty ? `選擇${label}` : "更換"}
              </button>
              {!empty && (
                <button
                  type="button"
                  onClick={() =>
                    change((c) => {
                      const next = normalizeArmorSlots(c.armors);
                      next[index] = emptyArmor(slot);
                      return { ...c, armors: next };
                    })
                  }
                  className="h-11 rounded-[var(--radius-sm)] px-4 text-sm text-muted hover:bg-elevated hover:text-fg"
                >
                  卸下
                </button>
              )}
            </div>
            )}
          </article>
        );
      })}

      <h2 className="flex items-center justify-between gap-2 pt-2 text-sm tracking-wide text-subtle">
        <span className="flex items-center gap-2">
          <Backpack className="size-3.5" /> 私人物品
        </span>
        <span className="tabular-nums">{character.items.length}</span>
      </h2>
      <p className="text-sm leading-relaxed text-muted">製作和買到的東西也在這裡。可以直接加，也可以移除。</p>
      {locked ? (
        <p className="text-xs text-subtle">登入自己的角色才能改背包</p>
      ) : (
      <>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          pickItem(itemName);
          setItemName("");
        }}
      >
        <input
          value={itemName}
          onChange={(event) => setItemName(event.target.value)}
          placeholder="道具名稱"
          className="h-11 min-w-0 flex-1 rounded-[var(--radius-md)] border border-border bg-bg px-3 text-sm outline-none"
        />
        <button type="submit" className="h-11 shrink-0 rounded-[var(--radius-md)] bg-fg px-3 text-sm text-bg">
          加入
        </button>
      </form>
      <button
        type="button"
        onClick={() => {
          change((c) => ({
            ...c,
            weapons: c.weapons.filter((w) => keepStarterWeapon(w.name)),
            items: c.items.filter((item) => keepStarterItem(item)),
          }));
          toast("已清袋", { description: "只留下學生證和拳腳。" });
        }}
        className="h-11 w-full rounded-[var(--radius-md)] border border-dashed border-border text-sm text-muted"
      >
        清空背包 · 只留學生證／拳腳
      </button>
      </>
      )}
      <div className="slip divide-y divide-border overflow-hidden">
        {character.items.length === 0 && (
          <p className="px-3 py-3 text-sm text-subtle">空</p>
        )}
        {character.items.map((item, i) => (
          <div key={`${item}-${i}`} className="flex items-center gap-2 px-3 py-1.5">
            <p className="min-w-0 flex-1 text-sm leading-snug">{item}</p>
            {locked ? null : (
            <button
              type="button"
              aria-label={`移除 ${item}`}
              onClick={() =>
                change((c) => ({
                  ...c,
                  items: c.items.filter((_, index) => index !== i),
                }))
              }
              className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-muted hover:bg-elevated hover:text-fg"
            >
              <X className="size-3.5" />
            </button>
            )}
          </div>
        ))}
      </div>
      {locked ? null : (
      <button
        type="button"
        onClick={() => setPicker({ kind: "item" })}
        className="h-11 w-full rounded-[var(--radius-md)] border border-dashed border-border text-sm text-muted"
      >
        從物品表加入
      </button>
      )}
      {editing && (
        <ChipEditor
          items={character.items}
          editing
          placeholder="自訂物品"
          onChange={(items) => change((c) => ({ ...c, items: items.slice(0, 40) }))}
        />
      )}

      </>
      )}
      {picker && (
        <CatalogPicker
          kind={picker.kind}
          slot={picker.slot}
          catalog={catalog.data}
          loading={catalog.isLoading}
          onClose={() => setPicker(null)}
          onWeapon={(w) => {
            pickWeapon(w, picker.index);
            setPicker(null);
          }}
          onArmor={(a) => {
            pickArmor(a, picker.slot ?? "body");
            setPicker(null);
          }}
          onItem={(name) => {
            pickItem(name);
            setPicker(null);
          }}
        />
      )}

      {pendingGear && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-bg/70 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="付費或臨時">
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
              <button type="button" disabled={payMode === "paid" && (!(Number(payPrice) > 0) || Number(payPrice) > cashBalance(character))} onClick={() => { const payment: GearPayment = payMode === "paid" ? { mode: "paid", price: Math.round(Number(payPrice)) } : { mode: "free" }; const pending = pendingGear; setPendingGear(null); change((c) => { const paid = applyGearPayment(pending.apply(c), payment, pending.unlockKey); if ("error" in paid) { toast.error(paid.error); return c; } return paid.character; }); }} className="h-11 flex-1 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg disabled:opacity-40">確認加入</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function CatalogPicker({
  kind,
  slot,
  catalog,
  loading,
  onClose,
  onWeapon,
  onArmor,
  onItem,
}: {
  kind: PickerKind;
  slot?: ArmorSlot;
  catalog: EquipCatalog | undefined;
  loading: boolean;
  onClose: () => void;
  onWeapon: (w: Weapon) => void;
  onArmor: (a: Armor) => void;
  onItem: (name: string) => void;
}) {
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState("");
  const query = q.trim().toLowerCase();

  const title =
    kind === "weapon"
      ? "選武器"
      : kind === "armor"
        ? slot === "shield"
          ? "選盾牌"
          : "選護甲"
        : "選物品";

  const weapons = useMemo(() => {
    const list = catalog?.weapons ?? [];
    if (!query) return list;
    return list.filter((w) =>
      `${w.name}${w.damage}${w.law}`.toLowerCase().includes(query),
    );
  }, [catalog, query]);

  const armors = useMemo(() => {
    let list = catalog?.armors ?? [];
    list = list.filter((a) =>
      slot === "shield" ? isShieldPiece(a) : !isShieldPiece(a),
    );
    if (!query) return list;
    return list.filter((a) =>
      `${a.name}${a.armor}${a.law}`.toLowerCase().includes(query),
    );
  }, [catalog, query, slot]);

  const items = useMemo(() => {
    const list = catalog?.items ?? [];
    if (!query) return list;
    return list.filter((name) => name.toLowerCase().includes(query));
  }, [catalog, query]);

  function submitCustom() {
    const name = custom.trim();
    if (!name) return;
    if (kind === "weapon") onWeapon({ ...EMPTY_WEAPON, name });
    else if (kind === "armor")
      onArmor({ ...EMPTY_ARMOR, name, slot: slot ?? "body" });
    else onItem(name);
  }

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-bg/70 sm:items-center sm:p-6">
      <div className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-[var(--radius-2xl)] bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:rounded-[var(--radius-2xl)]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif text-xl">{title}</h2>
          <button
            type="button"
            aria-label="關閉"
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-[var(--radius-sm)] hover:bg-elevated"
          >
            <X className="size-5" />
          </button>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜尋"
          className="h-11 w-full rounded-[var(--radius-md)] border border-border bg-bg px-3 text-base outline-none ring-accent focus:ring-1"
        />
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {loading && <p className="py-6 text-sm text-muted">讀取裝備表…</p>}
          {kind === "weapon" &&
            weapons.map((w) => (
              <button
                key={w.name}
                type="button"
                onClick={() => onWeapon(w)}
                className="flex w-full items-baseline justify-between gap-3 border-b border-border py-3 text-left"
              >
                <span>
                  <span className="block font-serif text-base">{w.name}</span>
                  <span className="text-sm text-muted">
                    {[w.range && `距離 ${w.range}`, w.law].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="font-serif tabular-nums text-accent">
                  {w.damage}
                </span>
              </button>
            ))}
          {kind === "armor" &&
            !loading &&
            armors.length === 0 && (
              <p className="py-6 text-sm text-muted">
                {slot === "shield"
                  ? "這一欄只能選盾牌。"
                  : "這一欄只能選護甲。"}
              </p>
            )}
          {kind === "armor" &&
            armors.map((a) => (
              <button
                key={a.name}
                type="button"
                onClick={() => onArmor(a)}
                className="flex w-full items-baseline justify-between gap-3 border-b border-border py-3 text-left"
              >
                <span>
                  <span className="block font-serif text-base">{a.name}</span>
                  <span className="text-sm text-muted">
                    {[a.law, a.req && `體術/靈巧 ${a.req}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="font-serif text-xl tabular-nums">{a.armor}</span>
              </button>
            ))}
          {kind === "item" &&
            items.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => onItem(name)}
                className={cn(
                  "flex h-12 w-full items-center border-b border-border text-left text-sm",
                )}
              >
                {name}
              </button>
            ))}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitCustom();
          }}
        >
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder={
              kind === "armor"
                ? slot === "shield"
                  ? "自訂盾牌"
                  : "自訂護甲"
                : "自訂名稱"
            }
            className="h-11 min-w-0 flex-1 rounded-[var(--radius-md)] border border-border bg-bg px-3 text-base outline-none ring-accent focus:ring-1"
          />
          <button
            type="submit"
            disabled={!custom.trim()}
            className="h-11 rounded-[var(--radius-md)] bg-accent px-4 text-sm text-accent-fg disabled:opacity-40"
          >
            加入
          </button>
        </form>
      </div>
    </div>,
    document.body,
  );
}
